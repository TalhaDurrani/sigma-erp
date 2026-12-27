/* eslint-disable @typescript-eslint/no-require-imports -- Settlement browser acceptance uses the injected Playwright fixtures. */
const assert = require("node:assert/strict");

async function testSettlementBrowser({ page, reviewerPage, base, account, journal }) {
  const url = new URL("/accounting/settlement", base).href;
  const button = (host, name) => host.getByRole("button", { name, exact: true });
  const field = (host, name) => host.getByLabel(name, { exact: true });
  const operation = (host, reference) => host.locator("article").filter({ has: host.getByRole("heading", { name: new RegExp("^" + reference + " ·") }) });
  async function load(host) {
    await host.goto(url);
    await host.getByRole("heading", { name: "Settlement queue and history" }).waitFor();
  }
  async function choose(host, name, label) {
    await host.getByRole("combobox", { name: new RegExp("^" + name + ":") }).click();
    await host.getByRole("option", { name: label }).click();
  }
  async function progress(reference, postName) {
    const current = operation(page, reference);
    await current.getByText("DRAFT", { exact: true }).waitFor();
    await button(current, "Submit").click();
    await current.getByText("SUBMITTED", { exact: true }).waitFor();
    assert.equal(await button(current, "Approve").count(), 0);
    await load(reviewerPage);
    const review = operation(reviewerPage, reference);
    await button(review, "Approve").click();
    await review.getByText("APPROVED", { exact: true }).waitFor();
    assert.equal(await button(review, postName).count(), 0);
    await load(page);
    await button(operation(page, reference), postName).click();
    await operation(page, reference).getByText("POSTED", { exact: true }).waitFor();
  }

  await load(page);
  await field(page, "Accounting date").fill("2026-11-09");
  await field(page, "Due date").fill("2026-11-16");
  await field(page, "Gross document amount").fill("30");
  await field(page, "Reference").fill("BROWSER-OPENING");
  await field(page, "Legacy party code").fill("BROWSER-PARTY");
  await field(page, "Legacy party name").fill("Browser Party");
  await choose(page, "Journal", /^MISC ·/);
  await choose(page, "Migration clearing account", /^300000 ·/);
  assert.equal(await page.locator("select").filter({ has: page.locator(`option[value="${journal("MISC")}"]`) }).first().inputValue(), journal("MISC"));
  assert.equal(await page.locator("select").filter({ has: page.locator(`option[value="${account("300000")}"]`) }).first().inputValue(), account("300000"));
  await button(page, "Preview").first().click();
  await page.getByRole("heading", { name: "Posting preview" }).waitFor();
  await button(page, "Save draft").click();
  await progress("BROWSER-OPENING", "Post");

  await field(page, "Balances as of").fill("2026-11-12");
  await page.getByRole("row").filter({ hasText: "BROWSER-OPENING #1" }).getByText("30 GBP", { exact: true }).waitFor();
  await choose(page, "Transaction", "Payment or receipt");
  await field(page, "Accounting date").fill("2026-11-10");
  await field(page, "Gross document amount").fill("12");
  await field(page, "Reference").fill("BROWSER-RECEIPT");
  await choose(page, "Journal", /^BNK ·/);
  await choose(page, "Counterparty", /^BROWSER-PARTY ·/);
  await choose(page, "Cash or bank account", /^101000 ·/);
  await field(page, "Allocate BROWSER-OPENING #1").fill("12");
  await button(page, "Preview").first().click();
  await page.getByRole("heading", { name: "Posting preview" }).waitFor();
  await button(page, "Save draft").click();
  await progress("BROWSER-RECEIPT", "Post payment");
  await field(page, "Balances as of").fill("2026-11-12");
  await page.getByRole("row").filter({ hasText: "BROWSER-OPENING #1" }).getByText("18 GBP", { exact: true }).waitFor();
  console.log("PASS: browser opening settlement, independent approval, receipt posting, and reduced open-item balance.");
}

module.exports = { testSettlementBrowser };
