/* eslint-disable @typescript-eslint/no-require-imports -- Standalone route and database acceptance harness. */
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { spawn, spawnSync } = require("node:child_process");
const { applyBranchAccrual } = require("../src/modules/hr/accrual.cjs");
const { Client } = require("pg");
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../prisma/generated/tenant");
const ts = require("typescript");

// Replace the session boundary with verified fixture identities. The route code, permissions,
// company and branch checks, Prisma queries and transactions below are the application code.
const cache = new Map();
const contextByRequest = new WeakMap();
function load(filename) {
  filename = path.resolve(filename);
  if (cache.has(filename)) return cache.get(filename).exports;
  const loaded = { exports: {} };
  cache.set(filename, loaded);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const localRequire = createRequire(filename);
  new Function("require", "module", "exports", compiled)(id => {
    if (id === "@/lib/api-utils") return { withTenantRoute: (request, _options, handler) => handler(contextByRequest.get(request)) };
    if (id.startsWith("@/")) return /\.cjs$/.test(id) ? require(path.resolve("src", id.slice(2))) : load("src/" + id.slice(2) + ".ts");
    if (id.startsWith("./") && fs.existsSync(path.join(path.dirname(filename), id + ".ts"))) return load(path.join(path.dirname(filename), id + ".ts"));
    return localRequire(id);
  }, loaded, loaded.exports);
  return loaded.exports;
}

