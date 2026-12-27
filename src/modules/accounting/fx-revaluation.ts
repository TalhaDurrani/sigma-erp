import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { AccountingError, postJournalEntryInTransaction, reverseOwnedJournalInTransaction } from "@/modules/accounting/service";
import { listOpenFxItems } from "@/modules/accounting/settlement-service";
import { fxDate, fxFingerprint, functionalValue, getFxCompany, resolveFxPolicy, resolveFxQuote, type FxBookScope } from "@/modules/accounting/fx";

type Scope = FxBookScope & { branchId: string };
const Decimal = Prisma.Decimal.clone({ precision: 64 });
type Position = { source: "LEDGER" | "OPEN_ITEM"; itemId?: string; accountId: string; currency: string; amount: string; carrying: string };
type RevaluationLine = { accountId: string; label: string; debit: string; credit: string };

async function previewInTransaction(tx: Prisma.TransactionClient, scope: Scope, date: Date, journalId: string) {
  const endOfDate = new Date(`${fxDate(date)}T23:59:59.999Z`);
  const [company, policy, journal, branch, previous, settings] = await Promise.all([
    getFxCompany(tx, scope),
    resolveFxPolicy(tx, { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId }),
    tx.accountingJournal.findFirst({
      where: { id: journalId, organizationId: scope.organizationId, companyId: scope.companyId, type: "MISCELLANEOUS", isActive: true, OR: [{ branchId: null }, { branchId: scope.branchId }] },
      select: { id: true, code: true, name: true },
    }),
    tx.branch.findFirst({ where: { id: scope.branchId, companyId: scope.companyId, organizationId: scope.organizationId, status: "ACTIVE" }, select: { name: true } }),
    tx.financeFxRun.findFirst({
      where: { ...scope, status: "REVERSED", OR: [{ reversalDate: { gt: date } }, { accountingDate: { gt: date } }] },
      select: { id: true },
    }),
    tx.accountingSettings.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId }, select: { defaultReceivableId: true, defaultPayableId: true, employeePayableId: true } }),
  ]);
  if (company.status !== "ACTIVE" || !settings) throw new AccountingError("Complete company accounting setup before revaluation", 409);
  if (!journal || !branch) throw new AccountingError("Select an active miscellaneous journal and company branch", 422);
  if (previous) throw new AccountingError("Selected date precedes a recorded revaluation or its reversal", 409);
  const { unrealizedGainAccountId, unrealizedLossAccountId, assetAdjustmentAccountId, liabilityAdjustmentAccountId } = policy;
  if (!unrealizedGainAccountId || !unrealizedLossAccountId || !assetAdjustmentAccountId || !liabilityAdjustmentAccountId) {
    throw new AccountingError("Configure unrealized gain, loss and balance sheet adjustment accounts in this book", 409);
  }
  const [period, lock] = await Promise.all([
    tx.fiscalPeriod.findFirst({
      where: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, status: "CLOSED", startsAt: { lte: date }, endsAt: { gte: date } }, select: { id: true },
    }),
    tx.accountingSettings.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, lockDate: { gte: date } }, select: { id: true } }),
  ]);
  if (period || lock) throw new AccountingError("The valuation date is locked or in a closed period", 409);

  const [openItems, ledger] = await Promise.all([
    listOpenFxItems(tx, scope, date),
    tx.journalItem.groupBy({
      by: ["accountId", "currency"],
      where: {
        organizationId: scope.organizationId, branchId: scope.branchId, accountId: { in: policy.monetaryAccountIds },
        currency: { not: company.functionalCurrency }, amountCurrency: { not: null },
        journalEntry: { companyId: scope.companyId, bookId: scope.bookId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: endOfDate } },
      },
      _sum: { amountCurrency: true, debit: true, credit: true },
    }),
  ]);
  const controlAccountIds = new Set([...openItems.map(item => item.accountId), settings.defaultReceivableId, settings.defaultPayableId, settings.employeePayableId]);
  if (controlAccountIds.has(assetAdjustmentAccountId) || controlAccountIds.has(liabilityAdjustmentAccountId)) {
    throw new AccountingError("A revaluation adjustment account is in use as a subledger control account", 409);
  }
  const positions: Position[] = openItems.map(item => ({ source: "OPEN_ITEM", itemId: item.itemId, accountId: item.accountId, currency: item.currency, amount: item.amount, carrying: item.carrying }));
  for (const balance of ledger) {
    if (controlAccountIds.has(balance.accountId)) continue;
    const amount = new Decimal(balance._sum.amountCurrency ?? 0);
    const carrying = new Decimal(balance._sum.debit ?? 0).minus(balance._sum.credit ?? 0);
    if (amount.isZero() && carrying.isZero()) continue;
    positions.push({ source: "LEDGER", accountId: balance.accountId, currency: balance.currency, amount: amount.toFixed(), carrying: carrying.toFixed() });
  }
  positions.sort((a, b) => JSON.stringify([a.accountId, a.currency, a.itemId]).localeCompare(JSON.stringify([b.accountId, b.currency, b.itemId])));
  const accountIds = [...new Set([assetAdjustmentAccountId, liabilityAdjustmentAccountId, unrealizedGainAccountId, unrealizedLossAccountId, ...positions.map(position => position.accountId)])];
  const accounts = await tx.account.findMany({
    where: { organizationId: scope.organizationId, companyId: scope.companyId, id: { in: accountIds }, OR: [{ branchId: null }, { branchId: scope.branchId }] },
    select: { id: true, code: true, name: true, type: true, isActive: true },
  });
  const accountsById = new Map(accounts.map(account => [account.id, account]));
  const adjustments = [assetAdjustmentAccountId, liabilityAdjustmentAccountId, unrealizedGainAccountId, unrealizedLossAccountId];
  if (accountIds.length !== accounts.length || adjustments.some(id => !accountsById.get(id)?.isActive)) throw new AccountingError("An FX valuation account is unavailable", 409);

  const currencies = [...new Set(positions.map(position => position.currency))];
  const quotes = new Map(await Promise.all(currencies.map(async currency => {
    const quote = await resolveFxQuote(tx, scope, { currency, date, kind: "CLOSING" });
    if (quote.effectiveDate !== fxDate(date)) throw new AccountingError(`Record a closing rate for ${currency} on ${fxDate(date)} before revaluation`, 422);
    return [currency, quote] as const;
  })));
  const totals = new Map<string, InstanceType<typeof Decimal>>();
  function add(accountId: string, amount: InstanceType<typeof Decimal>) {
    totals.set(accountId, (totals.get(accountId) ?? new Decimal(0)).plus(amount));
  }
  const valuation = positions.map(position => {
    const account = accountsById.get(position.accountId)!;
    if (account.type !== "ASSET" && account.type !== "LIABILITY") throw new AccountingError("Currency revaluation requires monetary assets or liabilities", 422);
    const quote = quotes.get(position.currency)!;
    const translated = functionalValue(position.amount, quote);
    const delta = translated.minus(position.carrying);
    if (!delta.isZero()) {
      add(account.type === "ASSET" ? assetAdjustmentAccountId : liabilityAdjustmentAccountId, delta);
      add(delta.isPositive() ? unrealizedGainAccountId : unrealizedLossAccountId, delta.negated());
    }
    return { ...position, accountCode: account.code, accountName: account.name, quote, translated: translated.toFixed(), delta: delta.toFixed() };
  });
  const lines: RevaluationLine[] = [...totals]
    .filter(([, amount]) => !amount.isZero())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([accountId, amount]) => ({
      accountId, label: accountsById.get(accountId)!.name, debit: amount.isPositive() ? amount.toFixed() : "0", credit: amount.isNegative() ? amount.abs().toFixed() : "0",
    }));
  const snapshot = {
    accountingDate: fxDate(date), functionalCurrency: company.functionalCurrency, journalId: journal.id,
    valuation, lines, policy: { unrealizedGainAccountId, unrealizedLossAccountId, assetAdjustmentAccountId, liabilityAdjustmentAccountId, monetaryAccountIds: policy.monetaryAccountIds },
  };
  return { snapshot, fingerprint: fxFingerprint([scope, snapshot]) };
}

