import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { AccountingError } from "@/modules/accounting/service";
import { currencyPrecision } from "@/modules/accounting/precision";

export type FxCompanyScope = { organizationId: string; companyId: string };
export type FxBookScope = FxCompanyScope & { bookId: string };
export type FxRateKind = "SPOT" | "CLOSING";
type Client = Prisma.TransactionClient | PrismaClient;
const Decimal = Prisma.Decimal.clone({ precision: 64 });
const currencyKeys = new Set(Intl.supportedValuesOf("currency"));

export type FxQuote = {
  currency: string;
  functionalCurrency: string;
  rate: string;
  rateId: string | null;
  source: string;
  effectiveDate: string;
};

export function isFxCurrency(value: string) {
  return currencyKeys.has(value);
}

export function fxDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function fxFingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function getFxCompany(client: Client, scope: FxCompanyScope) {
  const company = await client.company.findFirst({
    where: { id: scope.companyId, organizationId: scope.organizationId },
    select: { name: true, functionalCurrency: true, locale: true, timezone: true, status: true },
  });
  if (!company) throw new AccountingError("Company not found", 404);
  return company;
}

// One unit of the document currency equals rate units of the company's functional currency.
export async function resolveFxQuote(
  client: Client,
  scope: FxCompanyScope,
  input: { currency: string; date: Date; kind?: FxRateKind },
): Promise<FxQuote> {
  const { functionalCurrency } = await getFxCompany(client, scope);
  const kind = input.kind ?? "SPOT";
  if (!isFxCurrency(input.currency) || !isFxCurrency(functionalCurrency)) throw new AccountingError("An ISO currency is required", 422);
  if (input.currency === functionalCurrency) {
    return { currency: input.currency, functionalCurrency, rate: "1", rateId: null, source: "Functional currency", effectiveDate: fxDate(input.date) };
  }
  const quote = await client.financeFxRate.findFirst({
    where: { organizationId: scope.organizationId, companyId: scope.companyId, currency: input.currency, functionalCurrency, kind, effectiveDate: { lte: input.date } },
    orderBy: [{ effectiveDate: "desc" }, { revision: "desc" }],
  });
  if (!quote) throw new AccountingError(`No ${kind.toLowerCase()} rate for ${input.currency} to ${functionalCurrency} on ${fxDate(input.date)}`, 422);
  return { currency: quote.currency, functionalCurrency, rate: quote.rate.toFixed(), rateId: quote.id, source: quote.source, effectiveDate: fxDate(quote.effectiveDate) };
}

export function functionalValue(amount: Prisma.Decimal.Value, quote: Pick<FxQuote, "rate" | "functionalCurrency">) {
  const result = new Decimal(amount).mul(quote.rate).toDecimalPlaces(currencyPrecision(quote.functionalCurrency), Decimal.ROUND_HALF_UP);
  if (!result.isFinite() || result.abs().gte("1000000000000000000")) throw new AccountingError("Converted amount exceeds the ledger amount limit", 422);
  return result;
}

export async function resolveFxPolicy(client: Client, scope: FxBookScope) {
  const policy = await client.financeFxPolicy.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId } });
  if (!policy) throw new AccountingError("Configure FX gain and loss accounts for this book", 409);
  return policy;
}

export async function recordFxRate(client: PrismaClient, scope: FxCompanyScope, actorUserId: string, input: {
  currency: string; date: Date; rate: string; kind: FxRateKind; source: string; reason: string; requestKey: string;
}) {
  return client.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
    const { functionalCurrency, status } = await getFxCompany(tx, scope);
    if (status !== "ACTIVE") throw new AccountingError("Complete company accounting setup before recording rates", 409);
    if (input.currency === functionalCurrency) throw new AccountingError("The functional currency always has a rate of one", 422);
    const rate = new Decimal(input.rate);
    const dimensions = { ...scope, currency: input.currency, functionalCurrency, kind: input.kind, effectiveDate: input.date };
    const fingerprint = fxFingerprint([dimensions, rate.toFixed(), input.source, input.reason]);
    const previous = await tx.financeFxRate.findFirst({ where: { ...scope, requestKey: input.requestKey } });
    if (previous) {
      if (previous.requestFingerprint !== fingerprint) throw new AccountingError("Rate request key was used with different values", 409);
      return previous;
    }
    const prior = await tx.financeFxRate.findFirst({ where: dimensions, orderBy: { revision: "desc" }, select: { revision: true } });
    const saved = await tx.financeFxRate.create({ data: {
      ...dimensions, rate, revision: (prior?.revision ?? 0) + 1, source: input.source, reason: input.reason,
      requestKey: input.requestKey, requestFingerprint: fingerprint, createdById: actorUserId,
    } });
    await tx.auditLog.create({ data: {
      organizationId: scope.organizationId, actorUserId, entityType: "FinanceFxRate", entityId: saved.id,
      action: "RECORD_RATE", payload: { companyId: scope.companyId, rate: rate.toFixed(), currency: saved.currency, functionalCurrency, kind: saved.kind, date: fxDate(saved.effectiveDate), source: saved.source, reason: saved.reason, revision: saved.revision },
    } });
    return saved;
  });
}

