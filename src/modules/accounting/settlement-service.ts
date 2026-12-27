import { createHash } from "node:crypto";
import { Prisma, type PrismaClient, type SettlementKind, type SettlementOperation, type SettlementSide } from "../../../prisma/generated/tenant";
import { AccountingError, postOperationalEntriesInTransaction, reverseOperationalEntriesInTransaction } from "@/modules/accounting/service";
import { functionalValue, resolveFxPolicy, resolveFxQuote } from "@/modules/accounting/fx";
import { taxJournalAmounts } from "@/modules/accounting/tax-calculation";
import { recordTaxPosting, resolveTaxCalculation } from "@/modules/accounting/tax-service";
import {
  settlementCarrying, settlementDecimal as Decimal, settlementInput, settlementRound, splitSettlement,
  type SettlementCommand, type SettlementInput, type SettlementRow, type SettlementScope, type SettlementTermInput,
} from "@/modules/accounting/settlement-input";

type CompanyScope = Pick<SettlementScope, "organizationId" | "companyId">;
type ItemScope = CompanyScope & { branchId: string | null };
type BookScope = ItemScope & { bookId: string };
type Tx = Prisma.TransactionClient;
type PostingLine = { accountId: string; debit: string; credit: string; label: string; skipBookMapping: boolean; currency?: string; amountCurrency?: string; exchangeRate?: string };
const SOURCE = "SETTLEMENT";
const stage = ["POSTED", "REVERSED"] as const;
const day = (value: Date) => value.toISOString().slice(0, 10);
const hash = (payload: unknown) => createHash("sha256").update(JSON.stringify(payload)).digest("hex");
const scopeWhere = ({ organizationId, companyId, branchId }: ItemScope) => ({ organizationId, companyId, ...(branchId ? { branchId } : {}) });
const sum = (amounts: Prisma.Decimal.Value[]) => amounts.reduce<Prisma.Decimal>((total, amount) => total.plus(amount), new Decimal(0));
const signed = (side: SettlementSide, credit = false) => (side === "RECEIVABLE") !== credit ? 1 : -1;
const eventType = (kind: SettlementKind, side: SettlementSide) => `SETTLEMENT_${kind}_${side}`;
const effective = (date: Date) => ({ date: { lte: date }, status: { in: [...stage] }, OR: [{ reversedOn: null }, { reversedOn: { gt: date } }] });
const installmentsFor = (date: Date) => ({
  books: true,
  allocations: { where: { operation: effective(date) }, include: { books: true } },
}) as const;

async function lock(tx: Tx, scope: CompanyScope) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
}

async function getSettings(tx: Tx, scope: CompanyScope) {
  const settings = await tx.accountingSettings.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId } });
  if (!settings) throw new AccountingError("Complete company accounting setup before using settlement", 409);
  return settings;
}

async function ensureBranch(tx: Tx, scope: ItemScope) {
  if (!scope.branchId || !await tx.branch.findFirst({ where: { id: scope.branchId, organizationId: scope.organizationId, companyId: scope.companyId, status: "ACTIVE" }, select: { id: true } })) {
    throw new AccountingError("Select an active company branch for settlement", 422);
  }
  return scope.branchId;
}

function settlementAmount(amount: string, currency: string) {
  const decimal = new Decimal(amount);
  if (!decimal.eq(settlementRound(decimal, currency))) throw new AccountingError(`Amount exceeds the minor units of ${currency}`, 422);
  return decimal;
}

async function getOpenItem(tx: Tx, scope: ItemScope, itemId: string, date: Date) {
  const item = await tx.settlementOpenItem.findFirst({ where: { ...scopeWhere(scope), id: itemId, operation: effective(date) }, include: { operation: true } });
  if (!item) throw new AccountingError("Open item not found for the date and branch", 404);
  return item;
}

async function loadAllocations(tx: Tx, scope: ItemScope, input: Exclude<SettlementInput, { kind: "OPENING" }>, date: Date, partyRef: string) {
  const ids = input.allocations.map(row => row.installmentId);
  if (new Set(ids).size !== ids.length) throw new AccountingError("Combine duplicate installment allocations", 422);
  const found = await tx.settlementInstallment.findMany({
    where: { id: { in: ids }, openItem: { ...scopeWhere(scope), operation: { ...effective(date), partyRef, side: input.side, currency: input.currency } } },
    include: { ...installmentsFor(date), openItem: { include: { operation: true } } },
  });
  if (found.length !== ids.length) throw new AccountingError("Allocations must refer to this party, currency, company and branch", 422);
  const future = ids.length ? await tx.settlementAllocation.findFirst({ where: { installmentId: { in: ids }, operation: { status: { in: [...stage] }, OR: [{ date: { gt: date } }, { reversedOn: { gt: date } }] } }, select: { id: true } }) : null;
  if (future) throw new AccountingError("An allocated installment has later settlement history. Use a current accounting date", 409);
  return input.allocations.map(row => {
    const installment = found.find(item => item.id === row.installmentId)!;
    const amount = settlementAmount(row.amount, input.currency);
    const remaining = new Decimal(installment.amount).minus(sum(installment.allocations.map(item => item.amount)));
    if (amount.gt(remaining)) throw new AccountingError("Allocation exceeds the installment balance", 409);
    if ((input.kind === "PAYMENT" && installment.openItem.isCredit) || (input.kind === "REFUND" && !installment.openItem.isCredit)) {
      throw new AccountingError("Payments settle obligations and refunds consume available credits", 422);
    }
    return { installment, amount, remaining };
  });
}

