/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS harness loads TypeScript without an extra test runtime. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const ts = require("typescript");
function load(relative) {
  const filename = path.resolve(relative), loaded = { exports: {} };
  const localRequire = createRequire(filename);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("require", "module", "exports", source)((id) => id.startsWith("@/") ? load("src/"+id.slice(2)+".ts") : localRequire(id), loaded, loaded.exports);
  return loaded.exports;
}
const { Prisma } = require("../prisma/generated/tenant");
const { buildFinancialReports } = load("src/modules/accounting/reporting.ts");
const { postJournalEntry, reverseJournalEntry } = load("src/modules/accounting/service.ts");
const D = (n) => new Prisma.Decimal(n);
test("decimal display preserves large monetary values without Float conversion", () => {
  const { formatDecimalString } = load("src/lib/format-decimal.ts");
  assert.equal(formatDecimalString("9007199254740993.123456", "en-US"), "9,007,199,254,740,993.123456");
  assert.equal(formatDecimalString("-0.000001", "en-US"), "-0.000001");
  assert.equal(formatDecimalString("1234.500000", "en-US"), "1,234.5");
});
test("recurring calendar dates retain their original month-end and leap-day anchors", () => {
  const { nextOccurrence, zonedStart } = require("../src/modules/accounting/recurrence.cjs");
  assert.equal(nextOccurrence("2026-01-31", "MONTHLY", "2026-01-31"), "2026-02-28");
  assert.equal(nextOccurrence("2026-02-28", "MONTHLY", "2026-01-31"), "2026-03-31");
  assert.equal(nextOccurrence("2027-02-28", "ANNUAL", "2024-02-29"), "2028-02-29");
  assert.equal(zonedStart("2026-03-08", "America/New_York").toISOString(), "2026-03-08T05:00:00.000Z");
  assert.equal(zonedStart("2026-03-09", "America/New_York").toISOString(), "2026-03-09T04:00:00.000Z");
  assert.equal(zonedStart("2026-01-01", "Asia/Karachi").toISOString(), "2025-12-31T19:00:00.000Z");
  assert.equal(zonedStart("2026-01-01", "Pacific/Kiritimati").toISOString(), "2025-12-31T10:00:00.000Z");
});
test("allocation distributes residual micro-units without negative shares or lost amounts", () => {
  const { distributeAllocation, parseOpeningCsv } = load("src/modules/accounting/journal-tools.ts");
  const result = distributeAllocation(D("0.000002"), ["a", "b", "c", "d"].map(accountId => ({ accountId, weight: "25" })));
  assert.equal(result.reduce((s, r) => s.plus(r.amount), D(0)).toString(), "0.000002");
  assert.ok(result.every(r => !D(r.amount).isNegative()));
  assert.throws(() => distributeAllocation(D(10), [{ accountId: "a", weight: "99" }]), /exactly 100/);
  const csv = parseOpeningCsv('code,debit,credit,label\r\n101000,10,0,"Bank, opening"\r\n300000,0,10,"Equity ""opening"""\r\n');
  assert.equal(csv[0].label, "Bank, opening");
  assert.equal(csv[1].label, 'Equity "opening"');
  assert.throws(() => parseOpeningCsv('code,debit,credit,label\n101000,10,0,"unfinished'), /Unclosed/);
});
test("explicit permission denials override wildcard grants", () => {
  const { hasPermission } = load("src/lib/permissions.ts");
  assert.equal(hasPermission({ "*": true, "accounting.prepare": false }, "accounting.prepare"), false);
  assert.equal(hasPermission({ "accounting.entries.manage": true }, "accounting.prepare"), true);
  assert.equal(hasPermission({ "accounting.prepare": true }, "accounting.view"), true);
  assert.equal(hasPermission({ "accounting.unknown": true }, "accounting.view"), false);
});
test("currency precision and half-up rounding cover zero-, two- and three-decimal currencies", () => {
  const { roundedMoney } = load("src/modules/accounting/precision.ts");
  assert.equal(roundedMoney("0.5", "JPY").toString(), "1");
  assert.equal(roundedMoney("0.005", "GBP").toString(), "0.01");
  assert.equal(roundedMoney("0.0005", "BHD").toString(), "0.001");
  const { moneySchema } = load("src/modules/accounting/schemas.ts");
  assert.equal(moneySchema.safeParse("").success, false);
  assert.equal(moneySchema.safeParse(9007199254740992).success, false);
  assert.equal(moneySchema.safeParse("9007199254740993.123456").success, true);
});
const from = new Date("2026-01-01"), to = new Date("2026-12-31");
const line = (id, type, debit, credit, date) => ({ account: { id, code: id, name: id, type }, debit: D(debit), credit: D(credit), journalEntry: { date: new Date(date) } });
test("balance sheet carries opening capital while P&L contains only selected-period activity", () => {
  const r = buildFinancialReports([
    line("bank", "ASSET", 1000, 0, "2025-01-01"), line("equity", "EQUITY", 0, 1000, "2025-01-01"),
    line("bank", "ASSET", 120, 0, "2026-01-10"), line("income", "INCOME", 0, 120, "2026-01-10"),
  ], from, to);
  assert.equal(r.profitAndLoss.netProfit, "120.000000");
  assert.equal(r.balanceSheet.assets, "1120.000000");
  assert.equal(r.balanceSheet.equity, "1120.000000");
  assert.equal(r.balanceSheet.difference, "0.000000");
  assert.equal(r.trialBalance.find(x => x.id === "bank").openingBalance, "1000.000000");
});
test("dated reversals leave the original effective until the reversal date", () => {
  const lines = [line("bank", "ASSET", 100, 0, "2025-12-31"), line("income", "INCOME", 0, 100, "2025-12-31"),
    line("bank", "ASSET", 0, 100, "2026-02-01"), line("income", "INCOME", 100, 0, "2026-02-01")];
  assert.equal(buildFinancialReports(lines, from, new Date("2026-01-31")).balanceSheet.assets, "100.000000");
  assert.equal(buildFinancialReports(lines, from, to).balanceSheet.assets, "0.000000");
  assert.equal(buildFinancialReports(lines, from, to).balanceSheet.difference, "0.000000");
});
test("year-end transfer does not count earnings twice", () => {
  const r = buildFinancialReports([line("bank", "ASSET", 100, 0, "2025-01-01"),
    line("income", "INCOME", 0, 100, "2025-01-01"), line("income", "INCOME", 100, 0, "2025-12-31"),
    line("equity", "EQUITY", 0, 100, "2025-12-31")], from, to);
  assert.equal(r.balanceSheet.equity, "100.000000");
  assert.equal(r.balanceSheet.unclosedEarnings, "0.000000");
});
test("most specific permission route wins regardless of insertion order", () => {
  const { ROUTE_PERMISSIONS, getRequiredPermissionsForRoute } = load("src/lib/permissions.ts");
  ROUTE_PERMISSIONS["/accounting/reports"] = ["accounting.reports.view"];
  assert.deepEqual(getRequiredPermissionsForRoute("/accounting/reports/ledger"), ["accounting.reports.view"]);
  assert.equal(getRequiredPermissionsForRoute("/accounting-other"), null);
});
const input = { organizationId: "org", companyId: "company", bookId: "book", journalId: "journal", actorUserId: "user", date: from, description: "Posting", lines: [{ accountId: "cash", debit: "10" }, { accountId: "income", credit: "10" }] };
test("closed fiscal periods fail before any financial write", async () => {
  const tx = { $queryRaw: async () => [], accountingBook: { findFirst: async () => ({ id: "book" }) }, accountingSettings: { findUnique: async () => ({ baseCurrency: "USD", organizationId: "org" }) }, fiscalPeriod: { findFirst: async () => ({ id: "closed" }) } };
  await assert.rejects(postJournalEntry({ $transaction: fn => fn(tx) }, input), /fiscal period is closed/);
});
test("reversal scopes the original to the authorized branch", async () => {
  let where;
  const tx = { $queryRaw: async () => [], journalEntry: { findFirst: async (query) => { where = query.where; return null; } } };
  await assert.rejects(reverseJournalEntry({ $transaction: fn => fn(tx) }, { ...input, entryId: "entry", reason: "Correction", branchId: "allowed" }), /not found/);
  assert.equal(where.branchId, "allowed");
  assert.equal(where.organizationId, "org");
});
test("idempotency detects conflicting payloads", async () => {
  const tx = { $queryRaw: async () => [], accountingBook: { findFirst: async () => ({ id: "book" }) }, accountingSettings: { findUnique: async () => ({ baseCurrency: "USD", organizationId: "org" }) }, journalEntry: { findFirst: async () => ({
    journalId: "other", date: from, branchId: null, description: "Posting", sourceType: null, sourceId: null, reference: null, journalItems: [],
  }) } };
  await assert.rejects(postJournalEntry({ $transaction: fn => fn(tx) }, { ...input, idempotencyKey: "key" }), /different posting/);
});

