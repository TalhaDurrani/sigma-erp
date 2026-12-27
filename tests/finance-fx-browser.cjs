/* eslint-disable @typescript-eslint/no-require-imports -- Playwright acceptance helper invoked by the local fixture. */
const assert = require("node:assert/strict");

module.exports = async function testFxBrowser({ page, reviewerPage, base, subdomain, accounts, expectDelta }) {
  const path = `${base}/accounting/fx${subdomain ? `?subdomain=${encodeURIComponent(subdomain)}` : ""}`;
  const maker = page;
  const closeDate = "2026-10-31";
  const nextDate = "2026-11-01";
  const auditReason = "Verified foreign quote and closing balances";
  const section = (browser, name) => browser.getByRole("region", { name, exact: true });
  async function select(group, name, label, value) {
    const field = group.locator(`select[name="${name}"]`);
    await field.waitFor({ state: "attached" });
    const option = await field.locator("option").evaluateAll((options, expected) => options.find(option => option.value === expected)?.textContent.trim(), value);
    assert.ok(option, `${label} option is unavailable`);
    await group.getByRole("combobox", { name: new RegExp("^" + label + ":") }).click();
    const choices = maker.getByRole("listbox", { name: label, exact: true });
    await choices.getByRole("option", { name: option, exact: true }).click();
    assert.equal(await field.inputValue(), value);
  }
  await maker.goto(path);

  const converter = section(maker, "Convert to functional currency");
  await select(converter, "currency", "Document currency", "USD");
  await converter.getByLabel("Document amount").fill("100");
  await converter.getByLabel("Accounting date").fill(closeDate);
  await select(converter, "kind", "Rate type", "CLOSING");
  const rates = section(maker, "Exchange rates");
  await select(rates, "currency", "Foreign currency", "USD");
  await select(rates, "kind", "Rate type", "CLOSING");
  await rates.getByLabel("Effective date").fill(closeDate);
  await rates.getByLabel("Functional amount per unit").fill("0.9");
  await rates.getByLabel("Rate source").fill("Browser acceptance close quote");
  await rates.getByLabel("Reason").fill(auditReason);
  await rates.getByRole("button", { name: "Record rate" }).click();
  await maker.getByText(/USD closing rate recorded/).waitFor();
  await converter.getByRole("button", { name: "Convert" }).click();
  await converter.getByText("90 GBP", { exact: true }).waitFor();

  const policy = section(maker, "Book FX policy");
  const { gainId, lossId, assetAdjustmentId, liabilityAdjustmentId, monetaryId } = accounts;
  await select(policy, "realizedGainAccountId", "Realized gain", gainId);
  await select(policy, "realizedLossAccountId", "Realized loss", lossId);
  await select(policy, "unrealizedGainAccountId", "Unrealized gain", gainId);
  await select(policy, "unrealizedLossAccountId", "Unrealized loss", lossId);
  await select(policy, "assetAdjustmentAccountId", "Asset valuation adjustment", assetAdjustmentId);
  await select(policy, "liabilityAdjustmentAccountId", "Liability valuation adjustment", liabilityAdjustmentId);
  if (monetaryId) await policy.locator(`input[value="${monetaryId}"]`).check();
  await policy.getByLabel("Reason").fill("Configure the book valuation and realized accounts");
  await policy.getByRole("button", { name: "Save FX policy" }).click();
  await maker.getByText("Book FX policy saved.").waitFor();

  const closing = section(maker, "Closing revaluation");
  await closing.getByLabel("Closing date").fill(closeDate);
  await closing.getByRole("button", { name: "Preview valuation" }).click();
  const previewTable = closing.getByRole("table", { name: "Monetary positions" });
  await previewTable.waitFor();
  if (expectDelta) {
    let total = 0;
    for (const adjustment of await previewTable.locator("tbody tr td:last-child").allTextContents()) total += Number(adjustment.split(" ")[0].replace(",", ""));
    assert.match(`${total} GBP`, expectDelta);
  }
  await closing.getByRole("button", { name: "Submit valuation" }).click();
  await maker.getByText("Revaluation submitted for independent approval.").waitFor();
  await closing.getByRole("heading", { name: `${closeDate} · SUBMITTED` }).waitFor();
  assert.equal(await closing.getByRole("button", { name: "Approve", exact: true }).count(), 0);

  await reviewerPage.goto(path);
  const review = section(reviewerPage, "Closing revaluation").getByRole("article").filter({ has: reviewerPage.getByRole("heading", { name: `${closeDate} · SUBMITTED` }) });
  await review.getByText("View valuation snapshot").click();
  await review.getByRole("table", { name: "Monetary positions" }).waitFor();
  await review.getByRole("button", { name: "Approve", exact: true }).click();
  await review.getByLabel("Reason").fill(auditReason);
  await review.getByRole("button", { name: "Confirm approve" }).click();
  await reviewerPage.getByText("Revaluation approved.").waitFor();
  assert.equal(await reviewerPage.getByRole("button", { name: "Post valuation" }).count(), 0);

  await maker.reload();
  await closing.getByRole("button", { name: "Post valuation" }).click();
  await closing.getByRole("heading", { name: `${closeDate} · POSTED` }).waitFor();
  await closing.getByRole("button", { name: "Reverse valuation" }).click();
  await closing.getByLabel("Reversal date").fill(nextDate);
  await closing.getByLabel("Reason").fill("Release the closing valuation on the next day");
  await closing.getByRole("button", { name: "Confirm reverse" }).click();
  await closing.getByRole("heading", { name: `${closeDate} · REVERSED` }).waitFor();
  console.log("PASS: FX browser conversion, immutable rate recording, book setup, valuation preview, independent approval, posting and dated reversal.");
};
