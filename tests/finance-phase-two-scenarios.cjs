/* eslint-disable @typescript-eslint/no-require-imports -- Finance HTTP and browser acceptance helpers. */
const assert = require("node:assert/strict");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

async function verifyPhaseTwo({ api, db, user, reviewer, company, primary, branchId, base, subdomain, withActor }) {
  const prefix = "/api/tenant/accounting";
  const get = (resource) => api(prefix + resource);
  const post = (resource, payload, status) => api(prefix + resource, payload, status);
  const patch = (resource, payload, status) => api(prefix + resource, payload, status, "PATCH");
  const accounts = (await get("/accounts?limit=100")).data;
  const account = code => accounts.find(row => row.code === code).id;
  const { journals } = await get("/overview");
  const journal = code => journals.find(row => row.code === code).id;
  const gst = {
    code: "PHASE2GST", name: "Acceptance GST", direction: "SALE", timing: "DOCUMENT",
    effectiveFrom: "2026-10-01", effectiveThrough: null,
    legs: [{ code: "GST", kind: "GST", ratePercent: "10", recoverablePercent: "0", inclusive: true, compound: false, accountId: account("220000") }],
  };
  await post("/taxes", gst, 201);
  await post("/taxes", gst, 409);
  const taxInput = { code: gst.code, date: "2026-10-02", currency: "GBP", amount: "110", direction: "SALE" };
  const tax = await post("/taxes/preview", { ...taxInput, timing: "DOCUMENT" });
  assert.equal(tax.net, "100");
  assert.equal(tax.tax, "10");
  await post("/taxes/preview", { ...taxInput, timing: "DOCUMENT", date: "2026-09-30" }, 409);
  const taxRequest = { action: "prepare", requestKey: randomUUID(), document: {
    ...taxInput, journalId: journal("SAL"), economicAccountId: account("400000"), settlementAccountId: account("101000"),
    reference: "PH2-GST", description: "GST cash sale",
  } };
  const prepared = await post("/taxes/documents", taxRequest, 201);
  assert.equal((await post("/taxes/documents", taxRequest, 201)).id, prepared.id);
  await post("/taxes/documents", { ...taxRequest, document: { ...taxRequest.document, amount: "143" } }, 409);
  const actTax = (action, status, fields = {}) => patch("/taxes/documents", { id: prepared.id, action, ...fields }, status);
  await actTax("submit");
  await actTax("approve", 403);
  await withActor(reviewer.email, async () => {
    await actTax("approve");
    await actTax("post", 403);
  });
  const postedTax = await actTax("post");
  assert.ok(postedTax.postedEntryId);
  assert.equal((await actTax("post")).postedEntryId, postedTax.postedEntryId);
  const originalPeriod = "/taxes/register?from=2026-10-02&through=2026-10-02";
  const taxRegister = await get(originalPeriod);
  assert.equal(Number(taxRegister.totals.find(row => row.ruleCode === gst.code).tax), 10);
  const glTax = taxRegister.rows.find(row => row.ruleCode === gst.code);
  assert.equal(glTax.postedAccountCode, "220000");
  assert.equal(Number(glTax.postedFunctionalAmount), -10);
  const bookSnapshots = await db.query('SELECT COUNT(DISTINCT "bookId") FROM "PostedTaxDetail" WHERE "sourceId"=$1', [prepared.id]);
  assert.equal(bookSnapshots.rows[0].count, "2");
  await assert.rejects(db.query('UPDATE "PostedTaxDetail" SET tax=99 WHERE "sourceId"=$1', [prepared.id]), /immutable/i);
  const reverseTax = { date: "2026-10-03", reason: "Correct posted tax register entry" };
  await actTax("reverse", 200, reverseTax);
  await actTax("reverse", 200, reverseTax);
  assert.equal(Number((await get(originalPeriod)).totals.find(row => row.ruleCode === gst.code).tax), 10);
  const reversed = await get("/taxes/register?from=2026-10-02&through=2026-10-03");
  assert.equal(Number(reversed.totals.find(row => row.ruleCode === gst.code).tax), 0);
  assert.ok(reversed.rows.some(row => row.ruleCode === gst.code && row.reversal));
  console.log("PASS: effective-dated inclusive GST, duplicate and conflicting requests, maker/checker permissions, all-book snapshots and dated tax reversal.");

  const rateRequest = { action: "rate", date: "2026-10-01", currency: "USD", rate: "0.8", kind: "SPOT",
    source: "Acceptance rate", requestKey: randomUUID(), reason: "Opening USD/GBP test rate" };
  const storedRate = await post("/fx", rateRequest);
  assert.equal((await post("/fx", rateRequest)).id, storedRate.id);
  await post("/fx", { ...rateRequest, rate: "0.9" }, 409);
  await post("/fx", { ...rateRequest, date: "2026-10-11", rate: "0.9", requestKey: randomUUID() });
  const convert = await post("/fx", { action: "convert", amount: "100.25", currency: "USD", date: "2026-10-10", kind: "SPOT" });
  assert.equal(convert.functionalAmount, "80.2");
  assert.equal(convert.quote.effectiveDate, "2026-10-01");
  const originalBooks = (await get("/companies")).companies.find(row => row.id === user.companyId).books;
  for (const book of originalBooks) {
    await post("/context", { companyId: user.companyId, bookId: book.id, branchId: user.branchId });
    await post("/fx", { action: "policy", realizedGainAccountId: account("490000"), realizedLossAccountId: account("590000"),
      unrealizedGainAccountId: null, unrealizedLossAccountId: null, assetAdjustmentAccountId: null,
      liabilityAdjustmentAccountId: null, monetaryAccountIds: [], reason: "Configure realized FX in each test book" });
  }
  await post("/context", { companyId: user.companyId, bookId: user.bookId, branchId: user.branchId });

  const terms = await post("/settlement/terms", {
    code: "PH2TERMS", name: "Two installments", schedule: [{ days: 0, weight: 2500 }, { days: 30, weight: 7500 }],
  }, 201);
  assert.ok(terms.id);
  async function prepareOperation(payload) {
    const request = { ...payload, requestKey: randomUUID() };
    const operation = await post("/settlement", request, 201);
    assert.equal((await post("/settlement", request, 201)).id, operation.id);
    const act = (action, status, extra = {}) => patch("/settlement", { action, id: operation.id, ...extra }, status);
    await act("preview");
    await act("submit");
    await act("approve", 403);
    await withActor(reviewer.email, () => act("approve"));
    return { operation, act };
  }
  const opening = await prepareOperation({
    kind: "OPENING", side: "RECEIVABLE", amount: "100", currency: "USD", date: "2026-10-04",
    journalId: journal("MISC"), reference: "PH2-USD-AR", partyRef: "PH2-CUSTOMER", partyName: "Acceptance customer",
    equityAccountId: account("300000"), termId: terms.id, isCredit: false,
  });
  assert.equal((await opening.act("post")).status, "POSTED");
  const settlement = () => get("/settlement?asOf=2026-10-20");
  let view = await settlement();
  const items = view.openItems.filter(row => row.reference === "PH2-USD-AR").sort((a, b) => a.number - b.number);
  assert.deepEqual(items.map(row => [row.remaining, row.carrying, row.dueDate]), [["25", "20", "2026-10-04"], ["75", "60", "2026-11-03"]]);
  await post("/taxes", {
    ...gst, code: "PHASE2WHT", timing: "PAYMENT", legs: [{
      code: "WHT", kind: "WITHHOLDING", ratePercent: "5", recoverablePercent: "0",
      inclusive: false, compound: false, accountId: account("115000"),
    }],
  }, 201);
  const payment = await prepareOperation({
    kind: "PAYMENT", side: "RECEIVABLE", amount: "40", currency: "USD", date: "2026-10-12",
    journalId: journal("BNK"), reference: "PH2-USD-RECEIPT", counterpartyItemId: items[0].itemId, cashAccountId: account("101000"),
    allocations: [{ installmentId: items[0].installmentId, amount: "25" }, { installmentId: items[1].installmentId, amount: "15" }],
    withholdingCode: "PHASE2WHT",
  });
  await db.query('UPDATE "CompanyMembership" SET permissions=$3 WHERE "companyId"=$1 AND "userId"=$2',
    [user.companyId, user.id, JSON.stringify({ "accounting.settlement.pay": false })]);
  try { await payment.act("post", 403); } finally {
    await db.query('UPDATE "CompanyMembership" SET permissions=\'{}\' WHERE "companyId"=$1 AND "userId"=$2', [user.companyId, user.id]);
  }
  assert.equal((await payment.act("post")).status, "POSTED");
  assert.equal((await payment.act("post")).status, "POSTED");
  view = await settlement();
  assert.equal(view.openItems.find(row => row.installmentId === items[1].installmentId).remaining, "60");
  assert.equal(view.openItems.find(row => row.installmentId === items[1].installmentId).carrying, "48");
  assert.ok(view.reconciliation.every(row => row.difference === "0"));
  const realized = await db.query('SELECT i.credit::text FROM "SettlementLedgerLink" l JOIN "JournalItem" i ON i."journalEntryId"=l."entryId" WHERE l."operationId"=$1 AND i."accountId"=$2', [payment.operation.id, account("490000")]);
  assert.deepEqual(realized.rows.map(row => Number(row.credit)), [4, 4]);
  const withheld = (await get("/taxes/register?from=2026-10-12&through=2026-10-12")).totals.find(row => row.ruleCode === "PHASE2WHT");
  assert.equal(Number(withheld.tax), 2);
  assert.equal(Number(withheld.functionalTax), 1.8);

  await post("/context", { companyId: company.id, bookId: primary.id, branchId });
  await payment.act("preview", 404);
  await post("/taxes/preview", { ...taxInput, timing: "DOCUMENT" }, 409);
  await post("/context", { companyId: user.companyId, bookId: user.bookId, branchId: user.branchId });
  await payment.act("reverse", 200, { date: "2026-10-16", reason: "Reverse imported receipt" });
  view = await settlement();
  assert.deepEqual(view.openItems.filter(row => row.reference === "PH2-USD-AR").map(row => row.remaining).sort(), ["25", "75"]);
  assert.ok(view.reconciliation.every(row => row.difference === "0"));
  assert.equal((await get("/settlement?asOf=2026-10-15")).openItems.find(row => row.installmentId === items[1].installmentId).remaining, "60");
  console.log("PASS: dated USD rates, split terms, two-installment receipt, withheld tax, 4 GBP realized gain in both books, authorization, dated reversal and exact GL reconciliation.");

  if (process.env.FINANCE_BROWSER_TOOLS) {
    const assetAdjustment = await post("/accounts", { code: "FXASSET2", name: "FX browser asset adjustment", type: "ASSET" }, 201);
    const liabilityAdjustment = await post("/accounts", { code: "FXLIAB2", name: "FX browser liability adjustment", type: "LIABILITY" }, 201);
    const fxAccounts = { gainId: account("490000"), lossId: account("590000"), assetAdjustmentId: assetAdjustment.id, liabilityAdjustmentId: liabilityAdjustment.id };
    await verifyBrowser({ base, subdomain, user, reviewer, gst, account, journal, fxAccounts });
  }
}

