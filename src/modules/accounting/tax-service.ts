import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { AccountingError } from "@/modules/accounting/service";
import { functionalValue } from "@/modules/accounting/fx";
import {
  calculateTax, TaxDecimal, taxRuleSchema, type TaxCalculation, type TaxDirection, type TaxLeg,
  type TaxRuleInput, type TaxTiming, taxJournalAmounts,
} from "@/modules/accounting/tax-calculation";

export type TaxCompany = { organizationId: string; companyId: string };
export type TaxActor = TaxCompany & { actorUserId: string; branchId: string | null };

export async function lockTaxCompany(tx: Prisma.TransactionClient, organizationId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId}, 0))::text`;
}

export async function createTaxRule(client: PrismaClient, scope: TaxActor, input: TaxRuleInput) {
  return client.$transaction(async tx => {
    await lockTaxCompany(tx, scope.organizationId);
    const { organizationId, companyId, actorUserId } = scope;
    const { code, direction, timing } = input;
    const effectiveFrom = new Date(input.effectiveFrom);
    const effectiveThrough = input.effectiveThrough ? new Date(input.effectiveThrough) : null;
    const overlap = await tx.financeTaxRule.findFirst({
      where: {
        organizationId, companyId, code, direction, timing,
        effectiveFrom: { lte: effectiveThrough ?? new Date("9999-12-31") },
        OR: [{ effectiveThrough: null }, { effectiveThrough: { gte: effectiveFrom } }],
      },
      select: { id: true },
    });
    if (overlap) throw new AccountingError("An effective rule overlaps these dates. End the previous version before adding its successor.", 409);
    const accountIds = input.legs.flatMap(leg => leg.accountId ? [leg.accountId] : []);
    const [settings, accounts] = await Promise.all([
      tx.accountingSettings.findFirst({ where: { organizationId, companyId }, select: { defaultReceivableId: true, defaultPayableId: true, employeePayableId: true } }),
      tx.account.findMany({
        where: { organizationId, companyId, id: { in: accountIds }, branchId: null, isActive: true },
        select: { id: true, type: true },
      }),
    ]);
    const controlAccounts = [settings?.defaultReceivableId, settings?.defaultPayableId, settings?.employeePayableId];
    for (const leg of input.legs) {
      if (!leg.accountId) continue;
      const liability = leg.kind === "WITHHOLDING" ? direction === "PURCHASE" : direction === "SALE";
      const expected = liability ? "LIABILITY" : "ASSET";
      if (controlAccounts.includes(leg.accountId) || !accounts.some(account => account.id === leg.accountId && account.type === expected)) {
        throw new AccountingError(`Tax leg ${leg.code} requires an active company-wide ${expected.toLowerCase()} account outside receivable and payable controls`, 422);
      }
    }
    const rule = await tx.financeTaxRule.create({
      data: { organizationId, companyId, code, name: input.name, direction, timing, effectiveFrom, effectiveThrough, legs: input.legs, createdById: actorUserId },
    });
    await tx.auditLog.create({
      data: {
        organizationId, branchId: scope.branchId, actorUserId, action: "CREATE",
        entityType: "FinanceTaxRule", entityId: rule.id,
        payload: { companyId, ...input },
      },
    });
    return rule;
  });
}

export async function endTaxRule(client: PrismaClient, scope: TaxActor, input: { id: string; effectiveThrough: string; reason: string }) {
  return client.$transaction(async tx => {
    await lockTaxCompany(tx, scope.organizationId);
    const { organizationId, companyId, actorUserId } = scope;
    const effectiveThrough = new Date(input.effectiveThrough);
    const rule = await tx.financeTaxRule.findFirst({ where: { id: input.id, organizationId, companyId } });
    if (!rule) throw new AccountingError("Tax rule not found", 404);
    const posted = await tx.postedTaxDetail.findFirst({
      where: { organizationId, companyId, ruleId: rule.id, accountingDate: { gt: effectiveThrough } },
      select: { id: true },
    });
    if (effectiveThrough < rule.effectiveFrom || (rule.effectiveThrough && effectiveThrough > rule.effectiveThrough) || posted) {
      throw new AccountingError("The new end date must shorten the rule and preserve its posted history", 409);
    }
    const saved = await tx.financeTaxRule.update({ where: { id: rule.id }, data: { effectiveThrough } });
    await tx.auditLog.create({
      data: {
        organizationId, branchId: scope.branchId, actorUserId, action: "END_RULE",
        entityType: "FinanceTaxRule", entityId: rule.id,
        payload: { companyId, effectiveThrough: input.effectiveThrough, reason: input.reason },
      },
    });
    return saved;
  });
}

export async function resolveTaxCalculation(tx: Prisma.TransactionClient, input: TaxCompany & {
  code: string; date: Date; currency: string; amount: string; direction: TaxDirection; timing?: TaxTiming;
}): Promise<TaxCalculation> {
  const { organizationId, companyId, code, direction, date } = input;
  const timing = input.timing ?? "DOCUMENT";
  const day = new Date(date.toISOString().slice(0, 10));
  const rules = await tx.financeTaxRule.findMany({
    where: {
      organizationId, companyId, code, direction, timing, effectiveFrom: { lte: day },
      OR: [{ effectiveThrough: null }, { effectiveThrough: { gte: day } }],
    },
    take: 2,
  });
  if (rules.length !== 1) {
    throw new AccountingError(rules.length === 0 ? "No tax rule is effective for this date, direction and timing" : "Overlapping effective tax versions", 409);
  }
  const rule = rules[0];
  const parsed = taxRuleSchema.safeParse({
    ...rule, effectiveFrom: rule.effectiveFrom.toISOString().slice(0, 10),
    effectiveThrough: rule.effectiveThrough?.toISOString().slice(0, 10) ?? null,
  });
  if (!parsed.success) throw new AccountingError("The configured tax rule is invalid", 409);
  try {
    return { ...calculateTax({ ...input, legs: parsed.data.legs }), ruleId: rule.id, ruleCode: rule.code };
  } catch (error) {
    throw new AccountingError(error instanceof Error ? error.message : "Tax calculation failed", 422);
  }
}

export async function recordTaxPosting(tx: Prisma.TransactionClient, input: TaxCompany & {
  branchId: string | null;
  sourceType: string;
  sourceId: string;
  accountingDate: Date;
  currency: string;
  functionalCurrency: string;
  rate: string;
  calculation: TaxCalculation;
  entries: { id: string; bookId: string }[];
  lineNumber?: number;
  postingLabel?: (legCode: string) => string;
}) {
  const {
    organizationId, companyId, branchId, sourceType, sourceId, accountingDate,
    currency, functionalCurrency, rate, calculation, entries,
  } = input;
  if (calculation.currency !== currency) throw new AccountingError("Tax snapshot currency does not match the posting", 422);
  const functional = (amount: string) => functionalValue(amount, { rate, functionalCurrency });
  const linkedLines = taxJournalAmounts(calculation).lines;
  const ledgerLines = await tx.journalItem.findMany({
    where: { organizationId, journalEntryId: { in: entries.map(entry => entry.id) } },
    select: { accountId: true, label: true, debit: true, credit: true, journalEntryId: true },
  });
  await tx.postedTaxDetail.createMany({
    data: entries.flatMap(entry => calculation.legs.map(leg => {
      const expected = linkedLines.find(line => line.label === leg.code);
      const expectedAmount = expected ? functional(expected.debit).minus(functional(expected.credit)) : new TaxDecimal(0);
      const linked = ledgerLines.filter(line => line.journalEntryId === entry.id
        && line.label === (input.postingLabel?.(leg.code) ?? leg.code)
        && new TaxDecimal(line.debit).minus(line.credit).equals(expectedAmount));
      if (!expectedAmount.isZero() && linked.length !== 1) {
        throw new AccountingError(`Posted ledger does not reconcile to tax leg ${leg.code}`, 409);
      }
      return {
        organizationId, companyId, branchId, bookId: entry.bookId, journalEntryId: entry.id, sourceType, sourceId,
        ruleId: calculation.ruleId, ruleCode: calculation.ruleCode, legCode: leg.code, lineNumber: input.lineNumber ?? 1,
        direction: calculation.direction, taxKind: leg.kind, accountingDate, currency, functionalCurrency, exchangeRate: rate,
        ratePercent: leg.ratePercent, recoverablePercent: leg.recoverablePercent, taxableBase: leg.taxableBase,
        tax: leg.tax, recoverable: leg.recoverable,
        functionalBase: functional(leg.taxableBase), functionalTax: functional(leg.tax), functionalRecovery: functional(leg.recoverable),
        postedAccountId: expected && linked.length === 1 ? linked[0].accountId : null,
        postedFunctionalAmount: expectedAmount,
      };
    })),
  });
}

type TaxSummary = {
  ruleCode: string;
  legCode: string;
  direction: string;
  taxKind: TaxLeg["kind"];
  currency: string;
  functionalCurrency: string;
  taxableBase: string;
  tax: string;
  recoverable: string;
  functionalBase: string;
  functionalTax: string;
  functionalRecovery: string;
};
type TaxActivity = TaxSummary & {
  id: string;
  accountingDate: string;
  sourceType: string;
  sourceId: string;
  lineNumber: number;
  entryNumber: string | null;
  entryId: string;
  reversal: boolean;
  postedAccountId: string | null;
  postedAccountCode: string | null;
  postedFunctionalAmount: string;
};

export function readTaxRegister(client: PrismaClient, scope: TaxCompany & { bookId: string; branchId?: string | null },
  from: string, through: string, offset: number) {
  const parameters = [scope.organizationId, scope.companyId, scope.bookId, scope.branchId !== undefined, scope.branchId ?? null, from, through];
  // SQL text is static. All scope and date inputs are bound with PostgreSQL parameters.
  const activity = `
    WITH activity AS (
      SELECT tax.*, e."entryNumber", e."id" AS "entryId", tax."accountingDate" AS "reportDate", 1 AS sign
      FROM "PostedTaxDetail" tax
      JOIN "JournalEntry" e ON e."id" = tax."journalEntryId"
      WHERE tax."organizationId" = $1 AND tax."companyId" = $2
        AND tax."bookId" = $3 AND (NOT $4::boolean OR tax."branchId" IS NOT DISTINCT FROM $5::text)
        AND tax."accountingDate" BETWEEN $6::date AND $7::date
      UNION ALL
      SELECT tax.*, reversal."entryNumber", reversal."id" AS "entryId", reversal."date"::date AS "reportDate", -1 AS sign
      FROM "PostedTaxDetail" tax
      JOIN "JournalEntry" e ON e."id" = tax."journalEntryId"
      JOIN "JournalEntry" reversal ON reversal."id" = e."reversedEntryId" AND reversal."status" = 'POSTED'
        AND reversal."organizationId" = tax."organizationId" AND reversal."companyId" = tax."companyId" AND reversal."bookId" = tax."bookId"
      WHERE tax."organizationId" = $1 AND tax."companyId" = $2
        AND tax."bookId" = $3 AND (NOT $4::boolean OR tax."branchId" IS NOT DISTINCT FROM $5::text)
        AND reversal."date" >= $6::date AND reversal."date" < $7::date + INTERVAL '1 day'
    )
  `;
  const pageSize = 50;
  return client.$transaction(async tx => {
    const rows = await tx.$queryRawUnsafe<TaxActivity[]>(`
      ${activity}
      SELECT activity."id", "ruleCode", "legCode", direction, "taxKind", currency, "functionalCurrency", "sourceType", "sourceId", "lineNumber",
        "reportDate"::text AS "accountingDate", "entryNumber", "entryId", sign < 0 AS reversal,
        (sign * "taxableBase")::text AS "taxableBase", (sign * tax)::text AS tax,
        (sign * recoverable)::text AS recoverable, (sign * "functionalBase")::text AS "functionalBase",
        (sign * "functionalTax")::text AS "functionalTax", (sign * "functionalRecovery")::text AS "functionalRecovery",
        "postedAccountId", account.code AS "postedAccountCode", (sign * "postedFunctionalAmount")::text AS "postedFunctionalAmount"
      FROM activity LEFT JOIN "Account" account ON account."id" = activity."postedAccountId"
      ORDER BY "reportDate" DESC, activity.id, sign DESC LIMIT $8 OFFSET $9
    `, ...parameters, pageSize + 1, offset);
    const totals = await tx.$queryRawUnsafe<TaxSummary[]>(`
      ${activity}
      SELECT "ruleCode", "legCode", direction, "taxKind", currency, "functionalCurrency",
        SUM(sign * "taxableBase")::text AS "taxableBase", SUM(sign * tax)::text AS tax,
        SUM(sign * recoverable)::text AS recoverable, SUM(sign * "functionalBase")::text AS "functionalBase",
        SUM(sign * "functionalTax")::text AS "functionalTax", SUM(sign * "functionalRecovery")::text AS "functionalRecovery"
      FROM activity GROUP BY "ruleCode", "legCode", direction, "taxKind", currency, "functionalCurrency"
      ORDER BY "ruleCode", "legCode", direction, currency
    `, ...parameters);
    return { rows: rows.slice(0, pageSize), totals, nextOffset: rows.length > pageSize ? offset + pageSize : null };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
