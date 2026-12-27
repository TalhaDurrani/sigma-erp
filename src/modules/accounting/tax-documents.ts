import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { AccountingError, mapPostingLines, postOperationalEntriesInTransaction, reverseOperationalEntriesInTransaction, type PostingLine } from "@/modules/accounting/service";
import { functionalValue, resolveFxQuote } from "@/modules/accounting/fx";
import { accountingDay, isoCurrency, TaxDecimal, taxAmount, taxCode, taxDirection, taxJournalAmounts } from "@/modules/accounting/tax-calculation";
import { lockTaxCompany, recordTaxPosting, resolveTaxCalculation, type TaxActor } from "@/modules/accounting/tax-service";

export const taxDocumentSchema = z.object({
  code: taxCode,
  date: accountingDay,
  currency: isoCurrency,
  amount: taxAmount,
  direction: taxDirection,
  journalId: z.string().uuid(),
  economicAccountId: z.string().uuid(),
  settlementAccountId: z.string().uuid(),
  reference: z.string().trim().min(2).max(100),
  description: z.string().trim().min(2).max(250),
});
export const taxRequestKey = z.string().trim().min(8).max(100);
type TaxDocumentInput = z.infer<typeof taxDocumentSchema>;

export const taxDocumentCommand = z.object({
  id: z.string().uuid(),
  action: z.enum(["submit", "approve", "reject", "post", "reverse", "cancel"]),
  date: accountingDay.optional(),
  reason: z.string().trim().min(3).max(250).optional(),
});

type DocumentCommand = z.infer<typeof taxDocumentCommand>;
const sourceType = "TAX_JOURNAL";

function fingerprint(payload: unknown) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