type FxAccounts = {
  realizedGainAccountId: string;
  realizedLossAccountId: string;
  unrealizedGainAccountId: string | null;
  unrealizedLossAccountId: string | null;
  assetAdjustmentAccountId: string | null;
  liabilityAdjustmentAccountId: string | null;
  monetaryAccountIds: string[];
};

export async function saveFxPolicy(client: PrismaClient, scope: FxBookScope, actorUserId: string, accounts: FxAccounts, reason: string) {
  return client.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
    const settings = await tx.accountingSettings.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId } });
    if (!settings) throw new AccountingError("Complete company accounting setup before configuring FX", 409);
    const namedAccounts = [
      { id: accounts.realizedGainAccountId, type: "INCOME" },
      { id: accounts.realizedLossAccountId, type: "EXPENSE" },
      { id: accounts.unrealizedGainAccountId, type: "INCOME" },
      { id: accounts.unrealizedLossAccountId, type: "EXPENSE" },
      { id: accounts.assetAdjustmentAccountId, type: "ASSET" },
      { id: accounts.liabilityAdjustmentAccountId, type: "LIABILITY" },
    ].filter((account): account is { id: string; type: string } => account.id !== null);
    const ids = [...new Set([...namedAccounts.map(account => account.id), ...accounts.monetaryAccountIds])];
    const ledgerAccounts = await tx.account.findMany({
      where: { id: { in: ids }, organizationId: scope.organizationId, companyId: scope.companyId, branchId: null, isActive: true },
      select: { id: true, type: true },
    });
    const types = new Map(ledgerAccounts.map(account => [account.id, account.type]));
    if (ids.length !== ledgerAccounts.length || namedAccounts.some(account => types.get(account.id) !== account.type)) {
      throw new AccountingError("FX mappings must reference active, shared accounts of the required types", 422);
    }
    const controlIds = [settings.defaultReceivableId, settings.defaultPayableId, settings.employeePayableId];
    if (accounts.monetaryAccountIds.some(id => controlIds.includes(id) || namedAccounts.some(account => account.id === id) || !["ASSET", "LIABILITY"].includes(types.get(id) ?? ""))
      || (accounts.assetAdjustmentAccountId && controlIds.includes(accounts.assetAdjustmentAccountId))
      || (accounts.liabilityAdjustmentAccountId && controlIds.includes(accounts.liabilityAdjustmentAccountId))) {
      throw new AccountingError("Choose distinct valuation accounts and exclude receivable, payable and employee control accounts from monetary GL positions", 422);
    }
    const data = { ...accounts, monetaryAccountIds: [...new Set(accounts.monetaryAccountIds)].sort() };
    const previous = await tx.financeFxPolicy.findFirst({ where: scope });
    if (previous && Object.entries(data).every(([key, value]) => JSON.stringify(previous[key as keyof typeof data]) === JSON.stringify(value))) return previous;
    const saved = await tx.financeFxPolicy.upsert({ where: { bookId: scope.bookId }, create: { ...scope, ...data }, update: data });
    await tx.auditLog.create({ data: {
      organizationId: scope.organizationId, actorUserId, entityType: "FinanceFxPolicy", entityId: scope.bookId,
      action: "CONFIGURE_FX", payload: { companyId: scope.companyId, old: previous ? {
        realizedGainAccountId: previous.realizedGainAccountId, realizedLossAccountId: previous.realizedLossAccountId,
        unrealizedGainAccountId: previous.unrealizedGainAccountId, unrealizedLossAccountId: previous.unrealizedLossAccountId,
        assetAdjustmentAccountId: previous.assetAdjustmentAccountId, liabilityAdjustmentAccountId: previous.liabilityAdjustmentAccountId,
        monetaryAccountIds: previous.monetaryAccountIds,
      } : null, updated: data, reason },
    } });
    return saved;
  });
}
