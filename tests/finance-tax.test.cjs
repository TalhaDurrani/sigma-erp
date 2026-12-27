/* eslint-disable @typescript-eslint/no-require-imports -- Loads the application TypeScript with the existing compiler. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const ts = require("typescript");
function load(relative) {
  const filename = path.resolve(relative);
  const loaded = { exports: {} };
  const requireLocal = createRequire(filename);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", compiled)((id) => id.startsWith("@/") ? load("src/" + id.slice(2) + ".ts") : requireLocal(id), loaded, loaded.exports);
  return loaded.exports;
}
const { calculateTax, taxJournalAmounts, taxRuleSchema, taxAmount } = load("src/modules/accounting/tax-calculation.ts");
const account = "349ee538-a255-4918-aa4a-8df0e92117d0";
const leg = (code, options = {}) => ({ code, kind: "VAT", inclusive: false, compound: false, ratePercent: "10", recoverablePercent: "0", accountId: account, ...options });

test("cash sales extract inclusive tax, charge compounded tax and account for withholding", () => {
  const value = calculateTax({
    amount: "110.00", currency: "GBP", direction: "SALE", legs: [
      leg("VAT", { inclusive: true }), leg("LEVY", { kind: "SALES_TAX", ratePercent: "5", compound: true }),
      leg("WHT", { kind: "WITHHOLDING", ratePercent: "3" }),
    ],
  });
  assert.deepEqual([value.net, value.gross, value.tax, value.withheld, value.due], ["100", "115.5", "15.5", "3", "112.5"]);
  assert.deepEqual(value.legs.map(component => component.taxableBase), ["100", "110", "100"]);
  const journal = taxJournalAmounts(value);
  assert.equal(journal.basis, "100");
  assert.equal(journal.counterparty, "112.5");
  assert.deepEqual(journal.lines.map(({ label, debit, credit }) => [label, debit, credit]), [["VAT", "0", "10"], ["LEVY", "0", "5.5"], ["WHT", "3", "0"]]);
});

test("purchase costing capitalizes nonrecoverable tax and records input and withheld tax separately", () => {
  const value = calculateTax({
    amount: "100", currency: "USD", direction: "PURCHASE", legs: [
      leg("VAT", { recoverablePercent: "40" }),
      leg("WHT", { kind: "WITHHOLDING", ratePercent: "5", compound: true }),
    ],
  });
  assert.deepEqual([value.net, value.gross, value.recovery, value.nonrecoverable, value.withheld, value.due], ["100", "110", "4", "6", "5.5", "104.5"]);
  const journal = taxJournalAmounts(value);
  assert.equal(journal.basis, "106");
  assert.deepEqual(journal.lines.map(({ label, debit, credit }) => [label, debit, credit]), [["VAT", "4", "0"], ["WHT", "0", "5.5"]]);
});

test("JPY and BHD use their currency precision and half-up rounding", () => {
  const purchase = (currency, amount) => calculateTax({ currency, amount, direction: "PURCHASE", legs: [leg("GST")] });
  assert.equal(purchase("JPY", "5").tax, "1");
  assert.equal(purchase("BHD", "0.005").tax, "0.001");
  assert.throws(() => purchase("JPY", "5.05"), /precision of JPY/);
  assert.equal(purchase("USD", "99999999999999999.99").gross, "109999999999999999.99");
});

test("inclusive tax apportionment preserves a small gross through multiple rounded legs", () => {
  const value = calculateTax({
    amount: "2", currency: "JPY", direction: "SALE",
    legs: ["A", "B", "C"].map(code => leg(code, { inclusive: true, ratePercent: "100" })),
  });
  assert.deepEqual(value.legs.map(component => component.tax), ["1", "1", "0"]);
  assert.equal(value.net, "0");
  assert.equal(value.gross, "2");
  assert.equal(value.due, "2");
});

test("rule validation rejects malformed percentages, recoverability on sales, duplicate legs and inclusive withholding", () => {
  const base = { code: "TEST", name: "Validation case", direction: "SALE", timing: "DOCUMENT", effectiveFrom: "2026-01-01", effectiveThrough: null };
  assert.equal(taxAmount.safeParse("banana").success, false);
  for (const legs of [
    [leg("VAT", { ratePercent: "infinite" })], [leg("VAT", { recoverablePercent: "10" })],
    [leg("VAT"), leg("VAT")], [leg("WHT", { kind: "WITHHOLDING", inclusive: true })],
  ]) assert.equal(taxRuleSchema.safeParse({ ...base, legs }).success, false);
  assert.equal(taxRuleSchema.safeParse({ ...base, timing: "PAYMENT", legs: [leg("VAT")] }).success, false);
  assert.equal(taxRuleSchema.safeParse({ ...base, timing: "PAYMENT", legs: [leg("WHT", { kind: "WITHHOLDING" })] }).success, true);
});