async function previewTaxDocument(tx: Prisma.TransactionClient, scope: TaxActor, input: TaxDocumentInput) {
  const { companyId, organizationId, branchId } = scope;
  const date = new Date(input.date);
  const purchase = input.direction === "PURCHASE";
  const [calculation, quote, settings, journal] = await Promise.all([
    resolveTaxCalculation(tx, { companyId, organizationId, code: input.code, direction: input.direction, date, currency: input.currency, amount: input.amount }),
    resolveFxQuote(tx, { companyId, organizationId }, { currency: input.currency, date }),
    tx.accountingSettings.findFirst({ where: { organizationId, companyId } }),
    tx.accountingJournal.findFirst({ where: { id: input.journalId, organizationId, companyId, type: purchase ? "PURCHASE" : "SALES", isActive: true, OR: [{ branchId: null }, { branchId }] } }),
  ]);
  if (!settings || !journal) throw new AccountingError("Configure company accounting and select an active journal for this transaction type", 409);
  if (journal.currency && journal.currency !== input.currency) throw new AccountingError("The journal uses a different currency", 422);
  if (settings.lockDate && settings.lockDate >= date) throw new AccountingError("The accounting date is locked", 409);
  if (await tx.fiscalPeriod.findFirst({
    where: { organizationId, companyId, book: { isActive: true }, startsAt: { lte: date }, endsAt: { gte: date }, status: "CLOSED" },
    select: { id: true },
  })) throw new AccountingError("The accounting date falls in a closed period in an active book", 409);
  const { basis, counterparty, lines: taxLines } = taxJournalAmounts(calculation);
  const tradeControls = [settings.defaultReceivableId, settings.defaultPayableId, settings.employeePayableId];
  const controls = [...tradeControls, settings.roundingAccountId, ...calculation.legs.map(leg => leg.accountId)];
  if (input.economicAccountId === input.settlementAccountId || controls.includes(input.settlementAccountId) || controls.includes(input.economicAccountId)) {
    throw new AccountingError("Select distinct transaction and cash/clearing accounts outside configured control accounts", 422);
  }
  const accounts = await tx.account.findMany({
    where: {
      organizationId, companyId, isActive: true, OR: [{ branchId: null }, { branchId }],
      id: { in: [input.economicAccountId, input.settlementAccountId, ...taxLines.map(line => line.accountId)] },
    },
    select: { id: true, type: true, code: true, name: true },
  });
  if (!accounts.some(a => a.id === input.economicAccountId && (purchase ? ["EXPENSE", "ASSET"].includes(a.type) : a.type === "INCOME"))) {
    throw new AccountingError("The transaction account is invalid for this tax journal", 422);
  }
  if (!accounts.some(a => a.id === input.settlementAccountId && a.type === "ASSET") || !taxLines.every(line => accounts.some(a => a.id === line.accountId))) {
    throw new AccountingError("The cash/clearing or configured tax account is unavailable", 422);
  }

  const functionalCurrency = quote.functionalCurrency;
  const lines: PostingLine[] = [
    { accountId: input.economicAccountId, label: purchase ? "Purchase cost" : "Sales revenue", debit: purchase ? basis : "0", credit: purchase ? "0" : basis },
    { accountId: input.settlementAccountId, label: "Cash or clearing", debit: purchase ? "0" : counterparty, credit: purchase ? counterparty : "0", skipBookMapping: true },
    ...taxLines,
  ].filter(line => line.debit !== "0" || line.credit !== "0").map(line => {
    const documentValue = new TaxDecimal(line.debit).minus(line.credit);
    const converted = functionalValue(documentValue, quote);
    return {
      ...line,
      debit: converted.isNegative() ? "0" : converted.toFixed(),
      credit: converted.isNegative() ? converted.abs().toFixed() : "0",
      ...(input.currency !== functionalCurrency
        ? { currency: input.currency, amountCurrency: documentValue.toString(), exchangeRate: quote.rate }
        : {}),
    };
  });
  if (lines.every(line => line.debit === "0" && line.credit === "0")) {
    throw new AccountingError("The transaction rounds to zero in the company currency", 422);
  }
  const difference = lines.reduce((total, line) => total.plus(line.debit ?? 0).minus(line.credit ?? 0), new TaxDecimal(0));
  if (!difference.isZero()) {
    functionalValue(difference, { functionalCurrency, rate: "1" });
    const rounding = await tx.account.findFirst({
      where: { id: settings.roundingAccountId ?? "", organizationId, companyId, isActive: true, type: { in: ["EXPENSE", "INCOME"] }, OR: [{ branchId: null }, { branchId }] },
      select: { id: true, name: true, code: true },
    });
    if (!rounding) throw new AccountingError("Configure a rounding account before posting this transaction", 409);
    lines.push({
      accountId: rounding.id, label: "Currency rounding", skipBookMapping: true,
      debit: difference.isNegative() ? difference.abs().toString() : "0",
      credit: difference.isPositive() ? difference.toString() : "0",
    });
  }
  if (!lines.some(line => line.debit !== "0") || !lines.some(line => line.credit !== "0")) {
    throw new AccountingError("The transaction rounds to zero in the company currency", 422);
  }
  const books = await tx.accountingBook.findMany({
    where: { organizationId, companyId, isActive: true },
    orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
    select: { id: true, name: true, isPrimary: true },
  });
  if (!books[0]?.isPrimary) throw new AccountingError("Configure an active primary accounting book", 409);
  const perBook = await Promise.all(books.map(async book => ({
    book,
    lines: await mapPostingLines(tx, { organizationId, companyId, bookId: book.id, eventType: sourceType, date }, lines),
  })));
  const postingAccountIds = [...new Set(perBook.flatMap(book => book.lines.map(line => line.accountId)))];
  const postingAccounts = await tx.account.findMany({
    where: { organizationId, companyId, id: { in: postingAccountIds }, isActive: true, OR: [{ branchId: null }, { branchId }] },
    select: { id: true, code: true, name: true, type: true },
  });
  if (postingAccounts.length !== postingAccountIds.length) throw new AccountingError("A book has an inactive or out-of-branch mapped account", 409);
  for (const book of perBook) {
    for (const [i, line] of book.lines.entries()) {
      const original = accounts.find(account => account.id === lines[i].accountId);
      const target = postingAccounts.find(account => account.id === line.accountId);
      if (tradeControls.includes(line.accountId)) throw new AccountingError("Cash tax journals cannot post to receivable or payable control accounts", 409);
      if (original && target?.type !== original.type) throw new AccountingError("A book mapping must preserve the tax journal account type", 409);
    }
  }
  const linesByBook = Object.fromEntries(perBook.map(({ book, lines }) => [book.id, lines.map(line => ({ ...line, skipBookMapping: true }))]));
  const presentation = perBook.map(({ book, lines }) => ({
    name: book.name,
    id: book.id,
    lines: lines.map(line => ({ ...line, account: postingAccounts.find(account => account.id === line.accountId)?.name })),
  }));
  return { calculation, quote, lines, linesByBook, presentation };
}

export function taxDocumentPreview(client: PrismaClient, scope: TaxActor, input: TaxDocumentInput) {
  return client.$transaction(async tx => {
    await lockTaxCompany(tx, scope.organizationId);
    return previewTaxDocument(tx, scope, input);
  });
}

export async function prepareTaxDocument(client: PrismaClient, scope: TaxActor, input: TaxDocumentInput, requestKey: string) {
  return client.$transaction(async tx => {
    await lockTaxCompany(tx, scope.organizationId);
    const { organizationId, companyId, branchId, actorUserId } = scope;
    const requestFingerprint = fingerprint([input, branchId]);
    const previous = await tx.financeTaxDocument.findFirst({ where: { organizationId, companyId, requestKey } });
    if (previous) {
      const stored = previous.payload as { requestFingerprint?: string };
      if (stored.requestFingerprint !== requestFingerprint || previous.preparedById !== actorUserId || previous.branchId !== branchId) {
        throw new AccountingError("This request key was already used for a different tax document", 409);
      }
      return previous;
    }
    const { calculation, quote, linesByBook, presentation } = await previewTaxDocument(tx, scope, input);
    const snapshot = fingerprint({ calculation, quote, linesByBook });
    const document = await tx.financeTaxDocument.create({
      data: {
        organizationId, companyId, branchId, accountingDate: new Date(input.date), requestKey, fingerprint: snapshot,
        preparedById: actorUserId, payload: JSON.parse(JSON.stringify({ input, calculation, quote, presentation, requestFingerprint })) as Prisma.InputJsonValue,
      },
    });
    await tx.auditLog.create({
      data: { organizationId, branchId, actorUserId, entityType: "FinanceTaxDocument", entityId: document.id, action: "PREPARE", payload: { companyId, fingerprint: snapshot } },
    });
    return document;
  });
}