async function installmentSchedule(tx: Tx, scope: ItemScope, input: Extract<SettlementInput, { kind: "OPENING" }>, amount: string) {
  if (!input.termId) return [{ number: 1, amount, dueDate: input.dueDate! }];
  const term = await tx.settlementTerm.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, id: input.termId } });
  if (!term) throw new AccountingError("Payment term not found in this company", 422);
  return splitSettlement(amount, input.termStart ?? input.date, input.currency, term.schedule as SettlementTermInput["schedule"]);
}

async function preview(tx: Tx, scope: ItemScope, input: SettlementInput) {
  const branchId = await ensureBranch(tx, scope);
  const settings = await getSettings(tx, scope);
  const date = new Date(input.date);
  const amount = settlementAmount(input.amount, input.currency);
  const quote = await resolveFxQuote(tx, scope, { currency: input.currency, date });
  const gross = functionalValue(amount, quote);
  if (gross.lte(0)) throw new AccountingError("Settlement rounds to zero in the functional currency", 422);
  const controlAccountId = input.side === "RECEIVABLE" ? settings.defaultReceivableId : settings.defaultPayableId;
  if (!controlAccountId) throw new AccountingError("Configure the company receivable and payable accounts first", 409);
  const journal = await tx.accountingJournal.findFirst({
    where: { organizationId: scope.organizationId, companyId: scope.companyId, id: input.journalId, isActive: true, OR: [{ branchId: null }, { branchId }], type: input.kind === "OPENING" || input.kind === "OFFSET" ? "MISCELLANEOUS" : { in: ["BANK", "CASH"] } },
  });
  if (!journal) throw new AccountingError("Choose an active adjustment or bank/cash journal for this action", 422);
  if (journal.currency && journal.currency !== input.currency) throw new AccountingError("The journal uses a different currency", 422);

  const anchor = input.kind === "OPENING" ? null : await getOpenItem(tx, scope, input.counterpartyItemId, date);
  if (anchor && (anchor.operation.side !== input.side || anchor.operation.currency !== input.currency)) throw new AccountingError("Counterparty selection uses a different currency or account side", 422);
  const partyRef = anchor?.operation.partyRef ?? (input.kind === "OPENING" ? input.partyRef : "");
  const partyName = anchor?.operation.partyName ?? (input.kind === "OPENING" ? input.partyName : "");

  const allocations = input.kind === "OPENING" ? [] : await loadAllocations(tx, scope, input, date, partyRef);
  const normal = sum(allocations.filter(row => !row.installment.openItem.isCredit).map(row => row.amount));
  const credits = sum(allocations.filter(row => row.installment.openItem.isCredit).map(row => row.amount));
  const excess = input.kind === "PAYMENT" ? amount.minus(normal) : new Decimal(0);
  if (excess.lt(0) || (input.kind === "REFUND" && !credits.eq(amount)) || (input.kind === "OFFSET" && (!normal.eq(amount) || !credits.eq(amount)))) {
    throw new AccountingError("Payment cannot over-allocate, refunds must match credits, and offsets must allocate equal credit and obligation", 422);
  }
  if (input.kind === "PAYMENT" && input.withholdingCode && (!normal.eq(amount) || amount.isZero())) throw new AccountingError("Apply withholding only to a fully allocated collection or payment", 422);
  const tax = input.kind === "PAYMENT" && input.withholdingCode ? await resolveTaxCalculation(tx, {
    organizationId: scope.organizationId, companyId: scope.companyId, code: input.withholdingCode.toUpperCase(), date, currency: input.currency, amount: amount.toFixed(), direction: input.side === "RECEIVABLE" ? "SALE" : "PURCHASE", timing: "PAYMENT",
  }) : null;
  const taxAmounts = tax && taxJournalAmounts(tax);
  const net = taxAmounts?.counterparty ?? amount.toFixed();

  const books = await tx.accountingBook.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId, isActive: true }, orderBy: [{ isPrimary: "desc" }, { code: "asc" }] });
  if (!books[0]?.isPrimary) throw new AccountingError("Primary accounting book unavailable", 409);
  const mappings = await tx.bookAccountMapping.findMany({
    where: { organizationId: scope.organizationId, companyId: scope.companyId, eventType: eventType(input.kind, input.side), validFrom: { lte: date }, OR: [{ validTo: null }, { validTo: { gte: date } }] },
  });
  const installments: SettlementRow[] = input.kind === "OPENING"
    ? await installmentSchedule(tx, scope, input, amount.toFixed())
    : excess.gt(0) ? [{ number: 1, amount: excess.toFixed(), dueDate: input.date }] : [];
  const bookResults = [];
  for (const book of books) {
    const lines: PostingLine[] = [];
    const checks: { id: string; type?: string; control?: boolean }[] = [];
    const bookAllocations: { installmentId: string; amount: string; carrying: string }[] = [];
    function account(id: string) {
      const effectiveMappings = mappings.filter(mapping => mapping.bookId === book.id && mapping.sourceAccountId === id);
      if (effectiveMappings.length > 1) throw new AccountingError("Overlapping effective settlement account mappings", 409);
      return effectiveMappings[0]?.targetAccountId ?? id;
    }
    function line(id: string, value: Prisma.Decimal, label: string, meta?: { amount: Prisma.Decimal }) {
      if (value.isZero()) return;
      lines.push({ accountId: id, debit: value.isPositive() ? value.toFixed() : "0", credit: value.isNegative() ? value.abs().toFixed() : "0", label, skipBookMapping: true,
        ...(meta && input.currency !== quote.functionalCurrency ? { currency: input.currency, amountCurrency: meta.amount.toFixed(), exchangeRate: quote.rate } : {}),
      });
    }
    const control = account(controlAccountId);
    const controlType = input.side === "RECEIVABLE" ? "ASSET" : "LIABILITY";
    const sideSign = signed(input.side);
    let carryForNewItem: Prisma.Decimal = new Decimal(0);
    let gainLoss: Prisma.Decimal = new Decimal(0);
    let rounding: Prisma.Decimal = new Decimal(0);

    if (input.kind === "OPENING") {
      carryForNewItem = gross;
      const clearing = account(input.equityAccountId);
      checks.push({ id: control, type: controlType, control: true }, { id: clearing, type: "EQUITY" });
      const sign = signed(input.side, input.isCredit);
      line(control, gross.mul(sign), "Opening control");
      line(clearing, gross.mul(-sign), "Opening migration clearing");
    } else {
      for (const { installment, amount: allocated, remaining } of allocations) {
        const carryingBook = installment.books.find(row => row.bookId === book.id);
        if (!carryingBook) throw new AccountingError("An open item needs opening balances in every active book before settlement", 409);
        const carryingBalance = new Decimal(carryingBook.carrying).minus(sum(installment.allocations.map(row => row.books.find(item => item.bookId === book.id)?.carrying ?? 0)));
        if (carryingBalance.lt(0)) throw new AccountingError("Existing allocation carrying amounts do not reconcile", 409);
        const carrying = settlementCarrying(remaining, carryingBalance, allocated, quote.functionalCurrency);
        checks.push({ id: carryingBook.accountId, type: controlType, control: true });
        line(carryingBook.accountId, carrying.mul(-signed(input.side, installment.openItem.isCredit)), `Allocation ${installment.openItem.operation.reference} #${installment.number}`);
        bookAllocations.push({ installmentId: installment.id, amount: allocated.toFixed(), carrying: carrying.toFixed() });
      }
      if (excess.gt(0)) {
        carryForNewItem = gross.minus(functionalValue(normal, quote));
        checks.push({ id: control, type: controlType, control: true });
        line(control, carryForNewItem.mul(-sideSign), "Unapplied credit");
      }
      if (input.kind !== "OFFSET") {
        const cash = account(input.cashAccountId);
        const cashValue = functionalValue(net, quote);
        const cashSign = (input.kind === "REFUND" ? -1 : 1) * sideSign;
        checks.push({ id: cash, type: "ASSET" });
        line(cash, cashValue.mul(cashSign), "Cash settlement", { amount: new Decimal(net).mul(cashSign) });
        let collected = cashValue;
        for (const taxLine of taxAmounts?.lines ?? []) {
          const taxAmount = new Decimal(taxLine.debit).minus(taxLine.credit);
          const amount = functionalValue(taxAmount, quote);
          const id = account(taxLine.accountId);
          checks.push({ id, type: controlType });
          line(id, amount, taxLine.label);
          collected = collected.plus(amount.abs());
        }
        rounding = gross.minus(collected).mul(cashSign);
      }
      gainLoss = sum(lines.map(item => new Decimal(item.debit).minus(item.credit))).plus(rounding).negated();
      if (!gainLoss.isZero()) {
        const policy = await resolveFxPolicy(tx, { organizationId: scope.organizationId, companyId: scope.companyId, bookId: book.id });
        const id = gainLoss.isPositive() ? policy.realizedLossAccountId : policy.realizedGainAccountId;
        checks.push({ id, type: gainLoss.isPositive() ? "EXPENSE" : "INCOME" });
        line(id, gainLoss, gainLoss.isPositive() ? "Realized FX loss" : "Realized FX gain");
      }
      if (!rounding.isZero()) {
        if (!settings.roundingAccountId) throw new AccountingError("Configure an explicit currency rounding account", 409);
        const roundingId = account(settings.roundingAccountId);
        checks.push({ id: roundingId });
        line(roundingId, rounding, "Settlement conversion rounding");
      }
    }

    const ids = [...new Set(checks.map(check => check.id))];
    const accounts = await tx.account.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId, id: { in: ids }, isActive: true, OR: [{ branchId: null }, { branchId }] }, select: { id: true, type: true, code: true, name: true } });
    const knownControls = new Set([settings.defaultReceivableId, settings.defaultPayableId, settings.employeePayableId, control, ...checks.filter(a => a.control).map(a => a.id)]);
    if (ids.length !== accounts.length || checks.some(check => {
      const type = accounts.find(a => a.id === check.id)?.type;
      return (check.type ? type !== check.type : type !== "EXPENSE" && type !== "INCOME") || (!check.control && knownControls.has(check.id));
    })) throw new AccountingError("Settlement accounts must be distinct from control accounts and match the required company, branch and ledger type", 422);

    let remainingNominal: Prisma.Decimal = sum(installments.map(row => row.amount));
    let remainingCarrying = carryForNewItem;
    const installmentsWithCarrying = installments.map(row => {
      const carrying = settlementCarrying(remainingNominal, remainingCarrying, row.amount, quote.functionalCurrency);
      remainingNominal = remainingNominal.minus(row.amount);
      remainingCarrying = remainingCarrying.minus(carrying);
      return { ...row, carrying: carrying.toFixed(), accountId: control };
    });
    const labeledLines = lines.map(item => ({ ...item, accountCode: accounts.find(account => account.id === item.accountId)!.code, accountName: accounts.find(account => account.id === item.accountId)!.name }));
    bookResults.push({ bookId: book.id, bookCode: book.code, lines: labeledLines, allocations: bookAllocations, installments: installmentsWithCarrying, realized: gainLoss.toFixed(), rounding: rounding.toFixed() });
  }
  const previewResult = { kind: input.kind, partyRef, partyName, quote, gross: gross.toFixed(), net, amount: amount.toFixed(), excess: excess.toFixed(), tax, books: bookResults };
  return { ...previewResult, fingerprint: hash(previewResult) };
}