async function verifyBrowser({ base, subdomain, user, reviewer, gst, account, journal, fxAccounts }) {
  const { chromium } = require(require.resolve("playwright-core", { paths: [path.resolve(process.env.FINANCE_BROWSER_TOOLS)] }));
  const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined, headless: true, executablePath: process.env.FINANCE_BROWSER_EXECUTABLE });
  const tenant = new URL(base);
  tenant.hostname = subdomain + ".localhost";
  const runtimeErrors = [];
  async function signIn(email) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const host = await context.newPage();
    host.on("pageerror", error => runtimeErrors.push(error.message));
    await host.goto(new URL("/tenant/login", tenant).href);
    await host.getByPlaceholder("e.g., khanbaba").fill(subdomain);
    await host.getByPlaceholder("you@company.com").fill(email);
    await host.locator("input[type=password]").fill("Acceptance-only-2026!");
    await host.getByRole("button", { name: "Sign in", exact: true }).click();
    await host.getByRole("navigation", { name: "Application navigation", exact: true }).waitFor();
    return host;
  }
  try {
    const page = await signIn(user.email);
    const reviewerPage = await signIn(reviewer.email);
    async function goto(host, route) { await host.goto(new URL(route, tenant).href); }
    await goto(page, "/accounting/taxes");
    await page.getByRole("button", { name: "Calculator", exact: true }).click();
    await page.getByLabel("Calculation direction").selectOption("SALE");
    await page.getByLabel("Calculation rule").selectOption(gst.code);
    await page.getByLabel("Calculation date").fill("2026-10-16");
    await page.getByLabel("Calculation amount").fill("110");
    await page.getByRole("button", { name: "Calculate tax" }).click();
    await page.getByText("Tax charged", { exact: true }).waitFor();

    await page.getByRole("button", { name: "Cash journals", exact: true }).click();
    await page.getByLabel("Journal direction").selectOption("SALE");
    await page.getByLabel("Journal tax rule").selectOption(gst.code);
    await page.getByLabel("Accounting date", { exact: true }).fill("2026-10-16");
    await page.getByLabel("Document amount", { exact: true }).fill("110");
    await page.locator("label").filter({ hasText: /^Posting journal/ }).locator("select").selectOption(journal("SAL"));
    await page.locator("label").filter({ hasText: /^Revenue account/ }).locator("select").selectOption(account("400000"));
    await page.locator("label").filter({ hasText: /^Cash or clearing account/ }).locator("select").selectOption(account("101000"));
    const browserReference = "BROWSER-GST-" + Date.now();
    await page.getByLabel("Document reference", { exact: true }).fill(browserReference);
    await page.getByLabel("Description", { exact: true }).fill("Browser acceptance GST");
    await page.getByRole("button", { name: "Preview tax journal" }).click();
    await page.getByRole("button", { name: "Prepare journal", exact: true }).click();
    const taxJournal = host => host.locator("article").filter({ hasText: browserReference });
    await taxJournal(page).getByRole("button", { name: "Submit", exact: true }).click();
    await taxJournal(page).getByText(/SUBMITTED/).waitFor();
    assert.equal(await taxJournal(page).getByRole("button", { name: "Approve", exact: true }).count(), 0);
    await goto(reviewerPage, "/accounting/taxes");
    await reviewerPage.getByRole("button", { name: "Cash journals", exact: true }).click();
    await taxJournal(reviewerPage).getByRole("button", { name: "Approve", exact: true }).click();
    await taxJournal(reviewerPage).getByText(/APPROVED/).waitFor();
    await goto(page, "/accounting/taxes");
    await page.getByRole("button", { name: "Cash journals", exact: true }).click();
    await taxJournal(page).getByRole("button", { name: "Post to all books" }).click();
    await taxJournal(page).getByText(/POSTED/).waitFor();
    console.log("PASS: Edge tax calculator and preview, maker submit, independent reviewer approve and all-book posting through the browser.");
    await require("./finance-fx-browser.cjs")({ page, reviewerPage, base: tenant.origin, accounts: fxAccounts, expectDelta: /10 GBP/ });
    await require("./finance-settlement-browser.cjs").testSettlementBrowser({ page, reviewerPage, base: tenant.origin, account, journal });
    assert.deepEqual(runtimeErrors, [], "Browser reported runtime errors");
  } finally {
    await browser.close();
  }
}

module.exports = { verifyPhaseTwo, verifyBrowser };
