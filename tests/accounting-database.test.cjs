/* eslint-disable @typescript-eslint/no-require-imports -- Integration harness uses the installed TypeScript compiler. */
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const ts = require("typescript");
const { Client } = require("pg");
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../prisma/generated/tenant");
function load(relative) {
  const filename = path.resolve(relative), loaded = { exports: {} }, localRequire = createRequire(filename);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", compiled)((id) => id.startsWith("@/") ? load("src/" + id.slice(2) + ".ts") : localRequire(id), loaded, loaded.exports);
  return loaded.exports;
}
async function main() {
  if (!process.env.MASTER_DATABASE_URL) throw new Error("MASTER_DATABASE_URL required");
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL });
  await master.connect();
  let prisma, database, legacyAssetId;
  const before = crypto.createHash("sha256").update(JSON.stringify((await master.query('SELECT * FROM "SuperAdmin" ORDER BY id')).rows)).digest("hex");
  try {
    database = "sigma_finance_acceptance_" + Date.now();
    if (!/^sigma_finance_acceptance_[0-9]+$/.test(database)) throw new Error("Unsafe acceptance database name");
    await master.query('CREATE DATABASE "' + database + '"');
    const url = new URL(process.env.MASTER_DATABASE_URL); url.pathname = "/" + database;
    const connection = new Client({ connectionString: url.toString() });
    await connection.connect();
    try {
      await connection.query('CREATE TABLE "_SigmaMigration" (name TEXT PRIMARY KEY, "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())');
      const root = "prisma/migrations/tenant";
      for (const dir of fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
        const file = path.join(root, dir, "migration.sql");
        if (fs.existsSync(file)) {
          if (dir === "20261106000100_company_accounting_books") {
            const legacyOrg = crypto.randomUUID(); legacyAssetId = crypto.randomUUID();
            await connection.query('INSERT INTO "Organization" (id,name,subdomain,currency,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,NOW(),NOW())', [legacyOrg,"Legacy precision fixture","legacy"+Date.now(),"GBP"]);
            await connection.query('INSERT INTO "Asset" (id,"organizationId",name,category,serial,"purchaseDate",vendor,"totalValue","currentValue","purchaseCost","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,NOW(),$6,$7,$8,$9,NOW(),NOW())', [legacyAssetId,legacyOrg,"Precision asset","Equipment","precision-"+legacyAssetId,"Fixture",123.123456789,23.987654321,"NaN"]);
          }
          if (dir === "20261106000200_precision_journal_workflow") {
            await connection.query("BEGIN");
            await assert.rejects(connection.query(fs.readFileSync(file,"utf8")), /Non-finite value in Asset.purchaseCost/);
            await connection.query("ROLLBACK");
            assert.equal((await connection.query("SELECT to_regclass('public.\"FinanceJob\"') AS name")).rows[0].name,null);
            await connection.query('UPDATE "Asset" SET "purchaseCost"=$1 WHERE id=$2',[143.333333333,legacyAssetId]);
          }
          await connection.query("BEGIN");
          try { await connection.query(fs.readFileSync(file, "utf8")); await connection.query('INSERT INTO "_SigmaMigration" (name) VALUES ($1)', [dir]); await connection.query("COMMIT"); } catch (error) { await connection.query("ROLLBACK"); throw error; }
        }
      }
    } finally { await connection.end(); }
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString(), max: 5 }) });
    const convertedAsset = await prisma.asset.findUniqueOrThrow({ where: { id: legacyAssetId } });
    assert.equal(convertedAsset.totalValue.toString(), "123.123457"); assert.equal(convertedAsset.currentValue.toString(), "23.987654"); assert.equal(convertedAsset.purchaseCost.toString(), "143.333333");
    console.log("PASS: populated Float conversion, non-finite preflight rejection and complete transactional DDL rollback before a clean migration replay.");
    const { ensureAccountingSetup, postJournalEntry, postOperationalEntries, postOperationalEntriesInTransaction, reverseJournalEntry, reverseOperationalEntriesInTransaction } = load("src/modules/accounting/service.ts");
    const { buildFinancialReports } = load("src/modules/accounting/reporting.ts");
    const org = await prisma.organization.create({ data: { name: "Finance Acceptance", subdomain: database, currency: "GBP" } });
    const { createCompany } = load("src/modules/accounting/companies.ts");
    const company = await prisma.$transaction(tx => createCompany(tx, org.id, { code: "DEFAULT", name: "UK Company", countryCode: "GB", functionalCurrency: "GBP", reportingCurrency: "EUR", locale: "en-GB", timezone: "Europe/London", primaryBasis: "IFRS", fiscalYearStartMonth: 1, fiscalYearStartDay: 1 }, undefined, true));
    const companyId = company.id, bookId = company.books.find(b => b.isPrimary).id;
    const secondary = company.books.find(b => !b.isPrimary);
    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } });
    const role = await prisma.role.create({ data: { organizationId: org.id, name: "Admin", permissions: { "*": true } } });
    const user = await prisma.user.create({ data: { organizationId: org.id, branchId: branch.id, name: "Acceptance", email: "acceptance@example.invalid", passwordHash: "NOT_A_LOGIN_CREDENTIAL", roleId: role.id } });
    await ensureAccountingSetup(prisma, { organizationId: org.id, companyId, currency: "GBP", countryCode: "GB", packId: "generic-v1", requireJournalApproval: false });
    const journal = await prisma.accountingJournal.findFirstOrThrow({ where: { organizationId: org.id, code: "MISC" } });
    const bank = await prisma.account.findFirstOrThrow({ where: { organizationId: org.id, code: "101000" } });
    const income = await prisma.account.findFirstOrThrow({ where: { organizationId: org.id, code: "400000" } });
    const input = { organizationId: org.id, companyId, bookId, branchId: branch.id, journalId: journal.id, actorUserId: user.id, date: new Date("2026-01-10"), description: "Concurrent receipt", idempotencyKey: "acceptance-receipt", lines: [{ accountId: bank.id, debit: "100" }, { accountId: income.id, credit: "100" }] };
    const results = await Promise.all(Array.from({ length: 4 }, () => postJournalEntry(prisma, input)));
    assert.equal(new Set(results.map(r => r.id)).size, 1);
    await assert.rejects(postJournalEntry(prisma, { ...input, description: "Different payload" }), /different posting/);
    assert.equal(await prisma.journalEntry.count({ where: { organizationId: org.id } }), 1);
    await assert.rejects(ensureAccountingSetup(prisma, { organizationId: org.id, companyId, currency: "USD", countryCode: "US" }), /cannot change/);
    await assert.rejects(postJournalEntry(prisma, { ...input, idempotencyKey: "rollback-test", afterPost: async () => { throw new Error("source update failed"); } }), /source update failed/);
    assert.equal(await prisma.journalEntry.count({ where: { organizationId: org.id } }), 1);
    const period = await prisma.fiscalPeriod.create({ data: { organizationId: org.id, companyId, bookId, name: "January", startsAt: new Date("2026-01-01"), endsAt: new Date("2026-01-31T23:59:59.999Z"), status: "CLOSED" } });
    await assert.rejects(postJournalEntry(prisma, { ...input, idempotencyKey: "closed-period-test" }), /fiscal period is closed/);
    const original = results[0];
    await assert.rejects(reverseJournalEntry(prisma, { organizationId: org.id, companyId, bookId, entryId: original.id, actorUserId: user.id, reason: "Closed reversal", date: input.date, branchId: branch.id }), /fiscal period is closed/);
    const reversal = await reverseJournalEntry(prisma, { organizationId: org.id, companyId, bookId, entryId: original.id, actorUserId: user.id, reason: "Acceptance reversal", date: new Date("2026-02-01"), branchId: branch.id });
    assert.ok(reversal.id);
    assert.equal(await prisma.journalEntry.count({ where: { organizationId: org.id } }), 2);
    const lines = await prisma.journalItem.findMany({ where: { organizationId: org.id, journalEntry: { status: { in: ["POSTED", "REVERSED"] } } }, include: { account: true, journalEntry: true } });
    const january = buildFinancialReports(lines, new Date("2026-01-01"), new Date("2026-01-31T23:59:59.999Z"));
    const february = buildFinancialReports(lines, new Date("2026-02-01"), new Date("2026-02-28"));
    assert.equal(january.balanceSheet.assets, "100.000000");
    assert.equal(january.balanceSheet.difference, "0.000000");
    assert.equal(february.balanceSheet.assets, "0.000000");
    assert.equal(february.profitAndLoss.netProfit, "-100.000000");
    const foreignBranch = await prisma.branch.create({ data: { organizationId: org.id, companyId, name: "Other branch" } });
    await assert.rejects(reverseJournalEntry(prisma, { organizationId: org.id, companyId, bookId, entryId: original.id, actorUserId: user.id, reason: "Unauthorized", date: new Date("2026-02-02"), branchId: foreignBranch.id }), /not found/);
    await prisma.fiscalPeriod.update({ where: { id: period.id }, data: { status: "OPEN" } });
    
    // Two books can use the same request key without leaking balances or closing state.
    const secondaryEntry = await postJournalEntry(prisma, { ...input, bookId: secondary.id });
    assert.notEqual(secondaryEntry.id, original.id);
    const otherCompany = await prisma.$transaction(tx => createCompany(tx, org.id, { code: "USA", name: "US Company", countryCode: "US", functionalCurrency: "USD", reportingCurrency: "USD", locale: "en-US", timezone: "America/New_York", primaryBasis: "US_GAAP", fiscalYearStartMonth: 4, fiscalYearStartDay: 1 }));
    await ensureAccountingSetup(prisma, { organizationId: org.id, companyId: otherCompany.id, currency: "USD", requireJournalApproval: false });
    assert.equal((await prisma.accountingSettings.findUniqueOrThrow({ where: { companyId: otherCompany.id } })).countryCode,"US");
    assert.equal((await prisma.accountingSettings.findUniqueOrThrow({ where: { companyId: otherCompany.id } })).fiscalYearStartMonth,4);
    await assert.rejects(postJournalEntry(prisma, { ...input, companyId: otherCompany.id }), /book not found/);
    await assert.rejects(postJournalEntry(prisma, { ...input, companyId: otherCompany.id, bookId: otherCompany.books[0].id, branchId: null }), /Journal not found/);
    const foreignAccount = await prisma.account.findFirstOrThrow({ where: { companyId: otherCompany.id, code: "101000" } });
    await assert.rejects(postJournalEntry(prisma, { ...input, idempotencyKey: "foreign-account", lines: [{ accountId: foreignAccount.id, debit: "100" }, { accountId: income.id, credit: "100" }] }), /Invalid account/);
    const beforeOperational = await prisma.journalEntry.count({ where: { companyId } });
    const closedSecondary = await prisma.fiscalPeriod.create({ data: { organizationId: org.id, companyId, bookId: secondary.id, name: "March", startsAt: new Date("2026-03-01"), endsAt: new Date("2026-03-31T23:59:59.999Z"), status: "CLOSED" } });
    let callbacks = 0;
    const operational = { ...input, date: new Date("2026-03-10"), idempotencyKey: "all-books-event", sourceType: "ACCEPTANCE", sourceId: "event-1", afterPost: async () => { callbacks++; } };
    await assert.rejects(postOperationalEntries(prisma, operational), /fiscal period is closed/);
    assert.equal(callbacks, 0);
    assert.equal(await prisma.journalEntry.count({ where: { companyId } }), beforeOperational);
    await prisma.fiscalPeriod.update({ where: { id: closedSecondary.id }, data: { status: "OPEN" } });
    await postOperationalEntries(prisma, operational);
    assert.equal(callbacks, 1);
    assert.equal(await prisma.journalEntry.count({ where: { companyId, sourceType: "ACCEPTANCE" } }), 2);
    await postOperationalEntries(prisma, operational);
    assert.equal(callbacks, 1, "An identical retry must not repeat the source mutation");
    await assert.rejects(postJournalEntry(prisma, { ...operational, idempotencyKey: "different-request-key" }), /already posted/);
    
    const expenses = load("src/modules/expenses/service.ts");
    const approver = await prisma.user.create({ data: { organizationId: org.id, branchId: branch.id, name: "Separate Approver", email: "approver@example.invalid", passwordHash: "NOT_A_LOGIN_CREDENTIAL", roleId: role.id, companyMemberships: { create: { organizationId: org.id, companyId } } } });
    const expenseAccount = await prisma.account.findFirstOrThrow({ where: { companyId, code: "500000" } });
    const category = await prisma.expenseCategory.create({ data: { organizationId: org.id, name: "Acceptance travel", debitAccountId: expenseAccount.id } });
    const report = await prisma.expenseReport.create({ data: { organizationId: org.id, branchId: branch.id, title: "Travel reimbursement", employeeUserId: user.id, responsibleId: approver.id, currency: "GBP", totalAmount: "40", expenses: { create: { organizationId: org.id, branchId: branch.id, title: "Taxi", category: category.name, categoryId: category.id, amount: "40", currency: "GBP", expenseType: "REIMBURSEMENT", status: "DRAFT" } } } });
    const reportInput = { organizationId: org.id, companyId, reportId: report.id, actorUserId: user.id, isAdmin: true };
    await assert.rejects(expenses.submitExpenseReport(prisma, { ...reportInput, companyId: otherCompany.id }), /not found/);
    await expenses.submitExpenseReport(prisma, reportInput);
    await assert.rejects(expenses.decideExpenseReport(prisma, { ...reportInput, approve: true }), /own expense/);
    await expenses.decideExpenseReport(prisma, { ...reportInput, actorUserId: approver.id, approve: true });
    const expenseJournal = await prisma.accountingJournal.findFirstOrThrow({ where: { companyId, code: "EXP" } });
    const paymentJournal = await prisma.accountingJournal.findFirstOrThrow({ where: { companyId, code: "BNK" } });
    await expenses.postExpenseReport(prisma, { ...reportInput, journalId: expenseJournal.id, currency: "GBP" });
    assert.equal(await prisma.journalEntry.count({ where: { companyId, sourceType: "EXPENSE_REPORT", sourceId: report.id } }), 2);
    await expenses.payExpenseReport(prisma, { ...reportInput, actorUserId: approver.id, journalId: paymentJournal.id, accountId: bank.id });
    await expenses.payExpenseReport(prisma, { ...reportInput, actorUserId: approver.id, journalId: paymentJournal.id, accountId: bank.id });
    assert.equal(await prisma.journalEntry.count({ where: { companyId, sourceType: "EXPENSE_PAYMENT", sourceId: report.id } }), 2);
    assert.equal((await prisma.expenseReport.findUniqueOrThrow({ where: { id: report.id } })).status, "PAID");
    const payable = await prisma.account.findFirstOrThrow({ where: { companyId, code: "210000" } });
    for (const b of company.books) {
      const payableLines = await prisma.journalItem.findMany({ where: { accountId: payable.id, journalEntry: { bookId: b.id } } });
      assert.equal(payableLines.reduce((sum, line) => sum + Number(line.debit) - Number(line.credit), 0), 0);
    }
    console.log("PASS: company-scoped expense submission, self-approval denial, separate approval, all-book posting and reimbursement, duplicate settlement and employee payable reconciliation.");
    console.log("PASS: companies with GBP/USD and independent calendars, duplicate keys per book, forged company/book/account isolation, atomic all-book rollback and source uniqueness.");
    
    
    
    const alternateIncome = await prisma.account.findFirstOrThrow({ where: { companyId, code: "490000" } });
    const mapping = await prisma.bookAccountMapping.create({ data: { organizationId: org.id, companyId, bookId: secondary.id, eventType: "EARNINGS_TEST", sourceAccountId: income.id, targetAccountId: alternateIncome.id, validFrom: new Date("2026-01-01"), createdById: user.id } });
    const eventInput = { ...input, sourceType: "SOURCE_DOCUMENT", sourceId: "document-42", eventType: "EARNINGS_TEST", eventVersion: 1, idempotencyKey: "versioned-event-1", linesByBook: { [secondary.id]: [{ accountId: bank.id, debit: "80" }, { accountId: income.id, credit: "80" }] } };
    const eventPrimary = await postOperationalEntries(prisma, eventInput);
    const sourceEvent = await prisma.accountingSourceEvent.findFirstOrThrow({ where: { companyId, requestKey: eventInput.idempotencyKey } });
    const secondaryEvent = await prisma.journalEntry.findFirstOrThrow({ where: { id: { in: sourceEvent.result.entryIds }, bookId: secondary.id }, include: { journalItems: true } });
    assert.ok(secondaryEvent.journalItems.some(l => l.accountId === alternateIncome.id && l.credit.toString() === "80"));
    await prisma.bookAccountMapping.update({ where: { id: mapping.id }, data: { targetAccountId: income.id } });
    const additionalBook = await prisma.accountingBook.create({ data: { organizationId: org.id, companyId, code: "REPLAY_TEST", name: "Replay test", basis: "IFRS" } });
    assert.equal((await postOperationalEntries(prisma, eventInput)).id, eventPrimary.id);
    assert.equal(await prisma.journalEntry.count({ where: { id: { in: sourceEvent.result.entryIds } } }), 2);
    assert.equal(await prisma.journalEntry.count({ where: { bookId: additionalBook.id } }), 0);
    await prisma.accountingBook.update({ where: { id: additionalBook.id }, data: { isActive: false } });
    await postOperationalEntries(prisma, { ...eventInput, eventVersion: 2, idempotencyKey: "versioned-event-2" });
    assert.equal(await prisma.accountingSourceEvent.count({ where: { companyId, sourceType: "SOURCE_DOCUMENT", sourceId: "document-42" } }), 2);
    await assert.rejects(postOperationalEntries(prisma, { ...eventInput, eventVersion: 2 }), /different posting/);
    await assert.rejects(prisma.journalItem.update({ where: { id: secondaryEvent.journalItems[0].id }, data: { debit: "999" } }), /immutable/);
    await assert.rejects(prisma.journalEntry.delete({ where: { id: eventPrimary.id } }), /cannot be deleted/);
    await assert.rejects(prisma.journalEntry.update({ where: { id: eventPrimary.id }, data: { reference: "Changed history" } }), /immutable/);
    console.log("PASS: versioned source events, different per-book amounts/accounts, replay after mappings/book changes, source-key conflicts and database-enforced historical immutability.");
    const foreignPosting = {
      ...input, date: new Date("2026-07-01"), sourceType: "PHASE_TWO_TEST", sourceId: "foreign-exposure",
      idempotencyKey: "foreign-exposure-2026", lines: [
        { accountId: bank.id, debit: "84.56781", currency: "USD", amountCurrency: "100", exchangeRate: "0.8456781", skipBookMapping: true },
        { accountId: income.id, credit: "84.56781" },
      ],
    };
    const allBooks = [];
    const foreignEntry = await prisma.$transaction(tx => postOperationalEntriesInTransaction(tx, {
      ...foreignPosting, afterPostAll: async (_tx, entries) => { allBooks.push(...entries); },
    }));
    assert.equal(allBooks.length, 2);
    assert.equal(foreignEntry.journalItems.find(line => line.currency === "USD").debit.toString(), "84.57");
    await assert.rejects(postOperationalEntries(prisma, { ...foreignPosting, lines: foreignPosting.lines.map(line => ({ ...line, skipBookMapping: false })) }), /different posting/);
    const reverseRequest = { organizationId: org.id, companyId, branchId: branch.id, actorUserId: user.id,
      sourceType: foreignPosting.sourceType, sourceId: foreignPosting.sourceId, date: new Date("2026-08-01"), reason: "Correct foreign allocation" };
    const closeReversal = await prisma.fiscalPeriod.create({ data: { organizationId: org.id, companyId, bookId: secondary.id, name: "August", startsAt: reverseRequest.date, endsAt: new Date("2026-08-31"), status: "CLOSED" } });
    await assert.rejects(prisma.$transaction(tx => reverseOperationalEntriesInTransaction(tx, reverseRequest)), /fiscal period is closed/);
    assert.equal(await prisma.journalEntry.count({ where: { id: { in: allBooks.map(row => row.id) }, status: "POSTED" } }), 2);
    await prisma.fiscalPeriod.update({ where: { id: closeReversal.id }, data: { status: "OPEN" } });
    const foreignReversals = await prisma.$transaction(tx => reverseOperationalEntriesInTransaction(tx, reverseRequest));
    assert.deepEqual(await prisma.$transaction(tx => reverseOperationalEntriesInTransaction(tx, reverseRequest)), foreignReversals);
    await assert.rejects(prisma.$transaction(tx => reverseOperationalEntriesInTransaction(tx, { ...reverseRequest, reason: "Different reversal" })), /different date or reason/);
    await assert.rejects(reverseJournalEntry(prisma, { ...reverseRequest, ...foreignReversals[0] }), /owning module/);
    const foreignReversalRows = await prisma.journalItem.findMany({ where: { journalEntryId: { in: foreignReversals.map(row => row.entryId) }, currency: "USD" } });
    assert.equal(foreignReversalRows.length, 2);
    assert.ok(foreignReversalRows.every(row => row.credit.toString() === "84.57" && row.amountCurrency.toString() === "-100" && row.exchangeRate.toString() === "0.8456781"));
    console.log("PASS: all-book source callbacks, original rounded FX amount on reversal, conflict replay and all-book rollback when one reversal period is closed.");
    const workflow = load("src/modules/accounting/journal-workflow.ts");
    await prisma.accountingSettings.update({ where: { companyId }, data: { requireJournalApproval: true } });
    await assert.rejects(postJournalEntry(prisma, { ...input, idempotencyKey: "approval-bypass" }), /approve a journal/);
    const scope = { organizationId: org.id, companyId, bookId, branchId: branch.id, actorUserId: user.id };
    const draftPayload = { journalId: journal.id, branchId: branch.id, date: "2026-06-10", description: "Approval acceptance", lines: [{ accountId: bank.id, debit: "100" }, { accountId: income.id, credit: "100" }] };
    let draft = await workflow.saveJournalDraft(prisma, scope, draftPayload);
    await assert.rejects(workflow.saveJournalDraft(prisma, scope, draftPayload, { id: draft.id, revision: 99 }), /Draft changed/);
    await workflow.journalCommand(prisma, scope, draft.id, "submit");
    await assert.rejects(workflow.saveJournalDraft(prisma, scope, draftPayload, { id: draft.id, revision: 1 }), /locked/);
    await assert.rejects(workflow.journalCommand(prisma, scope, draft.id, "approve"), /own journal/);
    await assert.rejects(workflow.journalCommand(prisma, { ...scope, companyId: otherCompany.id }, draft.id, "approve"), /not found/);
    await workflow.journalCommand(prisma, { ...scope, actorUserId: approver.id }, draft.id, "approve");
    draft = await workflow.journalCommand(prisma, scope, draft.id, "post");
    assert.equal(draft.status, "POSTED");
    assert.equal((await workflow.journalCommand(prisma, scope, draft.id, "post")).postedEntryId, draft.postedEntryId);
    assert.equal(await prisma.journalEntry.count({ where: { companyId, sourceType: "MANUAL_JOURNAL", sourceId: draft.id } }), 1);
    const rounded = await workflow.saveJournalDraft(prisma, scope, { ...draftPayload, description: "Half-up rounding", lines: [{ accountId: bank.id, debit: "0.005" }, { accountId: bank.id, debit: "0.005" }, { accountId: income.id, credit: "0.01" }] });
    await workflow.journalCommand(prisma, scope, rounded.id, "submit");
    await workflow.journalCommand(prisma, { ...scope, actorUserId: approver.id }, rounded.id, "approve");
    const roundedPosted = await workflow.journalCommand(prisma, scope, rounded.id, "post");
    const roundedLines = await prisma.journalItem.findMany({ where: { journalEntryId: roundedPosted.postedEntryId } });
    assert.equal(roundedLines.length, 4);
    assert.equal(roundedLines.reduce((sum,l) => sum.plus(l.debit).minus(l.credit), new (require("../prisma/generated/tenant").Prisma.Decimal)(0)).toString(), "0");
    assert.equal(roundedLines.find(l => l.label === "Currency rounding").credit.toString(), "0.01");
    assert.equal(await prisma.financeJob.count({ where: { companyId, kind: "LEDGER_POSTED" } }), await prisma.journalEntry.count({ where: { companyId } }));
    console.log("PASS: approval-required posting, immutable submitted payloads, revision conflicts, self-review denial, company isolation, independent approval, retry-safe posting and half-up rounding with a balanced rounding line.");
    await require("./finance-fx-scenarios.cjs")({
      prisma, load, organizationId: org.id, companyId, bookId, journalId: journal.id, prepareId: user.id, approveId: approver.id,
    });
    await require("./finance-settlement-scenarios.cjs")({
      prisma, load, organizationId: org.id, companyId, bookId, secondaryId: secondary.id, journalId: journal.id, prepareId: user.id, approveId: approver.id,
    });
    const { provisionTenant } = load("src/lib/tenant-provisioning.ts");
    const provisionId = crypto.randomUUID();
    const provisioning = { organizationId: provisionId, organizationName: "Provision acceptance", subdomain: "provision" + Date.now(), dbUrl: url.toString(), adminName: "Provision Admin", adminEmail: "provision@example.invalid", adminPassword: "Acceptance-only-2026!", currency: "EUR" };
    await provisionTenant(provisioning);
    await provisionTenant(provisioning);
    const provisionCompany = await prisma.company.findFirstOrThrow({ where: { organizationId: provisionId, isDefault: true }, include: { books: true, branches: true, memberships: true } });
    assert.equal(provisionCompany.status, "DRAFT"); assert.equal(provisionCompany.functionalCurrency, "EUR"); assert.equal(provisionCompany.branches.length, 1); assert.equal(provisionCompany.memberships.length, 1); assert.equal(provisionCompany.books.length, 1);
    assert.equal(await prisma.accountingSettings.count({ where: { organizationId: provisionId } }), 0);
    await assert.rejects(postJournalEntry(prisma, { ...input, organizationId: provisionId, companyId: provisionCompany.id }), /not configured/);
    
    const job = await prisma.financeJob.create({ data: { organizationId: provisionId, companyId: provisionCompany.id, kind: "LEDGER_POSTED", deduplicationKey: "worker-lease-test", payload: { test: true } } });
    const queue = require("../src/modules/accounting/job-queue.cjs");
    const workerDb = new Client({ connectionString: url.toString() }); await workerDb.connect();
    try {
      const first = await queue.claimJob(workerDb, provisionId);
      assert.equal(first.id, job.id); assert.equal(await queue.claimJob(workerDb, provisionId), null);
      await prisma.financeJob.update({ where: { id: job.id }, data: { leasedUntil: new Date("2000-01-01") } });
      const recovered = await queue.claimJob(workerDb, provisionId);
      assert.equal(recovered.attempts, 2); assert.notEqual(recovered.leaseToken, first.leaseToken);
      assert.equal(await queue.finishJob(workerDb, first, "SUCCEEDED"), false);
      await queue.processJob(workerDb, recovered);
      assert.equal((await prisma.financeJob.findUniqueOrThrow({ where: { id: job.id } })).status, "UNCONFIGURED");
      const attempts = await prisma.financeJobAttempt.findMany({ where: { jobId: job.id }, orderBy: { attempt: "asc" } });
      assert.deepEqual(attempts.map(a => a.status), ["LEASE_EXPIRED", "UNCONFIGURED"]);
    } finally { await workerDb.end(); }
    console.log("PASS: exclusive worker leases, expired-lease recovery, stale-worker fencing, persistent attempt history and visibly unconfigured delivery.");
    console.log("PASS: fresh draft company provisioning, repeat provisioning, Head Office/membership/book creation and posting unavailable before accounting setup.");
    console.log("PASS: fresh migration replay, global GBP setup, concurrent duplicate posting, conflict detection, source rollback, currency lock, closed-period post/reversal, dated reversal reports and branch isolation.");
  } finally {
    if (prisma) await prisma.$disconnect();
    const after = crypto.createHash("sha256").update(JSON.stringify((await master.query('SELECT * FROM "SuperAdmin" ORDER BY id')).rows)).digest("hex");
    assert.equal(after, before, "SuperAdmin records changed");
    console.log("SuperAdmin preservation: PASS. Acceptance database retained:", database);
    await master.end();
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Acceptance failed"); process.exitCode = 1; });