export async function previewSettlement(client: PrismaClient, scope: SettlementScope, input: SettlementInput) {
  return client.$transaction(async tx => {
    await lock(tx, scope);
    return preview(tx, scope, input);
  });
}

async function audit(tx: Tx, scope: SettlementScope, operationId: string, action: string, payload: Prisma.InputJsonValue = {}) {
  await tx.auditLog.create({ data: { organizationId: scope.organizationId, branchId: scope.branchId, actorUserId: scope.actorUserId, entityType: "SettlementOperation", entityId: operationId, action, payload } });
}

export async function createSettlementTerm(client: PrismaClient, scope: SettlementScope, input: SettlementTermInput) {
  return client.$transaction(async tx => {
    await lock(tx, scope);
    await getSettings(tx, scope);
    const existing = await tx.settlementTerm.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, code: input.code } });
    if (existing) {
      if (existing.name !== input.name || JSON.stringify(existing.schedule) !== JSON.stringify(input.schedule)) throw new AccountingError("Term code already exists. Use a new code for a changed schedule", 409);
      return existing;
    }
    const term = await tx.settlementTerm.create({ data: { organizationId: scope.organizationId, companyId: scope.companyId, ...input, createdById: scope.actorUserId } });
    await tx.auditLog.create({ data: { organizationId: scope.organizationId, branchId: scope.branchId, actorUserId: scope.actorUserId, entityType: "SettlementTerm", entityId: term.id, action: "CREATE", payload: { code: term.code, schedule: input.schedule } } });
    return term;
  });
}