async function main() {
  const database = "sigma_hr_acceptance_" + Date.now();
  const url = new URL(process.env.MASTER_DATABASE_URL);
  assert.equal(url.hostname, "localhost", "Run the fixture only against local PostgreSQL");
  const control = new Client({ connectionString: url.toString() });
  await control.connect();
  let prisma;
  try {
    await control.query('CREATE DATABASE "' + database + '"');
    url.pathname = "/" + database;
    const db = new Client({ connectionString: url.toString() });
    await db.connect();
    try {
      assert.equal((await db.query("SELECT current_database() AS name")).rows[0].name, database);
      const root = "prisma/migrations/tenant";
      const migrations = fs.readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
      for (const migration of migrations) {
        const isCalendar = migration === "20261210020000_hr_calendar_accrual";
        if (isCalendar) {
          await db.query(`
            INSERT INTO "Organization" (id,name,subdomain,currency,"updatedAt") VALUES ('legacy-hr','Legacy HR','legacyhr','GBP',NOW());
            INSERT INTO "Company" (id,"organizationId",code,name,"functionalCurrency","reportingCurrency","updatedAt")
              VALUES ('legacy-company','legacy-hr','LEGACY','Legacy company','GBP','GBP',NOW());
            INSERT INTO "Branch" (id,"organizationId","companyId",name,"updatedAt")
              VALUES ('legacy-branch','legacy-hr','legacy-company','Legacy branch',NOW());
            INSERT INTO "Role" (id,"organizationId",name) VALUES ('legacy-role','legacy-hr','Employee');
            INSERT INTO "User" (id,"organizationId","branchId","roleId",name,email,"passwordHash","updatedAt")
              VALUES ('legacy-user','legacy-hr','legacy-branch','legacy-role','Legacy employee','legacy@example.invalid','fixture',NOW());
            INSERT INTO "EmployeeProfile" (id,"organizationId","branchId","userId",salary,"joiningDate","updatedAt")
              VALUES ('legacy-employee','legacy-hr','legacy-branch','legacy-user',0,'2024-01-01',NOW());
            INSERT INTO "LeaveRequest" (id,"organizationId","branchId","employeeId",type,"startDate","endDate","totalDays",status,"updatedAt")
              VALUES ('legacy-request','legacy-hr','legacy-branch','legacy-employee','ANNUAL','2025-01-10','2025-01-12',3,'APPROVED',NOW());
            INSERT INTO "Holiday" (id,"organizationId","branchId",name,date,"updatedAt")
              VALUES ('legacy-holiday','legacy-hr','legacy-branch','Legacy closure','2025-12-25',NOW());
          `);
        }
        await db.query("BEGIN");
        try {
          await db.query(fs.readFileSync(path.join(root, migration, "migration.sql"), "utf8"));
          if (isCalendar) {
            assert.deepEqual((await db.query('SELECT "totalDays","workDates" FROM "LeaveRequest" WHERE id=$1', ["legacy-request"])).rows, [{ totalDays: 3, workDates: null }]);
            assert.deepEqual((await db.query('SELECT name,"archivedAt" FROM "Holiday" WHERE id=$1', ["legacy-holiday"])).rows, [{ name: "Legacy closure", archivedAt: null }]);
          }
          await db.query("COMMIT");
        } catch (error) { await db.query("ROLLBACK"); throw error; }
      }
    } finally { await db.end(); }
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString(), max: 6 }) });
    const organization = await prisma.organization.create({ data: { name: "HR acceptance", subdomain: database, currency: "GBP" } });
    const organizationId = organization.id;
    const company = await prisma.company.create({ data: { organizationId, code: "GB", name: "First company", timezone: "Europe/London", functionalCurrency: "GBP", reportingCurrency: "GBP", isDefault: true } });
    const other = await prisma.company.create({ data: { organizationId, code: "PK", name: "Second company", timezone: "Asia/Karachi", functionalCurrency: "PKR", reportingCurrency: "PKR" } });
    const branch = await prisma.branch.create({ data: { organizationId, companyId: company.id, name: "London", isHeadOffice: true } });
    const sibling = await prisma.branch.create({ data: { organizationId, companyId: company.id, name: "Manchester" } });
    const foreign = await prisma.branch.create({ data: { organizationId, companyId: other.id, name: "Karachi", isHeadOffice: true } });
    const scope = { organizationId, branchId: branch.id };
    const roles = {};
    for (const [name, permissions] of [
      ["Admin", { "*": true }], ["HR", { "hr.leave.manage": true, "hr.attendance.manage": true }],
      ["Employee", { "hr.leave.view": true, "hr.attendance.view": true }],
    ]) roles[name] = await prisma.role.create({ data: { organizationId, name, permissions } });
    const department = await prisma.department.create({ data: { ...scope, name: "Operations" } });
    async function actor(name, role, location = branch, legalCompany = company) {
      const user = await prisma.user.create({ data: { organizationId, branchId: location.id, roleId: roles[role].id,
        name, email: name.toLowerCase() + "@example.invalid", passwordHash: "Fixture only",
        companyMemberships: { create: { organizationId, companyId: legalCompany.id } } } });
      const employee = await prisma.employeeProfile.create({ data: { organizationId, branchId: location.id,
        userId: user.id, salary: "0", joiningDate: new Date("2025-01-01"), ...(location.id === branch.id ? { departmentId: department.id } : {}) } });
      const session = { userId: user.id, branchId: location.id, companyId: legalCompany.id };
      const currentUser = { id: user.id, branchId: location.id, roleName: role, permissions: roles[role].permissions };
      return { user, employee, session, currentUser };
    }
    const hr = await actor("HR", "HR");
    const employee = await actor("Employee", "Employee");
    const approver = await actor("Reviewer", "Employee");
    const final = await actor("Final", "Employee");
    const sameCompany = await actor("Sibling", "HR", sibling);
    const otherCompany = await actor("Other", "HR", foreign, other);
    const admin = await actor("Admin", "Admin");
    const paths = {
      leave: "leaves/route.ts", action: "leaves/[id]/route.ts", entitlement: "leaves/entitlements/route.ts",
      workflow: "leave-workflows/route.ts", attendance: "attendance/route.ts",
      calendar: "work-calendar/route.ts", accrual: "leave-accrual/route.ts",
    };
    async function call(person, route, method = "GET", body, expected, detail = "") {
      const request = new Request("http://localhost/" + route + (detail.startsWith("?") ? detail : ""), {
        method, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      contextByRequest.set(request, { tenantPrisma: prisma, orgId: organizationId, org: { activeModules: ["hr"] },
        session: person.session, currentUser: person.currentUser });
      const response = await load("src/app/api/tenant/hr/" + paths[route])[method](request, { params: Promise.resolve({ id: detail }) });
      const result = await response.json();
      if (expected !== undefined) assert.equal(response.status, expected, JSON.stringify(result));
      return { ...result, httpStatus: response.status };
    }
    const annual = { employeeId: employee.employee.id, type: "ANNUAL", startDate: "2026-12-19", endDate: "2026-12-19", reason: "Annual leave" };
    await call(employee, "leave", "POST", annual, 409);
    await call(employee, "entitlement", "GET", undefined, 403);
    const entitlement = { employeeId: employee.employee.id, type: "ANNUAL", year: 2026, allocated: 1, carryForward: 0 };
    await call(hr, "entitlement", "POST", entitlement, 200);
    await call(otherCompany, "entitlement", "POST", entitlement, 404);
    await call(sameCompany, "entitlement", "POST", entitlement, 404);
    const workflow = { departmentId: department.id, approverIds: [employee.user.id, approver.user.id, final.user.id] };
    await call(hr, "workflow", "POST", workflow, 200);
    const invalid = await call(hr, "workflow", "POST", { ...workflow, approverIds: [sameCompany.user.id] }, 400);
    assert.match(invalid.error, /this branch/);
    const concurrent = await Promise.all([call(employee, "leave", "POST", annual),
      call(employee, "leave", "POST", { ...annual, startDate: "2026-12-20", endDate: "2026-12-20" })]);
    assert.deepEqual(concurrent.map(r => r.httpStatus).sort(), [201, 409]);
    const leave = concurrent.find(r => r.leave).leave;
    assert.equal((await call(employee, "leave", "GET", undefined, 200, "?year=2026")).balances[0].available, 0);
    await call(employee, "action", "PATCH", { action: "APPROVE" }, 403, leave.id);
    await call(otherCompany, "action", "PATCH", { action: "REJECT" }, 404, leave.id);
    await call(hr, "workflow", "POST", { ...workflow, approverIds: [final.user.id] }, 409);
    assert.equal((await call(approver, "leave", "GET", undefined, 200)).leaves[0].canAct, true);
    assert.equal((await call(final, "leave", "GET", undefined, 200)).leaves.length, 0);
    assert.equal((await call(approver, "action", "PATCH", { action: "APPROVE", expectedStep: 1 }, 200, leave.id)).status, "PENDING");
    const approvals = await Promise.all([call(final, "action", "PATCH", { action: "APPROVE", expectedStep: 2 }, undefined, leave.id),
      call(final, "action", "PATCH", { action: "APPROVE", expectedStep: 2 }, undefined, leave.id)]);
    assert.deepEqual(approvals.map(r => r.httpStatus).sort(), [200, 404]);
    const mine = await call(employee, "leave", "GET", undefined, 200, "?year=2026");
    assert.equal(mine.leaves[0].status, "APPROVED");
    assert.equal(mine.balances[0].used, 1);
    const free = { ...annual, type: "UNPAID", startDate: "2026-12-28", isHalfDay: true, halfDayPeriod: "MORNING" };
    const morning = await call(employee, "leave", "POST", free, 201);
    await call(employee, "leave", "POST", free, 409);
    await call(employee, "leave", "POST", { ...free, halfDayPeriod: "AFTERNOON" }, 201);
    await call(employee, "action", "PATCH", { action: "CANCEL" }, 200, morning.leave.id);
    assert.equal((await call(employee, "leave", "GET", undefined, 200)).leaves.find(item => item.id === morning.leave.id).status, "CANCELLED");

    const attendance = { employeeId: employee.employee.id, date: "2026-12-10", checkIn: "22:00", checkOut: "06:00", overnight: true };
    await call(employee, "attendance", "POST", attendance, 403);
    await call(sameCompany, "attendance", "POST", attendance, 404);
    const saved = await call(hr, "attendance", "POST", attendance, 201);
    assert.equal(saved.attendance.hoursWorked, 8);
    assert.equal(saved.attendance.checkOut, "2026-12-11T06:00:00.000Z");
    await call(hr, "attendance", "POST", { ...attendance, expectedUpdatedAt: null }, 409);
    assert.equal((await call(employee, "attendance", "GET", undefined, 200, "?date=2026-12-10")).attendances.length, 1);
    assert.equal((await call(approver, "attendance", "GET", undefined, 200, "?date=2026-12-10")).attendances.length, 0);
    assert.equal((await call(otherCompany, "attendance", "GET", undefined, 200, "?date=2026-12-10")).attendances.length, 0);
    await call(hr, "attendance", "POST", { ...attendance, expectedUpdatedAt: "stale" }, 409);
    await call(hr, "attendance", "POST", { ...attendance, expectedUpdatedAt: saved.attendance.updatedAt, checkOut: "07:00" }, 201);
    assert.equal(await prisma.auditLog.count({ where: { ...scope, entityType: "Attendance", entityId: saved.attendance.id } }), 2);
    assert.equal(await prisma.auditLog.count({ where: { ...scope, entityType: "LeaveRequest", entityId: leave.id, action: "APPROVE" } }), 2);
    await call({ ...admin, session: { ...admin.session, branchId: foreign.id } }, "attendance", "GET", undefined, 403);
    const schedule = { action: "schedule", effectiveFrom: "2026-12-21", weekdays: [1, 2, 3, 4, 5] };
    await call(employee, "calendar", "POST", schedule, 403);
    await call(hr, "calendar", "POST", { ...schedule, weekdays: [1, 1] }, 400);
    await call(hr, "calendar", "POST", schedule, 201);
    const holiday = (await call(hr, "calendar", "POST", { action: "holiday", name: "Annual closure", date: "2026-12-25", isRecurring: true }, 201)).holiday;
    await call(otherCompany, "calendar", "POST", { action: "archive-holiday", id: holiday.id }, 404);
    const nextYear = (await call(hr, "calendar", "GET", undefined, 200, "?year=2027")).observed;
    assert.deepEqual(nextYear, [{ date: "2027-12-25", names: ["Annual closure"] }]);
    assert.deepEqual((await call(employee, "attendance", "GET", undefined, 200, "?date=2026-12-25")).day, {
      scheduled: true, working: false, holidays: ["Annual closure"],
    });
    await call(employee, "leave", "POST", { ...annual, type: "UNPAID", startDate: "2026-12-25", endDate: "2026-12-27" }, 422);
    const calendarRequest = (await call(employee, "leave", "POST", { ...annual,
      type: "UNPAID", startDate: "2026-12-24", endDate: "2026-12-27" }, 201)).leave;
    assert.deepEqual(calendarRequest.workDates, ["2026-12-24"]);
    await call(hr, "calendar", "POST", { action: "archive-holiday", id: holiday.id }, 200);
    assert.deepEqual((await prisma.leaveRequest.findUniqueOrThrow({ where: { id: calendarRequest.id } })).workDates, ["2026-12-24"]);
    await call(employee, "action", "PATCH", { action: "CANCEL" }, 200, calendarRequest.id);

    const companyYear = new Date().getUTCFullYear();
    const configure = { action: "policy", type: "SICK", frequency: "MONTHLY", effectiveYear: companyYear, annualDays: "10", carryForwardMax: "1" };
    await call(employee, "accrual", "POST", configure, 403);
    const policy = (await call(hr, "accrual", "POST", configure, 200)).policy;
    const fixedDay = companyYear + "-08-15";
    const overlapRuns = await Promise.all([applyBranchAccrual(prisma, scope, company, fixedDay), applyBranchAccrual(prisma, scope, company, fixedDay)]);
    assert.equal(overlapRuns.reduce((sum, run) => sum + run.grants, 0), 40);
    const balance = await prisma.leaveBalance.findFirstOrThrow({ where: { ...scope, employeeId: employee.employee.id, year: companyYear,
      policy: { leaveType: "SICK" } } });
    assert.equal(balance.allocated, 6.67);
    assert.equal(await prisma.hrLeaveAccrualGrant.count({ where: { policyId: policy.id } }), 40);
    await call(hr, "accrual", "POST", { ...configure, annualDays: "11" }, 409);
    assert.equal(await prisma.leaveBalance.count({ where: { employeeId: otherCompany.employee.id } }), 0);
    await assert.rejects(prisma.hrLeaveAccrualGrant.create({ data: {
      ...scope, employeeId: employee.employee.id, leaveType: "SICK", policyId: policy.id,
      balanceId: balance.id, periodStart: new Date(companyYear + "-01-01"), days: "0", carryForward: "0",
    } }), { code: "P2002" });
    await call(hr, "entitlement", "POST", { employeeId: employee.employee.id, type: "SICK", year: companyYear, allocated: 7, carryForward: 0 }, 200);
    await call(hr, "entitlement", "POST", { employeeId: employee.employee.id, type: "SICK", year: companyYear, allocated: 6.5, carryForward: 0 }, 409);
    const nextDay = String(companyYear + 1) + "-01-02";
    const newYear = await applyBranchAccrual(prisma, scope, company, nextDay);
    assert.ok(newYear.grants > 0);
    const carried = await prisma.leaveBalance.findFirstOrThrow({ where: { ...scope, employeeId: employee.employee.id, year: companyYear + 1, policy: { leaveType: "SICK" } } });
    assert.equal(carried.carryForward, 1);
    assert.equal(carried.allocated, 0.83);
    assert.equal((await applyBranchAccrual(prisma, scope, company, nextDay)).grants, 0);

    if (process.argv.includes("--browser")) {
      await browserAcceptance(control, url, database, organization, { hr, employee, approver, final, department });
    }
    await prisma.companyMembership.update({ where: { companyId_userId: { companyId: company.id, userId: employee.user.id } }, data: { isActive: false } });
    await call(employee, "leave", "GET", undefined, 403);
    console.log("PASS in " + database + ": migration replay, schedules, recurring holidays, snapshot stability, concurrent and repeat accrual, rounding, rollover, existing leave/attendance, isolation and revoked membership.");
  } finally {
    await prisma?.$disconnect();
    await control.end();
  }
}

