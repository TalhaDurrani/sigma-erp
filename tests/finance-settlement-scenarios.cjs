/* eslint-disable @typescript-eslint/no-require-imports -- Invoked by the local PostgreSQL acceptance harness. */
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

module.exports = async function settlementScenarios({ prisma, load, organizationId, companyId, bookId, secondaryId, journalId, prepareId, approveId }) {
  const { prepareSettlement, previewSettlement, settlementCommand, settlementWorkspace, createSettlementTerm } = load("src/modules/accounting/settlement-service.ts");
  const { splitSettlement, settlementCarrying } = load("src/modules/accounting/settlement-input.ts");
  const { recordFxRate, saveFxPolicy } = load("src/modules/accounting/fx.ts");
  const { previewFxRevaluation, submitFxRevaluation, updateFxRun } = load("src/modules/accounting/fx-revaluation.ts");
  const { postJournalEntry } = load("src/modules/accounting/service.ts");
  const company = { organizationId, companyId };
  const branch = await prisma.branch.create({ data: { ...company, name: "Settlement acceptance branch" } });
  const scope = { ...company, bookId, branchId: branch.id, actorUserId: prepareId };
  const reviewer = { ...scope, actorUserId: approveId };
  const account = code => prisma.account.findFirstOrThrow({ where: { ...company, code } });
  const [bank, clearing, payable, receivable, gain, loss] = await Promise.all(["101000", "300000", "200000", "110000", "490000", "590000"].map(account));
  const bankJournal = await prisma.accountingJournal.findFirstOrThrow({ where: { ...company, code: "BNK" } });
  const makeAccount = (code, name, type) => prisma.account.create({ data: { ...company, code, name, type } });
  const altPayable = await makeAccount("ALT-AP", "Parallel book payables", "LIABILITY");
  await prisma.bookAccountMapping.create({ data: { ...company, bookId: secondaryId, eventType: "SETTLEMENT_OPENING_PAYABLE", sourceAccountId: payable.id, targetAccountId: altPayable.id, validFrom: new Date("2026-09-01"), createdById: prepareId } });

  assert.deepEqual(splitSettlement("101", "2024-02-28", "JPY", [{ days: 1, weight: 3333 }, { days: 2, weight: 3333 }, { days: 3, weight: 3334 }]).map(row => [row.amount, row.dueDate]), [["34", "2024-02-29"], ["33", "2024-03-01"], ["34", "2024-03-02"]]);
  assert.equal(settlementCarrying("0.01", "0.02", "0.01", "GBP").toFixed(), "0.02");
  const terms = { code: "SPLIT", name: "Split due", schedule: [{ days: 0, weight: 4000 }, { days: 15, weight: 6000 }] };
  const term = await createSettlementTerm(prisma, scope, terms);
  assert.equal((await createSettlementTerm(prisma, scope, terms)).id, term.id);
  await assert.rejects(createSettlementTerm(prisma, scope, { ...terms, name: "Changed" }), /already exists/);

  const guard = () => {};
  async function prepare(input) {
    const key = randomUUID();
    const payload = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
    const draft = await prepareSettlement(prisma, scope, payload, key);
    assert.equal((await prepareSettlement(prisma, scope, payload, key)).id, draft.id);
    await assert.rejects(prepareSettlement(prisma, scope, { ...payload, reference: "Different" }, key), /different operation/);
    const act = (action, other = scope, fields = {}) => settlementCommand(prisma, other, { id: draft.id, action, ...fields }, guard);
    await act("submit");
    await assert.rejects(act("approve"), /different authorized user/);
    await act("approve", reviewer);
    return { draft, act };
  }
  const date = "2026-09-10";
  const opening = (reference, amount, extra = {}) => ({ kind: "OPENING", side: "PAYABLE", partyRef: "V-ACCEPT", partyName: "Vendor Acceptance", currency: "GBP", journalId, date, reference, equityAccountId: clearing.id, dueDate: "2026-09-30", isCredit: false, amount, ...extra });
  const first = await prepare(opening("V-INV-1", "100", { termId: term.id, dueDate: undefined }));
  const second = await prepare(opening("V-INV-2", "20"));
  await first.act("post");
  await second.act("post");

  async function view(at = "2026-09-30", book = bookId) { return settlementWorkspace(prisma, { ...scope, bookId: book }, new Date(at)); }
  function reconcile(workspace, id, value) {
    const row = workspace.reconciliation.find(account => account.id === id);
    assert.ok(row);
    assert.equal(row.ledger, value);
    assert.equal(row.subledger, value);
    assert.equal(row.difference, "0");
  }
  let current = await view();
  reconcile(current, payable.id, "-120");
  reconcile(await view(undefined, secondaryId), altPayable.id, "-120");
  const invoice1 = current.openItems.filter(row => row.reference === "V-INV-1");
  const invoice2 = current.openItems.find(row => row.reference === "V-INV-2");
  const payment = { kind: "PAYMENT", side: "PAYABLE", amount: "60", currency: "GBP", reference: "V-PAY", date: "2026-09-11", journalId: bankJournal.id, cashAccountId: bank.id, counterpartyItemId: invoice1[0].itemId, allocations: [
    { installmentId: invoice1[0].installmentId, amount: "40" }, { installmentId: invoice2.installmentId, amount: "15" },
  ] };
  const draftPayment = await prepare(payment);
  const [posted, retry] = await Promise.all([draftPayment.act("post"), draftPayment.act("post")]);
  assert.equal(posted.id, retry.id);
  assert.equal(await prisma.settlementLedgerLink.count({ where: { operationId: posted.id } }), 2);
  await assert.rejects(prisma.settlementOperation.update({ where: { id: posted.id }, data: { reference: "Changed" } }), /immutable/);
  await assert.rejects(prisma.settlementAllocation.updateMany({ where: { operationId: posted.id }, data: { amount: "1" } }), /immutable/);
  current = await view();
  const credit = current.openItems.find(row => row.reference === "V-PAY");
  assert.equal(credit.remaining, "5");
  assert.equal(credit.isCredit, true);
  reconcile(current, payable.id, "-60");
  const alternateWorkspace = await view(undefined, secondaryId);
  reconcile(alternateWorkspace, altPayable.id, "-65");
  reconcile(alternateWorkspace, payable.id, "5");

  const payAdvance = await prepare({ ...payment, date: "2026-09-12", amount: "3", reference: "V-ADVANCE", allocations: [] });
  await payAdvance.act("post");
  current = await view();
  const advance = current.openItems.find(row => row.reference === "V-ADVANCE");
  assert.equal(advance.remaining, "3");
  const apply = await prepare({ kind: "OFFSET", side: "PAYABLE", amount: "4", currency: "GBP", date: "2026-09-14", journalId, reference: "V-APPLY", counterpartyItemId: invoice1[0].itemId, allocations: [
    { installmentId: credit.installmentId, amount: "4" }, { installmentId: invoice2.installmentId, amount: "4" },
  ] });
  await apply.act("post");
  const refund = await prepare({ ...payment, kind: "REFUND", reference: "V-REFUND", amount: "3", date: "2026-09-15", allocations: [
    { installmentId: credit.installmentId, amount: "1" }, { installmentId: advance.installmentId, amount: "2" },
  ] });
  await refund.act("post");
  current = await view();
  assert.equal(current.openItems.find(row => row.reference === "V-ADVANCE").remaining, "1");
  assert.equal(current.openItems.find(row => row.reference === "V-INV-2").remaining, "1");
  reconcile(current, payable.id, "-60");
  const afterRefund = await view(undefined, secondaryId);
  reconcile(afterRefund, altPayable.id, "-61");
  reconcile(afterRefund, payable.id, "1");
  assert.equal((await view("2026-09-11")).openItems.find(row => row.reference === "V-PAY").remaining, "5");
  await assert.rejects(draftPayment.act("reverse", scope, { date: "2026-09-16", reason: "Correct historical payment" }), /dependent allocations/);
  await refund.act("reverse", scope, { date: "2026-09-17", reason: "Correct grouped refund" });
  await apply.act("reverse", scope, { date: "2026-09-18", reason: "Correct credit application" });
  await draftPayment.act("reverse", scope, { date: "2026-09-19", reason: "Correct historical payment" });
  reconcile(await view(), payable.id, "-117");

  await postJournalEntry(prisma, { ...scope, journalId, date: new Date("2026-09-21"), sourceType: "UNMATCHED_CONTROL", sourceId: "test-manual", actorUserId: prepareId,
    description: "Unmatched control account movement", lines: [{ accountId: clearing.id, debit: "1" }, { accountId: payable.id, credit: "1" }] });
  const diff = (await view()).reconciliation.find(row => row.id === payable.id);
  assert.equal(diff.difference, "-1");

  const [asset, liability] = await Promise.all([makeAccount("SETTLE-FXA", "Settlement valuation asset", "ASSET"), makeAccount("SETTLE-FXL", "Settlement valuation liability", "LIABILITY")]);
  for (const currentBook of [bookId, secondaryId]) {
    await saveFxPolicy(prisma, { ...company, bookId: currentBook }, prepareId, { realizedGainAccountId: gain.id, realizedLossAccountId: loss.id, unrealizedGainAccountId: gain.id, unrealizedLossAccountId: loss.id,
      assetAdjustmentAccountId: asset.id, liabilityAdjustmentAccountId: liability.id, monetaryAccountIds: [] }, "Settlement FX policies");
  }
  const rate = { currency: "USD", date: new Date("2026-11-01"), kind: "SPOT", rate: "0.8", source: "Settlement acceptance spot", requestKey: randomUUID(), reason: "Settlement FX acceptance quote" };
  await recordFxRate(prisma, company, prepareId, rate);
  const foreign = await prepare(opening("USD-OPEN", "100", { currency: "USD", date: "2026-11-01", side: "RECEIVABLE" }));
  await foreign.act("post");
  const foreignItem = (await view("2026-11-02")).openItems.find(row => row.reference === "USD-OPEN");
  const closingDate = new Date("2026-11-04");
  await recordFxRate(prisma, company, prepareId, { ...rate, date: closingDate, kind: "CLOSING", rate: "0.9", requestKey: randomUUID() });
  const revalueScope = { ...company, bookId, branchId: branch.id };
  const valuation = await previewFxRevaluation(prisma, revalueScope, closingDate, journalId);
  assert.equal(valuation.snapshot.valuation.find(row => row.itemId === foreignItem.installmentId).delta, "10");
  const run = await submitFxRevaluation(prisma, revalueScope, prepareId, { date: closingDate, journalId, requestKey: randomUUID(), fingerprint: valuation.fingerprint });
  await updateFxRun(prisma, revalueScope, approveId, { id: run.id, action: "approve", reason: "Settlement FX close approved" });
  await updateFxRun(prisma, revalueScope, prepareId, { id: run.id, action: "post" });
  const foreignPayment = { ...payment, side: "RECEIVABLE", amount: "25", currency: "USD", counterpartyItemId: foreignItem.itemId, reference: "USD-RECEIPT", date: "2026-11-05",
    allocations: [{ installmentId: foreignItem.installmentId, amount: "25" }] };
  const closingPayment = await prepare(foreignPayment);
  await assert.rejects(closingPayment.act("post"), /affected FX revaluation reversal/);
  await updateFxRun(prisma, revalueScope, prepareId, { id: run.id, action: "reverse", date: new Date("2026-11-05"), reason: "Reverse for next accounting period" });
  const backdated = await prepare({ ...foreignPayment, reference: "USB-BACKDATE", date: "2026-11-03" });
  await assert.rejects(backdated.act("post"), /change a recorded closing FX valuation/);
  await backdated.act("cancel");
  await closingPayment.act("post");
  const fxView = await view("2026-11-05");
  reconcile(fxView, receivable.id, "60");
  await assert.rejects(previewSettlement(prisma, { ...scope, branchId: randomUUID() }, foreignPayment), /active company branch/);
  console.log("PASS: grouped AP payments and partial allocations; advances, credits, refunds, reversal dependencies, mapped control accounts, exact as-of reconciliation and unmatched GL detection; revaluation blocked until reversal, and backdating refused.");
};