export async function prepareSettlement(client: PrismaClient, scope: SettlementScope, input: SettlementInput, key: string) {
  return client.$transaction(async tx => {
    await lock(tx, scope);
    const branchId = await ensureBranch(tx, scope);
    const fingerprint = hash([branchId, input]);
    const previous = await tx.settlementOperation.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, requestKey: key } });
    if (previous) {
      if (previous.requestFingerprint !== fingerprint || previous.branchId !== branchId || previous.createdById !== scope.actorUserId) throw new AccountingError("Settlement request key was already used by a different operation", 409);
      return previous;
    }

    const result = await preview(tx, scope, input);
    const openingKey = input.kind === "OPENING" ? hash([branchId, input.side, input.partyRef, input.reference.toUpperCase()]) : null;
    if (openingKey && await tx.settlementOperation.findFirst({ where: { ...scopeWhere(scope), openingKey }, select: { id: true } })) throw new AccountingError("This party and opening reference have already been recorded", 409);
    const record = await tx.settlementOperation.create({
      data: {
        organizationId: scope.organizationId, companyId: scope.companyId, branchId, kind: input.kind,
        side: input.side, partyRef: result.partyRef, partyName: result.partyName, currency: input.currency,
        date: new Date(input.date), reference: input.reference, openingKey, amount: result.amount, payload: input,
        requestKey: key, requestFingerprint: fingerprint, createdById: scope.actorUserId,
      },
    });
    await audit(tx, scope, record.id, "PREPARE", { reference: record.reference, type: record.kind, amount: result.amount, currency: record.currency });
    return record;
  });
}