type Preview = Awaited<ReturnType<typeof previewInTransaction>>;

export async function previewFxRevaluation(client: PrismaClient, scope: Scope, date: Date, journalId: string) {
  return client.$transaction(tx => previewInTransaction(tx, scope, date, journalId), { isolationLevel: "RepeatableRead" });
}

export async function submitFxRevaluation(client: PrismaClient, scope: Scope, actorUserId: string, input: { date: Date; journalId: string; requestKey: string; fingerprint: string }) {
  return client.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
    const previous = await tx.financeFxRun.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, requestKey: input.requestKey } });
    if (previous) {
      const snapshot = previous.snapshot as Preview["snapshot"];
      if (previous.bookId !== scope.bookId || previous.branchId !== scope.branchId || previous.previewFingerprint !== input.fingerprint
        || previous.accountingDate.getTime() !== input.date.getTime() || snapshot.journalId !== input.journalId) throw new AccountingError("FX request key was used with different values", 409);
      return previous;
    }
    const active = await tx.financeFxRun.findFirst({ where: { ...scope, status: { in: ["SUBMITTED", "APPROVED", "POSTED"] } }, select: { id: true } });
    if (active) throw new AccountingError("Finish, cancel or reverse the existing revaluation before submitting a new run", 409);
    const { snapshot, fingerprint } = await previewInTransaction(tx, scope, input.date, input.journalId);
    if (input.fingerprint !== fingerprint) throw new AccountingError("FX valuation changed. Preview it again before submitting", 409);
    if (!snapshot.lines.length) throw new AccountingError("The valuation has no adjustments to post", 422);
    const run = await tx.financeFxRun.create({ data: { ...scope, accountingDate: input.date, requestKey: input.requestKey, previewFingerprint: fingerprint, snapshot, preparedById: actorUserId } });
    await audit(tx, scope, actorUserId, run.id, "SUBMIT", { fingerprint, accountingDate: snapshot.accountingDate, positions: snapshot.valuation.length });
    return run;
  });
}

