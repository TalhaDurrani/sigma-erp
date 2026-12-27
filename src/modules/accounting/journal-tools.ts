import { Prisma } from "../../../prisma/generated/tenant";
import { AccountingError } from "@/modules/accounting/service";
import type { JournalScope } from "@/modules/accounting/journal-workflow";

export function parseOpeningCsv(text: string) {
  if (text.length > 200_000) throw new AccountingError("Opening CSV exceeds 200,000 characters", 422);
  const rows: string[][] = []; let row: string[] = [], field = "", quoted = false, closedQuote = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) { if (c === '"' && source[i + 1] === '"') { field += '"'; i++; } else if (c === '"') { quoted = false; closedQuote = true; } else field += c; continue; }
    if (c === '"') { if (field.length || closedQuote) throw new AccountingError("Invalid quote in CSV field", 422); quoted = true; }
    else if (c === ",") { row.push(field); field = ""; closedQuote = false; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && source[i + 1] === "\n") i++; row.push(field); if (row.some(v => v.trim())) rows.push(row); row = []; field = ""; closedQuote = false; }
    else { if (closedQuote && c.trim()) throw new AccountingError("Unexpected content after a quoted CSV field", 422); if (!closedQuote) field += c; }
  }
  if (quoted) throw new AccountingError("Unclosed CSV quote", 422);
  row.push(field); if (row.some(v => v.trim())) rows.push(row);
  if (!rows.length || rows[0].map(v => v.trim().toLowerCase()).join(",") !== "code,debit,credit,label") throw new AccountingError("CSV header must be code,debit,credit,label", 422);
  if (rows.length < 3 || rows.length > 1001) throw new AccountingError("Provide between two and 1,000 opening lines", 422);
  return rows.slice(1).map((r, i) => {
    if (r.length !== 4) throw new AccountingError(`CSV row ${i + 2} must contain four fields`, 422);
    return { code: r[0].trim(), debit: r[1].trim() || "0", credit: r[2].trim() || "0", label: r[3].trim() };
  });
}

export async function openingPayload(tx: Prisma.TransactionClient, scope: JournalScope, input: { csv: string; journalId: string; date: string; description: string; branchId: string }) {
  const rows = parseOpeningCsv(input.csv);
  const accounts = await tx.account.findMany({ where: { organizationId: scope.organizationId, companyId: scope.companyId, isActive: true, code: { in: rows.map(r => r.code) } }, select: { id: true, code: true } });
  const unknown = [...new Set(rows.filter(r => !accounts.some(a => a.code === r.code)).map(r => r.code))];
  if (unknown.length) throw new AccountingError(`Unknown or inactive opening account codes: ${unknown.slice(0, 10).join(", ")}`, 422);
  return { journalId: input.journalId, branchId: input.branchId, date: input.date, description: input.description, lines: rows.map(r => ({ accountId: accounts.find(a => a.code === r.code)!.id, debit: r.debit, credit: r.credit, label: r.label })) };
}

export function distributeAllocation(amount: Prisma.Decimal, targets: { accountId: string; weight: string }[]) {
  const total = targets.reduce((s, t) => s.plus(t.weight), new Prisma.Decimal(0));
  if (!total.equals(100) || targets.some(t => !new Prisma.Decimal(t.weight).isPositive()) || !amount.isPositive() || amount.decimalPlaces() > 6) throw new AccountingError("Positive allocation weights must total exactly 100%; the amount must be positive with at most six decimals", 422);
  const units = amount.mul(1_000_000), shares = targets.map((t, index) => { const exact = units.mul(t.weight).div(100); return { ...t, index, units: exact.floor(), remainder: exact.minus(exact.floor()) }; });
  const missing = units.minus(shares.reduce((s, t) => s.plus(t.units), new Prisma.Decimal(0))).toNumber();
  const ranking = [...shares].sort((a, b) => b.remainder.comparedTo(a.remainder) || a.index - b.index);
  for (let i = 0; i < missing; i++) ranking[i].units = ranking[i].units.plus(1);
  return shares.map(t => ({ accountId: t.accountId, amount: t.units.div(1_000_000).toFixed(6), label: `Allocation ${t.weight}%` }));
}

export async function allocationPayload(tx: Prisma.TransactionClient, scope: JournalScope, input: { journalId: string; branchId: string; date: string; description: string; sourceAccountId: string; targets: { accountId: string; weight: string }[]; basis: "FIXED" | "BALANCE"; amount?: string | number; targetDirection: "DEBIT" | "CREDIT" }) {
  if (new Set(input.targets.map(t => t.accountId)).size !== input.targets.length || input.targets.some(t => t.accountId === input.sourceAccountId)) throw new AccountingError("Choose distinct target accounts different from the source", 422);
  let amount = new Prisma.Decimal(input.amount ?? 0), debitTargets = input.targetDirection === "DEBIT";
  if (input.basis === "BALANCE") {
    const to = new Date(input.date + "T23:59:59.999Z");
    const sum = await tx.journalItem.aggregate({ where: { organizationId: scope.organizationId, accountId: input.sourceAccountId, branchId: input.branchId, journalEntry: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: to } } }, _sum: { debit: true, credit: true } });
    const balance = (sum._sum.debit ?? new Prisma.Decimal(0)).minus(sum._sum.credit ?? 0); debitTargets = balance.isPositive(); amount = balance.abs();
  }
  const distribution = distributeAllocation(amount, input.targets);
  return { journalId: input.journalId, branchId: input.branchId, date: input.date, description: input.description, lines: [
    { accountId: input.sourceAccountId, debit: debitTargets ? "0" : amount.toString(), credit: debitTargets ? amount.toString() : "0", label: "Allocation source" },
    ...distribution.map(t => ({ accountId: t.accountId, debit: debitTargets ? t.amount : "0", credit: debitTargets ? "0" : t.amount, label: t.label })),
  ] };
}