async function assertOpenPeriods(tx: Tx, scope: CompanyScope, bookIds: string[], date: Date) {
  const settings = await getSettings(tx, scope);
  if (settings.lockDate && date <= settings.lockDate) throw new AccountingError("Accounting date is on or before the lock date", 409);
  if (await tx.fiscalPeriod.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: { in: bookIds }, status: "CLOSED", startsAt: { lte: date }, endsAt: { gte: date } }, select: { id: true } })) {
    throw new AccountingError("Accounting period is closed in an affected book", 409);
  }
}

async function assertValuationUnchanged(
  tx: Tx,
  scope: CompanyScope,
  input: { branchId: string; currency: string; date: Date; installmentIds: string[]; monetaryAccountIds: string[]; changesOpenItems: boolean },
) {
  const settings = await getSettings(tx, scope);
  if (input.currency === settings.baseCurrency) return;
  const runs = await tx.financeFxRun.findMany({
    where: {
      organizationId: scope.organizationId, companyId: scope.companyId, branchId: input.branchId, status: { in: [...stage] },
      OR: [{ accountingDate: { gte: input.date } }, { reversalDate: null }, { reversalDate: { gt: input.date } }],
    },
    select: { accountingDate: true, reversalDate: true, snapshot: true },
  });
  const installmentIds = new Set(input.installmentIds);
  const monetaryAccountIds = new Set(input.monetaryAccountIds);
  for (const run of runs) {
    const snapshot = run.snapshot as { valuation?: { source: string; itemId?: string; accountId: string }[]; policy?: { monetaryAccountIds?: string[] } };
    if (run.accountingDate >= input.date && (input.changesOpenItems || snapshot.policy?.monetaryAccountIds?.some(id => monetaryAccountIds.has(id)))) {
      throw new AccountingError("Posting would change a recorded closing FX valuation. Use an accounting date after that closing run", 409);
    }
    if ((!run.reversalDate || run.reversalDate > input.date) && snapshot.valuation?.some(position =>
      position.source === "OPEN_ITEM" ? !!position.itemId && installmentIds.has(position.itemId) : monetaryAccountIds.has(position.accountId),
    )) throw new AccountingError("Post the affected FX revaluation reversal before settling this amount", 409);
  }
}

async function postAndSave(tx: Tx, scope: SettlementScope, operation: SettlementOperation, input: SettlementInput, result: Awaited<ReturnType<typeof preview>>) {
  const date = operation.date;
  const booksToPost = result.books.filter(book => book.lines.length);
  await assertOpenPeriods(tx, scope, result.books.map(book => book.bookId), date);
  await assertValuationUnchanged(tx, scope, {
    date, branchId: operation.branchId, currency: operation.currency,
    installmentIds: result.books[0].allocations.map(row => row.installmentId),
    monetaryAccountIds: result.books.flatMap(book => book.lines.filter(line => line.label === "Cash settlement").map(line => line.accountId)),
    changesOpenItems: !!(result.books[0].allocations.length || result.books[0].installments.length),
  });
  const entries: { id: string; bookId: string }[] = [];
  if (booksToPost.length) {
    if (booksToPost.length !== result.books.length) throw new AccountingError("Mixed ledger-impact credit offsets require distinct control accounts or matching carrying rates in all books", 409);
    await postOperationalEntriesInTransaction(tx, {
      organizationId: scope.organizationId, companyId: scope.companyId, branchId: operation.branchId, journalId: input.journalId, date,
      description: `Settlement ${input.kind.toLowerCase()} · ${result.partyName}`, reference: input.reference, sourceType: SOURCE, sourceId: operation.id,
      eventType: eventType(input.kind, input.side), idempotencyKey: `settlement:${operation.id}`, actorUserId: scope.actorUserId,
      lines: result.books[0].lines, linesByBook: Object.fromEntries(result.books.map(book => [book.bookId, book.lines])),
      afterPostAll: async (transaction, posted) => {
        entries.push(...posted);
        if (result.tax) await recordTaxPosting(transaction, { organizationId: scope.organizationId, companyId: scope.companyId, branchId: operation.branchId,
          sourceType: SOURCE, sourceId: operation.id, accountingDate: date, currency: input.currency, functionalCurrency: result.quote.functionalCurrency, rate: result.quote.rate, calculation: result.tax, entries: posted });
      },
    });
    await tx.settlementLedgerLink.createMany({ data: entries.map(book => ({ operationId: operation.id, bookId: book.bookId, entryId: book.id })) });
  }
  if (result.books[0].installments.length) {
    const item = await tx.settlementOpenItem.create({ data: {
      organizationId: scope.organizationId, companyId: scope.companyId, branchId: operation.branchId, operationId: operation.id,
      isCredit: input.kind !== "OPENING" || input.isCredit, amount: input.kind === "OPENING" ? result.amount : result.excess,
    } });
    for (const row of result.books[0].installments) {
      await tx.settlementInstallment.create({ data: {
        openItemId: item.id, number: row.number, dueDate: new Date(row.dueDate), amount: row.amount,
        books: { create: result.books.map(book => ({ bookId: book.bookId, accountId: book.installments[row.number - 1].accountId, carrying: book.installments[row.number - 1].carrying })) },
      } });
    }
  }
  for (const [index, row] of result.books[0].allocations.entries()) {
    await tx.settlementAllocation.create({ data: {
      operationId: operation.id, installmentId: row.installmentId, amount: row.amount,
      books: { create: result.books.map(book => ({ bookId: book.bookId, carrying: book.allocations[index].carrying })) },
    } });
  }
  return { functionalCurrency: result.quote.functionalCurrency, rate: result.quote.rate, rateId: result.quote.rateId, net: result.net, entries };
}

