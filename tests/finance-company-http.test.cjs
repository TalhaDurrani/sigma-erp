/* eslint-disable @typescript-eslint/no-require-imports -- Authenticated local acceptance test. */
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { Client } = require("pg");
const database = process.env.FINANCE_TEST_DATABASE;
const base = process.env.FINANCE_TEST_URL ?? "http://localhost:3106";
const subdomain = "financeacceptance";
const fixtureName = "Temporary finance company acceptance";
async function main() {
  if (!/^sigma_finance_acceptance_[0-9]+$/.test(database ?? "")) throw Error("FINANCE_TEST_DATABASE must identify a dedicated acceptance database");
  if (new URL(base).hostname !== "localhost") throw Error("HTTP acceptance is restricted to localhost");
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL }); await master.connect();
  const url = new URL(process.env.MASTER_DATABASE_URL); url.pathname = "/" + database;
  const db = new Client({ connectionString: url.toString() }); await db.connect();
  let orgId, registered = false;
  try {
    const user = (await db.query('SELECT u.id,u.email,u."organizationId",c.id AS "companyId",b.id AS "bookId",u."branchId" FROM "User" u JOIN "Company" c ON c."organizationId"=u."organizationId" AND c."isDefault" JOIN "AccountingBook" b ON b."companyId"=c.id AND b."isPrimary" WHERE u.email=$1', ["acceptance@example.invalid"])).rows[0];
    assert.ok(user); orgId = user.organizationId;
    await db.query('INSERT INTO "CompanyMembership" (id,"organizationId","companyId","userId") VALUES (gen_random_uuid()::text,$1,$2,$3) ON CONFLICT ("companyId","userId") DO UPDATE SET "isActive"=TRUE', [orgId, user.companyId, user.id]);
    await db.query('UPDATE "User" SET "passwordHash"=$1 WHERE id=$2', [await bcrypt.hash("Acceptance-only-2026!", 10), user.id]);
    assert.equal((await master.query('SELECT id FROM "Organization" WHERE subdomain=$1 OR id=$2', [subdomain, orgId])).rowCount, 0, "A fixture registration already exists; inspect before retrying");
    await master.query('INSERT INTO "Organization" (id,name,subdomain,"dbUrl","activeModules","maxBranches",status,"provisionStatus","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,20,\'ACTIVE\',\'READY\',NOW(),NOW())', [orgId, fixtureName, subdomain, url.toString(), JSON.stringify(["accounting", "expenses", "hr"])]); registered = true;
    let cookie = "";
    async function api(path, body, expected = 200, method = "POST") {
      const response = await fetch(base + path + (path.includes("?") ? "&" : "?") + "subdomain=" + subdomain, { method: body === undefined ? "GET" : method, headers: { "Content-Type": "application/json", Origin: base, ...(cookie ? { Cookie: cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
      const text = await response.text(); assert.equal(response.status, expected, path + ": " + text.slice(0, 250));
      if (response.headers.get("set-cookie")) cookie = response.headers.get("set-cookie").split(";")[0];
      return JSON.parse(text);
    }
    await api("/api/auth/login", { subdomain, email: user.email, password: "Acceptance-only-2026!" });
    if (process.argv.includes("--browser-only")) {
      // The dedicated fixture must already have completed its Phase 2 HTTP scenarios.
      const { data: accounts } = await api("/api/tenant/accounting/accounts?limit=100");
      const { journals } = await api("/api/tenant/accounting/overview");
      const account = code => accounts.find(row => row.code === code).id;
      const journal = code => journals.find(row => row.code === code).id;
      await require("./finance-phase-two-scenarios.cjs").verifyBrowser({
        base, subdomain, user, reviewer: { email: "approver@example.invalid" }, gst: { code: "PHASE2GST" },
        account, journal, fxAccounts: { gainId: account("490000"), lossId: account("590000"), assetAdjustmentId: account("FXASSET2"), liabilityAdjustmentId: account("FXLIAB2") },
      });
      return;
    }
    let list = await api("/api/tenant/accounting/companies"); assert.ok(list.companies.find(c => c.id === user.companyId));
    const companyInput = { code: "CAN" + Date.now().toString().slice(-6), name: "Canadian HTTP acceptance", countryCode: "CA", functionalCurrency: "CAD", reportingCurrency: "USD", locale: "en-CA", timezone: "America/Toronto", primaryBasis: "US_GAAP", fiscalYearStartMonth: 4, fiscalYearStartDay: 1 };
    const company = await api("/api/tenant/accounting/companies", { code: "CAN" + Date.now().toString().slice(-6), name: "Canadian HTTP acceptance", countryCode: "CA", functionalCurrency: "CAD", reportingCurrency: "USD", locale: "en-CA", timezone: "America/Toronto", primaryBasis: "US_GAAP", fiscalYearStartMonth: 4, fiscalYearStartDay: 1 }, 201);
    await api("/api/tenant/accounting/companies", { ...companyInput, code: company.code, companyId: company.id, timezone: "America/Vancouver" }, 200, "PUT");
    list = await api("/api/tenant/accounting/companies"); const created = list.companies.find(c => c.id === company.id); assert.equal(created.books.length, 2); assert.equal(created.branches[0].name, "Head Office");
    const primary = created.books.find(b => b.isPrimary), secondary = created.books.find(b => !b.isPrimary), branchId = created.branches[0].id;
    await api("/api/tenant/accounting/context", { companyId: company.id, bookId: user.bookId, branchId }, 403);
    await api("/api/tenant/accounting/context", { companyId: company.id, bookId: primary.id, branchId: user.branchId }, 403);
    await api("/api/tenant/accounting/context", { companyId: company.id, bookId: primary.id, branchId });
    let overview = await api("/api/tenant/accounting/overview"); assert.equal(overview.settings, null); assert.equal(overview.book.basis, "US_GAAP");
    await api("/api/tenant/accounting/setup", { packId: "generic-v1", requireJournalApproval: false, currency: "CAD", countryCode: "CA", fiscalYearStartMonth: 4, fiscalYearStartDay: 1 });
    overview = await api("/api/tenant/accounting/overview"); assert.equal(overview.settings.baseCurrency, "CAD");
    const accounts = (await api("/api/tenant/accounting/accounts?limit=100")).data, journalId = overview.journals.find(j => j.code === "MISC").id;
    const entry = { journalId, date: "2026-06-01", description: "Canadian receipt", idempotencyKey: "http-company-acceptance", lines: [{ accountId: accounts.find(a => a.code === "101000").id, debit: "75" }, { accountId: accounts.find(a => a.code === "400000").id, credit: "75" }] };
    await api("/api/tenant/accounting/entries", entry, 201);
    await api("/api/tenant/accounting/entries", entry, 201);
    assert.equal((await api("/api/tenant/accounting/entries")).data.length, 1);
    await api("/api/tenant/accounting/companies", { ...companyInput, code: company.code, companyId: company.id, functionalCurrency: "EUR" }, 409, "PUT");
    const report = await api("/api/tenant/accounting/reports?from=2026-04-01&to=2026-12-31"); assert.equal(report.profitAndLoss.netProfit, "75.000000"); assert.equal(report.balanceSheet.difference, "0.000000");
    await api("/api/tenant/accounting/context", { companyId: company.id, bookId: secondary.id, branchId });
    assert.equal((await api("/api/tenant/accounting/entries")).data.length, 0);
    await api("/api/tenant/accounting/companies", { companyId: company.id, userId: user.id, isActive: false }, 409, "PATCH");
    await db.query('UPDATE "CompanyMembership" SET "isActive"=FALSE WHERE "companyId"=$1 AND "userId"=$2', [company.id, user.id]);
    await api("/api/tenant/accounting/overview", undefined, 403);
    assert.ok(!(await api("/api/tenant/accounting/companies")).companies.find(c => c.id === company.id));
    await db.query('UPDATE "CompanyMembership" SET "isActive"=TRUE,permissions=$3 WHERE "companyId"=$1 AND "userId"=$2', [company.id, user.id, JSON.stringify({ "accounting.post": false })]);
    await api("/api/tenant/accounting/entries", entry, 403);
    await db.query('UPDATE "CompanyMembership" SET permissions=\'{}\' WHERE "companyId"=$1 AND "userId"=$2', [company.id, user.id]);
    await api("/api/tenant/accounting/context", { companyId: user.companyId, bookId: user.bookId, branchId: user.branchId });
    assert.equal((await api("/api/tenant/accounting/overview")).settings.baseCurrency, "GBP");
    
    const workspace = await api("/api/tenant/expenses/workspace");
    assert.equal(workspace.company.functionalCurrency, "GBP");
    const category = await api("/api/tenant/expenses/categories", { name: "HTTP travel " + Date.now(), debitAccountId: workspace.accounts.find(a => a.code === "500000").id }, 201);
    const roleId = require("node:crypto").randomUUID(), employeeId = require("node:crypto").randomUUID();
    await db.query('INSERT INTO "Role" (id,"organizationId",name,permissions) VALUES ($1,$2,$3,$4)', [roleId, orgId, "Expense acceptance employee", JSON.stringify({ "expenses.view": true, "expenses.create": true })]);
    const employeeEmail = "employee-" + Date.now() + "@example.invalid";
    await db.query('INSERT INTO "User" (id,"organizationId","branchId",name,email,"passwordHash","roleId",status,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,\'ACTIVE\',NOW(),NOW())', [employeeId, orgId, user.branchId, "Expense Employee", employeeEmail, await bcrypt.hash("Acceptance-only-2026!", 10), roleId]);
    await db.query('INSERT INTO "CompanyMembership" (id,"organizationId","companyId","userId") VALUES (gen_random_uuid()::text,$1,$2,$3)', [orgId, user.companyId, employeeId]);
    const adminCookie = cookie;
    await api("/api/auth/login", { subdomain, email: employeeEmail, password: "Acceptance-only-2026!" });
    const employeeWorkspace = await api("/api/tenant/expenses/workspace"); assert.equal(employeeWorkspace.capabilities.create, true); assert.equal(employeeWorkspace.capabilities.approve, false); assert.equal(employeeWorkspace.accounts.length, 0);
    const claim = await api("/api/tenant/expenses/reports", { title: "Employee HTTP taxi", currency: "GBP", responsibleId: user.id, lines: [{ title: "Taxi", categoryId: category.id, amount: "30", expenseDate: "2026-11-06", expenseType: "REIMBURSEMENT" }] }, 201);
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "submit" });
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "approve" }, 403);
    cookie = adminCookie;
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "approve" });
    const expenseJournal = workspace.journals.find(j => j.code === "EXP"), bankJournal = workspace.journals.find(j => j.code === "BNK"), bankAccount = workspace.accounts.find(a => a.code === "101000");
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "post", journalId: expenseJournal.id });
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "pay", journalId: bankJournal.id, accountId: bankAccount.id });
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "pay", journalId: bankJournal.id, accountId: bankAccount.id });
    assert.equal((await db.query('SELECT status FROM "ExpenseReport" WHERE id=$1', [claim.id])).rows[0].status, "PAID");
    await api("/api/tenant/accounting/context", { companyId: company.id, bookId: primary.id, branchId });
    await api("/api/tenant/expenses/reports/" + claim.id + "/action", { action: "pay", journalId: bankJournal.id, accountId: bankAccount.id }, 404);
    assert.ok(!(await api("/api/tenant/expenses/reports?view=all")).data.find(r => r.id === claim.id));
    
    await api("/api/tenant/accounting/context", { companyId: user.companyId, bookId: user.bookId, branchId: user.branchId });
    const roundingId = workspace.accounts.find(a => a.code === "599000").id;
    await api("/api/tenant/accounting/controls", { requireJournalApproval: true, roundingAccountId: roundingId, reason: "Require independent journal review for acceptance" });
    const journalPayload = { idempotencyKey: "http-journal-draft-"+Date.now(), journalId: workspace.journals.find(j => j.code === "MISC").id, date: "2026-11-06", description: "HTTP independently approved journal", lines: [{ accountId: bankAccount.id, debit: "314.159265" }, { accountId: workspace.accounts.find(a => a.code === "400000").id, credit: "314.159265" }] };
    await api("/api/tenant/accounting/entries", journalPayload, 409);
    const draft = await api("/api/tenant/accounting/drafts", journalPayload, 201);
    const preview = await api("/api/tenant/accounting/drafts", { id: draft.id, action: "preview" }, 200, "PATCH");
    assert.equal(preview.roundedDebit, "314.160000");
    await api("/api/tenant/accounting/drafts", { id: draft.id, action: "submit" }, 200, "PATCH");
    await api("/api/tenant/accounting/drafts", { id: draft.id, action: "approve" }, 403, "PATCH");
    await api("/api/tenant/accounting/drafts", { ...journalPayload, id: draft.id, revision: draft.revision }, 409, "PUT");
    const reviewer = (await db.query('SELECT id,email FROM "User" WHERE "organizationId"=$1 AND email=$2', [orgId, "approver@example.invalid"])).rows[0];
    const reviewRole = require("node:crypto").randomUUID();
    await db.query('INSERT INTO "Role" (id,"organizationId",name,permissions) VALUES ($1,$2,$3,$4)', [reviewRole, orgId, "Journal reviewer acceptance", JSON.stringify({ "accounting.view": true, "accounting.approve": true })]);
    await db.query('UPDATE "User" SET "roleId"=$1,"passwordHash"=$2 WHERE id=$3', [reviewRole, await bcrypt.hash("Acceptance-only-2026!", 10), reviewer.id]);
    const preparerCookie = cookie;
    await api("/api/auth/login", { subdomain, email: reviewer.email, password: "Acceptance-only-2026!" });
    await api("/api/tenant/accounting/drafts", { id: draft.id, action: "approve" }, 200, "PATCH");
    await api("/api/tenant/accounting/drafts", { id: draft.id, action: "post" }, 403, "PATCH");
    cookie = preparerCookie;
    const posted = await api("/api/tenant/accounting/drafts", { id: draft.id, action: "post" }, 200, "PATCH");
    assert.equal((await api("/api/tenant/accounting/drafts", { id: draft.id, action: "post" }, 200, "PATCH")).postedEntryId, posted.postedEntryId);
    assert.equal((await db.query('SELECT COUNT(*) FROM "FinanceJob" WHERE payload->>\'entryId\'=$1', [posted.postedEntryId])).rows[0].count, "1");
    assert.equal((await api("/api/tenant/accounting/reports?from=2026-01-01&to=2026-12-31")).balanceSheet.difference, "0.000000");
    const jobs = await api("/api/tenant/accounting/jobs"); assert.ok(jobs.data.length > 0);
    const retryJob = jobs.data[0]; await db.query('UPDATE "FinanceJob" SET status=\'UNCONFIGURED\' WHERE id=$1', [retryJob.id]);
    await api("/api/tenant/accounting/jobs", { id: retryJob.id });
    await api("/api/tenant/accounting/jobs", { id: retryJob.id }, 409);
    const otherBook = (await api("/api/tenant/accounting/companies")).companies.find(c => c.id === user.companyId).books.find(b => !b.isPrimary);
    await api("/api/tenant/accounting/context", { companyId: user.companyId, bookId: otherBook.id, branchId: user.branchId });
    const mappingInput = { eventType: "HTTP_TEST_" + Date.now(), sourceAccountId: bankAccount.id, targetAccountId: bankAccount.id, validFrom: "2026-01-01", validTo: "2026-12-31", reason: "Explicit per-book mapping acceptance" };
    const mapping = await api("/api/tenant/accounting/mappings", mappingInput, 201);
    await api("/api/tenant/accounting/mappings", mappingInput, 409);
    await api("/api/tenant/accounting/mappings", { ...mappingInput, sourceAccountId: accounts[0].id }, 422);
    assert.ok((await api("/api/tenant/accounting/mappings")).find(m => m.id === mapping.id));
    await api("/api/tenant/accounting/context", { companyId: user.companyId, bookId: user.bookId, branchId: user.branchId });
    assert.ok(!(await api("/api/tenant/accounting/mappings")).find(m => m.id === mapping.id));
    
    const openingInput = { kind: "OPENING", action: "preview", requestKey: "http-opening-"+Date.now(), journalId: journalPayload.journalId, date: "2026-01-01", description: "HTTP opening import", csv: 'code,debit,credit,label\n101000,200,0,"Opening bank, reconciled"\n300000,0,200,Opening equity\n' };
    assert.equal((await api("/api/tenant/accounting/tools", openingInput)).roundedDebit, "200.000000");
    const opening = await api("/api/tenant/accounting/tools", { ...openingInput, action: "create" }, 201);
    assert.equal((await api("/api/tenant/accounting/tools", { ...openingInput, action: "create" }, 201)).id, opening.id);
    await api("/api/tenant/accounting/tools", { ...openingInput, action: "create", description: "Conflicting import" }, 409);
    const allocationInput = { kind: "ALLOCATION", action: "preview", requestKey: "http-allocation-"+Date.now(), journalId: journalPayload.journalId, date: "2026-11-06", description: "HTTP account allocation", sourceAccountId: bankAccount.id, basis: "FIXED", amount: "10.000001", targetDirection: "DEBIT", targets: [{ accountId: workspace.accounts.find(a=>a.code==="500000").id, weight:"33.33333333" }, { accountId: workspace.accounts.find(a=>a.code==="510000").id, weight:"66.66666667" }] };
    const allocationPreview = await api("/api/tenant/accounting/tools", allocationInput); assert.equal(allocationPreview.debit, allocationPreview.credit);
    const allocation = await api("/api/tenant/accounting/tools", { ...allocationInput, action: "create" }, 201); assert.equal(allocation.kind,"ALLOCATION");
    const recurringInput = { requestKey:"http-recurring-"+Date.now(), name:"Month-end recurring acceptance", frequency:"MONTHLY", startDate:"2026-01-31", endDate:"2026-03-31", journal:journalPayload };
    const recurring = await api("/api/tenant/accounting/recurring", recurringInput, 201);
    assert.equal((await api("/api/tenant/accounting/recurring", recurringInput, 201)).id, recurring.id);
    await api("/api/tenant/accounting/recurring", { ...recurringInput, name: "Conflicting schedule" }, 409);
    const queue = require("../src/modules/accounting/job-queue.cjs");
    for(let n=0;n<100;n++){const job=await queue.claimJob(db,orgId);if(!job)break;await queue.processJob(db,job);}
    const generated=(await db.query('SELECT id,status,payload FROM "JournalDraft" WHERE "sourceTemplateId"=$1 ORDER BY payload->>\'date\'',[recurring.id])).rows;
    assert.equal(generated.length,3); assert.deepEqual(generated.map(d=>d.payload.date.slice(0,10)),["2026-01-31","2026-02-28","2026-03-31"]); assert.ok(generated.every(d=>d.status==="DRAFT"));
    await api("/api/tenant/accounting/recurring",{id:recurring.id,isActive:true},409,"PATCH");
    await api("/api/tenant/accounting/drafts",{id:generated[0].id,action:"submit"},200,"PATCH");
    const recurringPreparerCookie=cookie; await api("/api/auth/login",{subdomain,email:reviewer.email,password:"Acceptance-only-2026!"});
    await api("/api/tenant/accounting/drafts",{id:generated[0].id,action:"approve"},200,"PATCH"); cookie=recurringPreparerCookie;
    await api("/api/tenant/accounting/drafts",{id:generated[0].id,action:"post"},200,"PATCH");
    
    const period = await api("/api/tenant/accounting/periods",{action:"create",name:"November close acceptance "+Date.now(),from:"2026-11-01",to:"2026-11-30"},201);
    await api("/api/tenant/accounting/periods",{action:"close",id:period.id},409);
    await api("/api/tenant/accounting/drafts",{id:allocation.id,action:"cancel"},200,"PATCH");
    await api("/api/tenant/accounting/periods",{action:"close",id:period.id});
    const lockedDraft = await api("/api/tenant/accounting/drafts",{...journalPayload,idempotencyKey:"closed-period-"+Date.now()},201);
    await api("/api/tenant/accounting/drafts",{id:lockedDraft.id,action:"submit"},409,"PATCH");
    await api("/api/tenant/accounting/drafts",{id:lockedDraft.id,action:"cancel"},200,"PATCH");
    await api("/api/tenant/accounting/periods",{action:"reopen",id:period.id});
    
    const employee = await api("/api/tenant/hr/employees",{name:"Decimal salary acceptance",email:"salary-"+Date.now()+"@example.invalid",password:"Acceptance-only-2026!",branchId:user.branchId,salary:"9007199254740993.123456",joiningDate:"2026-01-01"},201);
    assert.equal(employee.employee.salary,"9007199254740993.123456");
    const employees=await api("/api/tenant/hr/employees");const stored=employees.employees.find(e=>e.id===employee.employee.id);assert.equal(stored.salary,"9007199254740993.123456");assert.equal(stored.branch.company.functionalCurrency,"GBP");
    if (process.argv.includes("--phase-two")) {
      const withActor = async (email, work) => {
        const prior = cookie;
        await api("/api/auth/login", { subdomain, email, password: "Acceptance-only-2026!" });
        try { return await work(); } finally { cookie = prior; }
      };
      await require("./finance-phase-two-scenarios.cjs").verifyPhaseTwo({
        api, db, user, reviewer, company, primary, branchId, base, subdomain, withActor,
      });
    }
    console.log("PASS: HR salary create/cache/read preserves all decimal digits and returns the branch company currency after precision migration.");
    console.log("PASS: prepared journals block period close; resolving them allows close, closed dates reject submission, and reopening is available through the close workflow.");
    console.log("PASS: opening CSV preview/import and stable retries, exact weighted allocation drafts, month-end recurrence without drift, end-of-schedule control and generated-draft independent approval/posting.");
    console.log("PASS: journal preparation/preview/submission/independent approval/posting, reviewer cannot post, submitted edits rejected, rounded balanced GL, transactional outbox, job retries and book-specific mapping isolation/overlap checks.");
    console.log("PASS: an employee without accounting access can load the expense workspace, submit to a separate approver, and complete posting/reimbursement; company isolation and payment retries verified.");
    console.log("PASS: authenticated company create/setup, two-book selection, signed context, forged book/branch rejection, posting retry/report reconciliation, book isolation, revoked memberships and company-specific permission denial.");
    if (process.argv.includes("--keep-fixture")) { registered = false; console.log("Temporary browser fixture retained:", subdomain, database); }
  } finally {
    if (registered) await master.query('DELETE FROM "Organization" WHERE id=$1 AND name=$2', [orgId, fixtureName]);
    await db.end(); await master.end();
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