export async function commandTaxDocument(client: PrismaClient, scope: TaxActor, command: DocumentCommand) {
  return client.$transaction(async tx => {
    const { organizationId, companyId, branchId, actorUserId } = scope;
    await lockTaxCompany(tx, organizationId);
    const document = await tx.financeTaxDocument.findFirst({ where: { id: command.id, organizationId, companyId, branchId } });
    if (!document) throw new AccountingError("Tax journal not found in this company and branch", 404);
    const { action } = command;
    if (action === "post" && ["POSTED", "REVERSED"].includes(document.status)) return document;
    if (action === "reverse" && document.status === "REVERSED") {
      if (document.reversalDate?.toISOString().slice(0, 10) === command.date && document.reversalReason === command.reason) return document;
      throw new AccountingError("This tax journal was already reversed using different details", 409);
    }
    const transitions = {
      submit: { from: ["DRAFT"], to: "SUBMITTED" },
      approve: { from: ["SUBMITTED"], to: "APPROVED" },
      reject: { from: ["SUBMITTED"], to: "REJECTED" },
      post: { from: ["APPROVED"], to: "POSTED" },
      reverse: { from: ["POSTED"], to: "REVERSED" },
      cancel: { from: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"], to: "CANCELLED" },
    };
    const transition = transitions[action];
    if (!transition.from.includes(document.status)) throw new AccountingError("This action is unavailable in the current workflow state", 409);
    if ((action === "submit" || action === "cancel") && document.preparedById !== actorUserId) {
      throw new AccountingError("This action requires the tax journal preparer", 403);
    }
    if ((action === "approve" || action === "reject") && document.preparedById === actorUserId) {
      throw new AccountingError("You cannot review your own tax journal", 403);
    }
    if (action === "reject" && !command.reason) throw new AccountingError("Provide a rejection reason", 422);

    const data: Prisma.FinanceTaxDocumentUpdateInput = { status: transition.to };
    if (action === "approve") data.approvedById = actorUserId;
    if (action === "cancel") data.approvedById = null;
    if (action === "reject") data.rejectionReason = command.reason;
    const storedInput = (document.payload as { input?: unknown }).input;
    if (["submit", "approve", "post"].includes(action)) {
      const parsed = taxDocumentSchema.safeParse(storedInput);
      if (!parsed.success) throw new AccountingError("Tax document data is invalid", 409);
      const input = parsed.data;
      const { calculation, quote, lines, linesByBook } = await previewTaxDocument(tx, scope, input);
      if (document.fingerprint !== fingerprint({ calculation, quote, linesByBook })) {
        throw new AccountingError("Tax, FX or book configuration changed. Cancel this document and prepare a new one.", 409);
      }
      if (action === "post") {
        const date = new Date(input.date);
        const entry = await postOperationalEntriesInTransaction(tx, {
          organizationId, companyId, branchId, actorUserId, sourceType, sourceId: document.id,
          journalId: input.journalId, date, description: input.description, reference: input.reference,
          idempotencyKey: `tax:${document.id}`, lines, linesByBook,
          afterPostAll: (transaction, entries) => recordTaxPosting(transaction, {
            organizationId, companyId, branchId, sourceType, sourceId: document.id, accountingDate: date,
            currency: input.currency, functionalCurrency: quote.functionalCurrency, rate: quote.rate, calculation, entries,
          }),
        });
        data.postedEntryId = entry.id;
      }
    }
    if (action === "reverse") {
      if (!command.date || !command.reason) throw new AccountingError("A reversal date and reason are required", 422);
      const date = new Date(command.date);
      await reverseOperationalEntriesInTransaction(tx, { organizationId, companyId, branchId, actorUserId, sourceType, sourceId: document.id, date, reason: command.reason });
      data.reversalDate = date;
      data.reversalReason = command.reason;
    }
    const saved = await tx.financeTaxDocument.update({ where: { id: document.id }, data });
    await tx.auditLog.create({
      data: {
        organizationId, branchId, actorUserId, entityType: "FinanceTaxDocument", entityId: document.id, action: action.toUpperCase(),
        payload: { companyId, fingerprint: document.fingerprint, reason: command.reason ?? null, postedEntryId: saved.postedEntryId },
      },
    });
    return saved;
  });
}