export async function settlementCommand(client: PrismaClient, scope: SettlementScope, command: SettlementCommand, guard: (kind: SettlementKind) => void) {
  return client.$transaction(async tx => {
    await lock(tx, scope);
    const branchId = await ensureBranch(tx, scope);
    const operation = await tx.settlementOperation.findFirst({ where: { ...scopeWhere({ ...scope, branchId }), id: command.id }, include: { openItem: true, entries: true, allocations: true } });
    if (!operation) throw new AccountingError("Settlement operation not found in the selected branch", 404);
    guard(operation.kind);
    const parsed = settlementInput.safeParse(operation.payload);
    if (!parsed.success) throw new AccountingError("Settlement payload could not be read", 409);
    const input = parsed.data;
    if (command.action === "preview") {
      if (operation.status === "POSTED" || operation.status === "REVERSED") return operation;
      return preview(tx, scope, input);
    }
    if (command.action === "reverse") {
      const date = new Date(command.date);
      if (operation.status === "REVERSED") {
        if (operation.reversalReason !== command.reason || operation.reversedOn?.getTime() !== date.getTime()) throw new AccountingError("Settlement was already reversed with a different date or reason", 409);
        return operation;
      }
      if (operation.status !== "POSTED" || date < operation.date) throw new AccountingError("Reversal requires a posted settlement and a date on or after its posting", 409);
      if (operation.openItem && await tx.settlementAllocation.findFirst({
        where: { installment: { openItemId: operation.openItem.id }, operation: { status: { in: [...stage] }, OR: [{ reversedOn: null }, { reversedOn: { gt: date } }] } }, select: { id: true },
      })) throw new AccountingError("Reverse dependent allocations before reversing the item that funded them", 409);
      for (const allocation of operation.allocations) {
        const item = await tx.settlementInstallment.findUniqueOrThrow({ where: { id: allocation.installmentId }, select: { openItem: { select: { operation: { select: { reversedOn: true } } } } } });
        if (item.openItem.operation.reversedOn && date > item.openItem.operation.reversedOn) throw new AccountingError("Allocation reversal cannot follow the reversal of its source open item", 409);
      }
      const books = await tx.accountingBook.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId, isActive: true }, select: { id: true } });
      await assertOpenPeriods(tx, scope, [...new Set([...books.map(book => book.id), ...operation.entries.map(entry => entry.bookId)])], date);
      const cashLines = await tx.journalItem.findMany({ where: { organizationId: scope.organizationId, journalEntryId: { in: operation.entries.map(entry => entry.entryId) }, label: "Cash settlement" }, select: { accountId: true } });
      const createdInstallments = operation.openItem ? await tx.settlementInstallment.findMany({ where: { openItemId: operation.openItem.id }, select: { id: true } }) : [];
      await assertValuationUnchanged(tx, scope, {
        date, branchId, currency: operation.currency,
        installmentIds: [...operation.allocations.map(row => row.installmentId), ...createdInstallments.map(row => row.id)],
        monetaryAccountIds: cashLines.map(line => line.accountId),
        changesOpenItems: !!(createdInstallments.length || operation.allocations.length),
      });
      if (operation.entries.length) {
        const entries = await reverseOperationalEntriesInTransaction(tx, { organizationId: scope.organizationId, companyId: scope.companyId, branchId,
          sourceType: SOURCE, sourceId: operation.id, eventType: eventType(operation.kind, operation.side), date, actorUserId: scope.actorUserId, reason: command.reason });
        await tx.settlementLedgerLink.createMany({ data: entries.map(entry => ({ operationId: operation.id, bookId: entry.bookId, entryId: entry.entryId, reversal: true })) });
      }
      await audit(tx, scope, operation.id, "REVERSE", { reason: command.reason, date: command.date });
      return tx.settlementOperation.update({ where: { id: operation.id }, data: { status: "REVERSED", reversedOn: date, reversalReason: command.reason, reversedById: scope.actorUserId } });
    }
    const { action } = command;
    if (action === "approve" && operation.createdById === scope.actorUserId) throw new AccountingError("A different authorized user must approve the settlement", 403);
    if ((action === "submit" && operation.status === "SUBMITTED") || (action === "approve" && operation.status === "APPROVED") || (action === "post" && (operation.status === "POSTED" || operation.status === "REVERSED")) || (action === "cancel" && operation.status === "CANCELLED")) return operation;
    if (action === "cancel" && ["DRAFT", "SUBMITTED", "APPROVED"].includes(operation.status) && operation.createdById === scope.actorUserId) {
      await audit(tx, scope, operation.id, "CANCEL");
      return tx.settlementOperation.update({ where: { id: operation.id }, data: { status: "CANCELLED", openingKey: null } });
    }
    if (action === "submit" && operation.status === "DRAFT" && operation.createdById === scope.actorUserId) {
      const result = await preview(tx, scope, input);
      await audit(tx, scope, operation.id, "SUBMIT", { fingerprint: result.fingerprint });
      return tx.settlementOperation.update({ where: { id: operation.id }, data: { status: "SUBMITTED", previewFingerprint: result.fingerprint } });
    }
    if ((action === "approve" && operation.status === "SUBMITTED") || (action === "post" && operation.status === "APPROVED")) {
      const result = await preview(tx, scope, input);
      if (operation.previewFingerprint !== result.fingerprint) throw new AccountingError("Settlement preview changed. Cancel and prepare the request again for review", 409);
      if (action === "approve") {
        await audit(tx, scope, operation.id, "APPROVE", { fingerprint: result.fingerprint });
        return tx.settlementOperation.update({ where: { id: operation.id }, data: { status: "APPROVED", approvedById: scope.actorUserId } });
      }
      const posted = await postAndSave(tx, scope, operation, input, result);
      await audit(tx, scope, operation.id, "POST", posted);
      return tx.settlementOperation.update({ where: { id: operation.id }, data: { status: "POSTED", postedAt: new Date(), postedById: scope.actorUserId, result: posted } });
    }
    throw new AccountingError("Settlement action is unavailable in its current workflow state", 409);
  });
}

