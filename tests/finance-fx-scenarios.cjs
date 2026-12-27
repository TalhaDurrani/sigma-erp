/* eslint-disable @typescript-eslint/no-require-imports -- Invoked by the local PostgreSQL acceptance harness. */
const assert = require("node:assert/strict");

module.exports = async function financeFxScenarios({ prisma, load, organizationId, companyId, bookId, journalId, prepareId, approveId }) {
  const { recordFxRate, resolveFxQuote, functionalValue, saveFxPolicy } = load("src/modules/accounting/fx.ts");
  const { previewFxRevaluation, submitFxRevaluation, updateFxRun } = load("src/modules/accounting/fx-revaluation.ts");
  const { postJournalEntry, reverseJournalEntry } = load("src/modules/accounting/service.ts");
  const company = { organizationId, companyId };
  const branch = await prisma.branch.create({ data: { ...company, name: "FX acceptance branch" } });
  const scope = { ...company, bookId, branchId: branch.id };
  const date = new Date("2026-07-31");
  const reason = "Reviewed supporting closing quote";
  const later = new Date("2026-08-01");
  const account = (code, name, type) => prisma.account.create({ data: { ...company, code, name, type } });
  const [cash, loan, equity, assetAdjustment, liabilityAdjustment, gain, loss] = await Promise.all([
    account("FXCASH", "FX acceptance foreign cash", "ASSET"),
    account("FXLOAN", "FX acceptance foreign loan", "LIABILITY"),
    account("FXEQ", "FX acceptance opening equity", "EQUITY"),
    account("FXASSET", "FX acceptance asset adjustment", "ASSET"),
    account("FXLIAB", "FX acceptance liability adjustment", "LIABILITY"),
    account("FXGAIN", "FX acceptance gain", "INCOME"),
    account("FXLOSS", "FX acceptance loss", "EXPENSE"),
  ]);
  await saveFxPolicy(prisma, { ...company, bookId }, prepareId, {
    realizedGainAccountId: gain.id, realizedLossAccountId: loss.id, unrealizedGainAccountId: gain.id,
    unrealizedLossAccountId: loss.id, assetAdjustmentAccountId: assetAdjustment.id, liabilityAdjustmentAccountId: liabilityAdjustment.id,
    monetaryAccountIds: [cash.id, loan.id],
  }, reason);
  const spot = { currency: "USD", date: new Date("2026-07-01"), rate: "0.8", kind: "SPOT", source: "Acceptance spot quote", requestKey: "fx-acceptance-spot", reason };
  const base = await recordFxRate(prisma, company, prepareId, spot);
  const quote = await resolveFxQuote(prisma, company, { currency: "USD", date });
  assert.equal(quote.rateId, base.id);
  assert.equal(quote.rate, "0.8");
  assert.equal(functionalValue("100.00625", quote).toFixed(), "80.01");
  assert.equal(functionalValue("-100.00625", quote).toFixed(), "-80.01");
  assert.equal(functionalValue("999999999999999999", { functionalCurrency: "GBP", rate: "0.000000000001" }).toFixed(), "1000000");
  assert.equal((await resolveFxQuote(prisma, company, { currency: "GBP", date })).rate, "1");
  await assert.rejects(resolveFxQuote(prisma, company, { currency: "USD", date: new Date("2026-06-30") }), /No spot rate/);
  assert.equal((await recordFxRate(prisma, company, prepareId, spot)).id, base.id);
  await assert.rejects(recordFxRate(prisma, company, prepareId, { ...spot, rate: "0.81" }), /different values/);

  await postJournalEntry(prisma, {
    ...scope, journalId, date: spot.date, description: "Foreign currency balances for closing valuation", sourceType: "FX_FIXTURE", sourceId: "cash-and-loan",
    actorUserId: prepareId, lines: [
      { accountId: cash.id, currency: "USD", amountCurrency: "100", exchangeRate: "0.8", debit: "80", credit: "0" },
      { accountId: loan.id, currency: "USD", amountCurrency: "-50", exchangeRate: "0.8", debit: "0", credit: "40" },
      { accountId: equity.id, debit: "0", credit: "40" },
    ],
  });
  await assert.rejects(previewFxRevaluation(prisma, scope, date, journalId), /No closing rate/);
  const closing = { ...spot, kind: "CLOSING", date, rate: "0.9", requestKey: "fx-acceptance-close" };
  const close = await recordFxRate(prisma, company, prepareId, closing);
  const preview = await previewFxRevaluation(prisma, scope, date, journalId);
  assert.equal(preview.snapshot.valuation.find(position => position.accountId === cash.id).delta, "10");
  assert.equal(preview.snapshot.valuation.find(position => position.accountId === loan.id).delta, "-5");
  const submit = { date, journalId, requestKey: "fx-acceptance-revalue", fingerprint: preview.fingerprint };
  const draft = await submitFxRevaluation(prisma, scope, prepareId, submit);
  assert.equal((await submitFxRevaluation(prisma, scope, prepareId, submit)).id, draft.id);
  await assert.rejects(submitFxRevaluation(prisma, scope, prepareId, { ...submit, requestKey: "another-run" }), /existing revaluation/);
  await assert.rejects(updateFxRun(prisma, scope, prepareId, { id: draft.id, action: "approve", reason }), /own valuation/);
  await assert.rejects(updateFxRun(prisma, scope, prepareId, { id: draft.id, action: "post" }), /independent approval/);
  await updateFxRun(prisma, scope, approveId, { id: draft.id, action: "approve", reason });
  await assert.rejects(prisma.financeFxRate.update({ where: { id: close.id }, data: { rate: "0.95" } }), /immutable/);
  const revised = await recordFxRate(prisma, company, prepareId, { ...closing, rate: "0.91", requestKey: "fx-acceptance-close-revision" });
  assert.equal(revised.revision, 2);
  await assert.rejects(updateFxRun(prisma, scope, prepareId, { id: draft.id, action: "post" }), /approved valuation changed/);
  await updateFxRun(prisma, scope, prepareId, { id: draft.id, action: "cancel", reason });
  const updated = await previewFxRevaluation(prisma, scope, date, journalId);
  const ready = await submitFxRevaluation(prisma, scope, prepareId, { ...submit, requestKey: "fx-acceptance-revalue-again", fingerprint: updated.fingerprint });
  await updateFxRun(prisma, scope, approveId, { id: ready.id, action: "approve", reason });
  const post = { id: ready.id, action: "post" };
  const [posted, duplicate] = await Promise.all([updateFxRun(prisma, scope, prepareId, post), updateFxRun(prisma, scope, prepareId, post)]);
  assert.equal(posted.postedEntryId, duplicate.postedEntryId);
  const entry = await prisma.journalEntry.findUniqueOrThrow({ where: { id: posted.postedEntryId }, include: { journalItems: true } });
  assert.equal(entry.bookId, bookId);
  assert.equal(entry.journalItems.find(line => line.accountId === assetAdjustment.id).debit.toFixed(), "11");
  assert.equal(entry.journalItems.find(line => line.accountId === liabilityAdjustment.id).credit.toFixed(), "5.5");
  assert.equal(entry.journalItems.find(line => line.accountId === gain.id).credit.toFixed(), "11");
  assert.equal(entry.journalItems.find(line => line.accountId === loss.id).debit.toFixed(), "5.5");
  assert.equal(await prisma.financeJob.count({ where: { ...scope, deduplicationKey: `ledger:${entry.id}` } }), 1);
  const cashChange = { ...scope, journalId, date: new Date("2026-07-30"), sourceType: "FX_FIXTURE", sourceId: "cash-change",
    description: "Cash movement tested against the effective valuation", actorUserId: prepareId, lines: [
      { accountId: cash.id, currency: "USD", amountCurrency: "-10", exchangeRate: "0.8", debit: "0", credit: "8" },
      { accountId: equity.id, debit: "8", credit: "0" },
    ] };
  await assert.rejects(postJournalEntry(prisma, cashChange), /reverse the .*fx revaluation/i);
  await assert.rejects(postJournalEntry(prisma, { ...cashChange, lines: cashChange.lines.map(line => line.currency ? { ...line, currency: "JPY" } : line) }), /reverse the .*fx revaluation/i);
  await assert.rejects(postJournalEntry(prisma, { ...cashChange, date: new Date("2026-07-31T13:00:00Z") }), /reverse the .*fx revaluation/i);
  await assert.rejects(reverseJournalEntry(prisma, { ...scope, entryId: entry.id, date: later, actorUserId: prepareId, reason }), /owning module/);
  const reverse = { id: ready.id, action: "reverse", date: later, reason };
  const reversed = await updateFxRun(prisma, scope, prepareId, reverse);
  assert.equal((await updateFxRun(prisma, scope, prepareId, reverse)).reversalEntryId, reversed.reversalEntryId);
  await assert.rejects(updateFxRun(prisma, scope, prepareId, { ...reverse, reason: "Conflicting different reason" }), /different date or reason/);
  const reversal = await prisma.journalEntry.findUniqueOrThrow({ where: { id: reversed.reversalEntryId }, include: { journalItems: true } });
  assert.equal(reversal.journalItems.find(line => line.accountId === gain.id).debit.toFixed(), "11");
  await assert.rejects(postJournalEntry(prisma, cashChange), /reverse the .*fx revaluation/i);
  await postJournalEntry(prisma, { ...cashChange, date: later });
  await assert.rejects(previewFxRevaluation(prisma, scope, date, journalId), /precedes a recorded revaluation/);
  await assert.rejects(prisma.financeFxRun.delete({ where: { id: ready.id } }), /cannot be deleted/);
  console.log("PASS: dated FX quotes and immutable revisions, precision, reversible book and branch valuation, stale approval rejection, ledger and transactional outbox, retry idempotency.");
};