async function audit(tx: Prisma.TransactionClient, scope: Scope, actorUserId: string, entityId: string, action: string, payload: Prisma.InputJsonObject) {
  await tx.auditLog.create({ data: {
    organizationId: scope.organizationId, branchId: scope.branchId, actorUserId, entityType: "FinanceFxRun", entityId, action,
    payload: { ...payload, companyId: scope.companyId, bookId: scope.bookId },
  } });
}

export type FxRunAction =
  | { action: "approve" | "reject" | "cancel"; id: string; reason: string }
  | { action: "post"; id: string }
  | { action: "reverse"; id: string; date: Date; reason: string };

export async function updateFxRun(client: PrismaClient, scope: Scope, actorUserId: string, input: FxRunAction) {
  return client.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
    const run = await tx.financeFxRun.findFirst({ where: { ...scope, id: input.id } });
    if (!run) throw new AccountingError("Revaluation not found in the selected book and branch", 404);
    if (input.action === "reverse") {
      if (run.status === "REVERSED") {
        if (run.reversalDate?.getTime() !== input.date.getTime() || run.reversalReason !== input.reason) throw new AccountingError("The valuation was already reversed with a different date or reason", 409);
        return run;
      }
      if (run.status !== "POSTED" || !run.postedEntryId) throw new AccountingError("Only a posted valuation can be reversed", 409);
      const reversal = await reverseOwnedJournalInTransaction(tx, { ...scope, sourceType: "FX_REVALUATION", entryId: run.postedEntryId, date: input.date, actorUserId, reason: input.reason });
      const saved = await tx.financeFxRun.update({ where: { id: run.id }, data: { status: "REVERSED", reversalEntryId: reversal.id, reversalDate: input.date, reversalReason: input.reason } });
      await audit(tx, scope, actorUserId, run.id, "REVERSE", { entryId: reversal.id, accountingDate: fxDate(input.date), reason: input.reason });
      return saved;
    }
    if (input.action === "post") {
      if (run.status === "POSTED" || run.status === "REVERSED") return run;
      if (run.status !== "APPROVED" || !run.approvedById || run.approvedById === run.preparedById) throw new AccountingError("An independent approval is required", 409);
      const stored = run.snapshot as Preview["snapshot"];
      const { snapshot, fingerprint } = await previewInTransaction(tx, scope, run.accountingDate, stored.journalId);
      if (fingerprint !== run.previewFingerprint) throw new AccountingError("The approved valuation changed. Cancel it and submit a fresh preview", 409);
      const entry = await postJournalEntryInTransaction(tx, {
        ...scope, journalId: snapshot.journalId, date: run.accountingDate, description: `FX revaluation ${snapshot.accountingDate}`,
        sourceType: "FX_REVALUATION", sourceId: run.id, idempotencyKey: `fx-revaluation:${run.id}`, actorUserId, lines: snapshot.lines,
      });
      const saved = await tx.financeFxRun.update({ where: { id: run.id }, data: { status: "POSTED", postedEntryId: entry.id } });
      await audit(tx, scope, actorUserId, run.id, "POST", { entryId: entry.id, fingerprint, accountingDate: snapshot.accountingDate });
      return saved;
    }
    if (input.action === "cancel") {
      if (run.preparedById !== actorUserId) throw new AccountingError("Only the preparer can cancel this valuation", 403);
      if (run.status === "CANCELLED") return run;
      if (run.status !== "SUBMITTED" && run.status !== "APPROVED") throw new AccountingError("This valuation can no longer be cancelled", 409);
      const saved = await tx.financeFxRun.update({ where: { id: run.id }, data: { status: "CANCELLED" } });
      await audit(tx, scope, actorUserId, run.id, "CANCEL", { reason: input.reason });
      return saved;
    }
    if (run.preparedById === actorUserId) throw new AccountingError("The preparer cannot review their own valuation", 403);
    const status = input.action === "approve" ? "APPROVED" : "REJECTED";
    if (run.status === status && run.approvedById === actorUserId && run.decisionReason === input.reason) return run;
    if (run.status !== "SUBMITTED") throw new AccountingError("Only submitted valuations can be reviewed", 409);
    const saved = await tx.financeFxRun.update({ where: { id: run.id }, data: { status, approvedById: actorUserId, decisionAt: new Date(), decisionReason: input.reason } });
    await audit(tx, scope, actorUserId, run.id, status, { reason: input.reason });
    return saved;
  });
}