async function scopedInstallments(tx: Tx, scope: BookScope, asOf: Date) {
  return tx.settlementInstallment.findMany({
    where: { openItem: { ...scopeWhere(scope), operation: effective(asOf) } },
    include: { ...installmentsFor(asOf), openItem: { include: { operation: true } } },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });
}

function installmentPosition(row: Awaited<ReturnType<typeof scopedInstallments>>[number], bookId: string) {
  const book = row.books.find(value => value.bookId === bookId);
  const sign = signed(row.openItem.operation.side, row.openItem.isCredit);
  const open = new Decimal(row.amount).minus(sum(row.allocations.map(allocation => allocation.amount)));
  const carrying = new Decimal(book?.carrying ?? 0).minus(sum(row.allocations.map(allocation => allocation.books.find(line => line.bookId === bookId)?.carrying ?? 0)));
  return { open, carrying, book, sign };
}

export async function listOpenFxItems(tx: Tx, scope: BookScope, asOf: Date) {
  const settings = await getSettings(tx, scope);
  const rows = await scopedInstallments(tx, scope, asOf);
  return rows.flatMap(row => {
    const { currency } = row.openItem.operation;
    const { open, carrying, book, sign } = installmentPosition(row, scope.bookId);
    if (!book || open.isZero() || currency === settings.baseCurrency) return [];
    return [{ itemId: row.id, branchId: row.openItem.branchId, currency, amount: open.mul(sign).toFixed(), carrying: carrying.mul(sign).toFixed(), accountId: book.accountId }];
  });
}