async function browserAcceptance(control, tenantUrl, database, organization, fixture) {
  const { chromium } = require(require.resolve("playwright", { paths: [process.env.HR_BROWSER_TOOLS ?? process.cwd()] }));
  const { SignJWT } = await import("jose");
  const masterName = database + "_master";
  await control.query('CREATE DATABASE "' + masterName + '"');
  const masterUrl = new URL(tenantUrl);
  masterUrl.pathname = "/" + masterName;
  const master = new Client({ connectionString: masterUrl.toString() });
  await master.connect();
  const subdomain = "hracceptance";
  try {
    const root = "prisma/migrations/master";
    for (const entry of fs.readdirSync(root, { withFileTypes: true }).filter(item => item.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      await master.query(fs.readFileSync(path.join(root, entry.name, "migration.sql"), "utf8"));
    }
    await master.query('INSERT INTO "Organization" (id,name,subdomain,"dbUrl","activeModules",status,"provisionStatus","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,\'ACTIVE\',\'READY\',NOW(),NOW())',
      [organization.id, "HR browser acceptance", subdomain, tenantUrl.toString(), JSON.stringify(["hr", "leave"])]);
  } finally { await master.end(); }

  const port = "3165";
  const base = "http://" + subdomain + ".localhost:" + port;
  const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", port, "-H", "127.0.0.1"], {
    cwd: process.env.HR_BROWSER_APP_ROOT ?? process.cwd(), env: { ...process.env, MASTER_DATABASE_URL: masterUrl.toString() },
    stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
  });
  let output = "", browser;
  server.stdout.on("data", data => { output += data.toString(); });
  server.stderr.on("data", data => { output += data.toString(); });
  const expect = async (selector, description) => {
    try { await selector.waitFor({ state: "visible", timeout: 8000 }); }
    catch (error) { throw new Error(description, { cause: error }); }
  };
  try {
    for (let attempts = 0; !output.includes("Ready in"); attempts++) {
      if (attempts >= 50 || server.exitCode !== null) throw Error("Isolated app did not start: " + output);
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal((await fetch("http://127.0.0.1:" + port + "/", { redirect: "manual" })).status < 500, true, output);
    browser = await chromium.launch({
      ...(process.platform === "win32" ? { channel: "msedge" } : {}), headless: true,
      args: ["--no-proxy-server", "--host-resolver-rules=MAP " + subdomain + ".localhost 127.0.0.1"],
    });
    const errors = [];
    const { hr, employee, approver, final } = fixture;
    async function pageFor(actor) {
      const secret = process.env.TENANT_SESSION_SECRET ?? (process.env.SESSION_SECRET ? process.env.SESSION_SECRET + ":tenant" : "sigma-tenant-fallback-secret-min-32-chars");
      const token = await new SignJWT({
        ...actor.session, organizationId: organization.id, email: actor.user.email, name: actor.user.name,
        roleId: actor.user.roleId, roleName: actor.currentUser.roleName, permissions: actor.currentUser.permissions,
      }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(new TextEncoder().encode(secret));
      const context = await browser.newContext({ timezoneId: "America/Los_Angeles" });
      await context.addCookies([{ name: "sigma_tenant_session", value: token, domain: subdomain + ".localhost", path: "/", httpOnly: true }]);
      const page = await context.newPage();
      page.on("pageerror", error => errors.push(error.message));
      return page;
    }
    const manager = await pageFor(hr);
    await manager.goto(base + "/hr/settings");
    await expect(manager.getByRole("heading", { name: "Leave entitlements" }), "Entitlement screen did not load");
    const settings = manager.getByRole("button", { name: "Save entitlement" });
    await manager.getByRole("combobox", { name: /^Employee:/ }).click();
    await manager.getByRole("option", { name: "Employee", exact: true }).click();
    const year = manager.getByRole("spinbutton", { name: "Entitlement year" });
    await year.fill("2026");
    await manager.getByRole("spinbutton", { name: "Allocated days" }).fill("3");
    await settings.click();
    await expect(manager.getByText("Entitlement saved.", { exact: true }), "Entitlement did not save through the screen");
    const calendar = manager.getByRole("region", { name: "Working days and holidays" });
    await calendar.getByLabel("Schedule effective from").fill("2026-12-22");
    await calendar.getByRole("button", { name: "Save working schedule" }).click();
    await expect(calendar.getByText("Working schedule saved."), "Working schedule did not save through the screen");
    await calendar.getByLabel("Holiday name").fill("Browser year-end closure");
    await calendar.getByLabel("Holiday date").fill("2026-12-31");
    await calendar.getByLabel("Repeat every year on this date").check();
    await calendar.getByRole("button", { name: "Add holiday", exact: true }).click();
    await expect(calendar.getByText("Holiday added.", { exact: true }), "Holiday did not save through the screen");

    const accrual = manager.getByRole("region", { name: "Automatic leave accrual" });
    await accrual.getByRole("combobox", { name: /^Accrual leave type:/ }).click();
    await manager.getByRole("option", { name: "casual", exact: true }).click();
    await accrual.getByLabel("Annual accrual days").fill("12");
    await accrual.getByRole("button", { name: "Save accrual policy" }).click();
    await expect(accrual.getByText("Accrual policy saved.", { exact: true }), "Accrual policy did not save through the screen");
    const workerResult = spawnSync(process.execPath, ["scripts/hr-accrual-worker.cjs", "--once"], {
      env: { ...process.env, MASTER_DATABASE_URL: masterUrl.toString() }, encoding: "utf8", timeout: 30_000, windowsHide: true,
    });
    assert.equal(workerResult.status, 0, workerResult.stderr);
    assert.ok(workerResult.stdout.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)).some(run => run.grants > 0));
    await manager.reload();
    await expect(accrual.getByRole("cell", { name: "casual", exact: true }).first(), "Automatic worker's grants were not visible");
    await accrual.getByRole("button", { name: "Run due accrual now" }).click();
    await expect(accrual.getByText(/Accrual finished\. 0 periods granted/), "Manual retry created duplicate grants");

    const requester = await pageFor(employee);
    await requester.goto(base + "/hr/leaves");
    await expect(requester.getByRole("link", { name: "Attendance", exact: true }), "Attendance should be in the self-service sidebar");
    await requester.getByRole("button", { name: "Request leave", exact: true }).click();
    await requester.getByLabel("Start date", { exact: true }).fill("2026-12-30");
    await requester.getByLabel("End date", { exact: true }).fill("2026-12-31");
    await requester.getByLabel("Reason", { exact: true }).fill("Browser acceptance");
    await requester.getByRole("button", { name: "Submit request" }).click();
    await expect(requester.getByText("Leave request submitted.", { exact: true }), "Leave request did not submit through the screen");
    const submitted = requester.getByRole("row").filter({ hasText: "Browser acceptance" });
    await expect(submitted.getByRole("cell", { name: "1", exact: true }), "Leave should charge one working day across the holiday");

    for (const reviewer of [approver, final]) {
      const reviewPage = await pageFor(reviewer);
      await reviewPage.goto(base + "/hr/leaves");
      const row = reviewPage.getByRole("row").filter({ hasText: "Browser acceptance" });
      await row.getByRole("button", { name: "Approve", exact: true }).click();
      const message = reviewer === approver ? "Approval recorded. The request moved to the next reviewer." : "Leave approved.";
      await expect(reviewPage.getByText(message, { exact: true }), "Reviewer could not advance the request");
    }
    await requester.reload();
    await expect(requester.getByRole("row").filter({ hasText: "Browser acceptance" }).getByText("approved", { exact: true }), "Employee did not see the final approval");

    await manager.goto(base + "/hr/attendance");
    await manager.getByLabel("Attendance date", { exact: true }).fill("2026-12-31");
    await expect(manager.getByText(/Non-working day · Browser year-end closure/), "Attendance did not show the holiday");
    await manager.getByRole("button", { name: "Log attendance", exact: true }).click();
    await manager.getByRole("combobox", { name: /^Employee:/ }).click();
    await manager.getByRole("option", { name: "Employee", exact: true }).click();
    await manager.getByLabel("Work date").fill("2026-12-14");
    await manager.getByLabel("Check-in time").fill("22:00");
    await manager.getByLabel("Check-out time").fill("06:00");
    await manager.getByLabel("Check-out is the following day").check();
    await manager.getByRole("button", { name: "Save attendance", exact: true }).click();
    await expect(manager.getByText("Attendance saved.", { exact: true }), "Overnight attendance did not save through the screen");
    await expect(manager.getByRole("cell", { name: "06:00", exact: true }), "Attendance did not render in company time");
    await manager.getByRole("button", { name: "Correct", exact: true }).click();
    await manager.getByLabel("Check-out time").fill("07:00");
    await manager.getByRole("button", { name: "Save attendance", exact: true }).click();
    await expect(manager.getByRole("cell", { name: "07:00", exact: true }), "Attendance correction did not render");
    assert.deepEqual(errors, []);
    console.log("Browser PASS: schedule and holiday setup, accrual policy and worker, idempotent rerun, holiday-aware leave, sequential approval, and attendance. Isolated control database: " + masterName);
  } catch (error) {
    console.error("Isolated app output:", output);
    throw error;
  } finally {
    await browser?.close();
    server.kill();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
