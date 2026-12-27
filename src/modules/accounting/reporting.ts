import { Prisma } from "../../../prisma/generated/tenant";

type LedgerLine = {
  debit: Prisma.Decimal; credit: Prisma.Decimal;
  journalEntry: { date: Date };
  account: { id: string; code: string; name: string; type: string };
};

/** Lines must include all financially effective postings through the report end date. */
export function buildFinancialReports(lines: LedgerLine[], from: Date, to: Date) {
  const accounts = new Map<string, { id: string; code: string; name: string; type: string; opening: Prisma.Decimal; debit: Prisma.Decimal; credit: Prisma.Decimal }>();
  for (const line of lines) {
    if (line.journalEntry.date > to) continue;
    const row = accounts.get(line.account.id) ?? { ...line.account, opening: new Prisma.Decimal(0), debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
    if (line.journalEntry.date < from) row.opening = row.opening.plus(line.debit).minus(line.credit);
    else { row.debit = row.debit.plus(line.debit); row.credit = row.credit.plus(line.credit); }
    accounts.set(row.id, row);
  }
  const trialBalance = [...accounts.values()].sort((a, b) => a.code.localeCompare(b.code)).map((row) => ({
    id: row.id, code: row.code, name: row.name, type: row.type,
    openingBalance: row.opening.toFixed(6), debit: row.debit.toFixed(6), credit: row.credit.toFixed(6),
    movement: row.debit.minus(row.credit).toFixed(6), balance: row.opening.plus(row.debit).minus(row.credit).toFixed(6),
  }));
  const sum = (type: string, field: "movement" | "balance") => trialBalance.filter((r) => r.type === type).reduce((n, r) => n.plus(r[field]), new Prisma.Decimal(0));
  const income = sum("INCOME", "movement").negated();
  const expenses = sum("EXPENSE", "movement");
  const assets = sum("ASSET", "balance");
  const liabilities = sum("LIABILITY", "balance").negated();
  const unclosedEarnings = sum("INCOME", "balance").plus(sum("EXPENSE", "balance")).negated();
  const equity = sum("EQUITY", "balance").negated().plus(unclosedEarnings);
  return {
    from: from.toISOString(), to: to.toISOString(), trialBalance,
    profitAndLoss: { income: income.toFixed(6), expenses: expenses.toFixed(6), netProfit: income.minus(expenses).toFixed(6) },
    balanceSheet: { assets: assets.toFixed(6), liabilities: liabilities.toFixed(6), equity: equity.toFixed(6), unclosedEarnings: unclosedEarnings.toFixed(6), difference: assets.minus(liabilities).minus(equity).toFixed(6) },
  };
}