export async function settlementWorkspace(client: PrismaClient, scope: SettlementScope, asOf: Date) {
  return client.$transaction(async tx => {
    const where = scopeWhere(scope);
    const company = await tx.company.findFirstOrThrow({ where: { id: scope.companyId, organizationId: scope.organizationId }, select: { name: true, functionalCurrency: true, locale: true } });
    const settings = await tx.accountingSettings.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId } });
    const rows = await scopedInstallments(tx, scope, asOf);
    const operations = await tx.settlementOperation.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, include: { entries: true, openItem: { select: { id: true } } } });
    const terms = await tx.settlementTerm.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId }, orderBy: { code: "asc" } });
    const accounts = await tx.account.findMany({ where: { ...scopeWhere({ ...scope, branchId: null }), isActive: true, type: { in: ["EQUITY", "ASSET"] }, OR: [{ branchId: null }, { branchId: scope.branchId }] }, select: { id: true, code: true, name: true, type: true }, orderBy: { code: "asc" } });
    const journals = await tx.accountingJournal.findMany({ where: { ...scopeWhere({ ...scope, branchId: null }), isActive: true, type: { in: ["MISCELLANEOUS", "BANK", "CASH"] }, OR: [{ branchId: null }, { branchId: scope.branchId }] }, select: { id: true, code: true, name: true, type: true }, orderBy: { code: "asc" } });
    const balances = new Map<string, Prisma.Decimal>();
    const aging = new Map<string, { side: SettlementSide; currency: string; current: Prisma.Decimal; overdue: Prisma.Decimal; credits: Prisma.Decimal }>();
    const itemRows = rows.map(row => {
      const { currency, side, partyName, partyRef, reference } = row.openItem.operation;
      const { open, carrying, book, sign } = installmentPosition(row, scope.bookId);
      if (book) balances.set(book.accountId, (balances.get(book.accountId) ?? new Decimal(0)).plus(carrying.mul(sign)));
      const agingStatus = row.openItem.isCredit ? "Unapplied credit" : row.dueDate < asOf ? "Overdue" : row.dueDate > asOf ? "Current" : "Due today";
      if (!open.isZero()) {
        const key = `${side}:${currency}`;
        const balance = aging.get(key) ?? { side, currency, current: new Decimal(0), overdue: new Decimal(0), credits: new Decimal(0) };
        const column = row.openItem.isCredit ? "credits" : row.dueDate < asOf ? "overdue" : "current";
        balance[column] = balance[column].plus(open);
        aging.set(key, balance);
      }
      return { installmentId: row.id, itemId: row.openItemId, branchId: row.openItem.branchId, number: row.number, currency, side, partyName, partyRef, reference,
        isCredit: row.openItem.isCredit, dueDate: day(row.dueDate), agingStatus, amount: row.amount.toFixed(), remaining: open.toFixed(), carrying: book ? carrying.toFixed() : null };
    });
    const counterparties = [...new Map(itemRows.map(row => [
      `${row.branchId}:${row.side}:${row.currency}:${row.partyRef}`, {
        itemId: row.itemId, branchId: row.branchId, currency: row.currency,
        side: row.side, partyName: row.partyName, partyRef: row.partyRef,
      },
    ])).values()].sort((a, b) => a.partyName.localeCompare(b.partyName) || a.partyRef.localeCompare(b.partyRef));
    for (const id of [settings?.defaultReceivableId, settings?.defaultPayableId]) if (id && !balances.has(id)) balances.set(id, new Decimal(0));
    const effectiveControls = await tx.bookAccountMapping.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId,
      eventType: { in: ["SETTLEMENT_OPENING_RECEIVABLE", "SETTLEMENT_OPENING_PAYABLE", "SETTLEMENT_PAYMENT_RECEIVABLE", "SETTLEMENT_PAYMENT_PAYABLE"] },
      validFrom: { lte: asOf }, sourceAccountId: { in: [settings?.defaultReceivableId, settings?.defaultPayableId].filter((id): id is string => !!id) },
    }, select: { targetAccountId: true } });
    for (const { targetAccountId } of effectiveControls) if (!balances.has(targetAccountId)) balances.set(targetAccountId, new Decimal(0));
    const actual = await tx.journalItem.groupBy({ by: ["accountId"], where: { organizationId: scope.organizationId, ...(scope.branchId ? { branchId: scope.branchId } : {}),
      accountId: { in: [...balances.keys()] }, journalEntry: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, status: { in: [...stage] }, date: { lte: asOf } },
    }, _sum: { debit: true, credit: true } });
    const controlAccounts = await tx.account.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId, id: { in: [...balances.keys()] } }, select: { id: true, code: true, name: true } });
    const reconciliation = controlAccounts.map(account => {
      const row = actual.find(group => group.accountId === account.id);
      const ledger = new Decimal(row?._sum.debit ?? 0).minus(row?._sum.credit ?? 0);
      const subledger = balances.get(account.id) ?? new Decimal(0);
      return { ...account, ledger: ledger.toFixed(), subledger: subledger.toFixed(), difference: ledger.minus(subledger).toFixed() };
    });
    return { company, branchId: scope.branchId, bookId: scope.bookId, asOf: day(asOf), actorUserId: scope.actorUserId, terms, accounts, journals,
      operations: operations.map(operation => ({ ...operation, date: day(operation.date), reversedOn: operation.reversedOn ? day(operation.reversedOn) : null })),
      openItems: itemRows.filter(row => row.remaining !== "0"), counterparties, reconciliation,
      aging: [...aging.values()].map(row => ({ ...row, current: row.current.toFixed(), overdue: row.overdue.toFixed(), credits: row.credits.toFixed() })) };
  }, { isolationLevel: "RepeatableRead" });
}
