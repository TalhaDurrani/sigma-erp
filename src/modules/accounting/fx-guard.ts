import type { Prisma } from "../../../prisma/generated/tenant";

type LedgerScope = {
  organizationId: string;
  companyId: string;
  bookId: string;
  branchId?: string | null;
  functionalCurrency: string;
};

type FxRunSnapshot = {
  policy: { monetaryAccountIds: string[] };
  valuation: { source: string; accountId: string; currency: string; itemId?: string }[];
};

export async function hasFxLedgerValuationConflict(
  tx: Prisma.TransactionClient,
  scope: LedgerScope,
  date: Date,
  lines: { accountId: string; branchId?: string | null; currency?: string }[],
) {
  const positions = lines.flatMap(line => {
    const branchId = line.branchId ?? scope.branchId;
    return branchId && line.currency && line.currency !== scope.functionalCurrency
      ? [{ branchId, accountId: line.accountId, currency: line.currency }]
      : [];
  });
  if (!positions.length) return false;
  const accountingDate = new Date(date.toISOString().slice(0, 10));
  const { organizationId, companyId, bookId } = scope;
  const runs = await tx.financeFxRun.findMany({
    where: {
      organizationId, companyId, bookId, branchId: { in: [...new Set(positions.map(position => position.branchId))] },
      status: { in: ["POSTED", "REVERSED"] }, OR: [{ reversalDate: null }, { reversalDate: { gt: accountingDate } }],
    },
    select: { branchId: true, accountingDate: true, reversalDate: true, snapshot: true },
  });
  return runs.some(run => {
    if (run.reversalDate?.getTime() === run.accountingDate.getTime()) return false;
    const { policy, valuation } = run.snapshot as FxRunSnapshot;
    return positions.some(position => position.branchId === run.branchId
      && (accountingDate <= run.accountingDate
        ? policy.monetaryAccountIds.includes(position.accountId)
        : valuation.some(value => value.source === "LEDGER" && value.accountId === position.accountId && value.currency === position.currency)));
  });
}
