/* eslint-disable @typescript-eslint/no-require-imports -- Isolated browser and database acceptance harness. */
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");
const { PrismaPg } = require("@prisma/adapter-pg");
const appRoot = process.env.ERP_UI_APP_ROOT ?? process.cwd();
const toolsRoot = process.env.ERP_UI_TOOLS ?? process.cwd();
const { PrismaClient } = require(path.join(appRoot, "prisma/generated/tenant"));
const { chromium } = require(require.resolve("playwright", { paths: [toolsRoot] }));
const AxeBuilder = require(require.resolve("@axe-core/playwright", { paths: [toolsRoot] })).default;
const port = process.env.ERP_UI_PORT ?? "3112";
const subdomain = "uinavigation";
const base = `http://${subdomain}.localhost:${port}`;
const screenshots = process.env.ERP_UI_SCREENSHOTS ?? path.join(process.cwd(), "docs/screenshots/navigation");
async function main() {
  const { SignJWT } = await import("jose");
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL }); await master.connect();
  const fingerprint = async () => crypto.createHash("sha256").update(JSON.stringify((await master.query('SELECT * FROM "SuperAdmin" ORDER BY id')).rows)).digest("hex");
  const before = await fingerprint();
  let prisma, browser, orgId, registered = false, dbName;
  try {
    dbName = "sigma_ui_navigation_" + Date.now();
    assert.match(dbName, /^sigma_ui_navigation_[0-9]+$/);
    assert.equal((await master.query('SELECT id FROM "Organization" WHERE subdomain=$1', [subdomain])).rowCount, 0, "Inspect existing UI fixture registration before retrying");
    await master.query('CREATE DATABASE "' + dbName + '"');
    const connectionUrl = new URL(process.env.MASTER_DATABASE_URL); connectionUrl.pathname = "/" + dbName;
    const sql = new Client({ connectionString: connectionUrl.toString() }); await sql.connect();
    try { for (const dir of fs.readdirSync(path.join(appRoot, "prisma/migrations/tenant"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) await sql.query(fs.readFileSync(path.join(appRoot, "prisma/migrations/tenant", dir, "migration.sql"), "utf8")); } finally { await sql.end(); }
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: connectionUrl.toString() }) });
    const org = await prisma.organization.create({ data: { name: "UI Acceptance", subdomain, currency: "GBP" } }); orgId = org.id;
    async function company(code, name, currency, isDefault) {
      const c = await prisma.company.create({ data: { organizationId: org.id, code, name, countryCode: code === "ALPHA" ? "GB" : "US", functionalCurrency: currency, reportingCurrency: currency, isDefault, books: { create: [{ organizationId: org.id, code: "IFRS", name: "IFRS book", basis: "IFRS", isPrimary: true }, { organizationId: org.id, code: "US_GAAP", name: "US GAAP book", basis: "US_GAAP" }] } }, include: { books: true } });
      const branch = await prisma.branch.create({ data: { organizationId: org.id, companyId: c.id, name: "Head Office", isHeadOffice: true } });
      await prisma.accountingSettings.create({ data: { organizationId: org.id, companyId: c.id, baseCurrency: currency, countryCode: code === "ALPHA" ? "GB" : "US", localizationPack: "generic-v1" } });
      return { ...c, branch, book: c.books.find(b => b.isPrimary) };
    }
    const a = await company("ALPHA", "Alpha Company", "GBP", true), b = await company("BETA", "Beta Company", "USD", false);
    await prisma.branch.createMany({ data: Array.from({ length: 10 }, (_, i) => ({ organizationId: org.id, companyId: a.id, name: "Regional " + String(i + 1).padStart(2, "0") })) });
    const adminRole = await prisma.role.create({ data: { organizationId: org.id, name: "Admin", permissions: { "*": true } } });
    const employeeRole = await prisma.role.create({ data: { organizationId: org.id, name: "Employee", permissions: { "hr.employees.view": true } } });
    const financeRole = await prisma.role.create({ data: { organizationId: org.id, name: "Accountant", permissions: { "accounting.view": true } } });
    async function user(name, role, c, memberships = [c]) { return prisma.user.create({ data: { organizationId: org.id, branchId: c.branch.id, name, email: name.replaceAll(" ", "").toLowerCase() + "@example.invalid", passwordHash: "NOT_A_LOGIN_CREDENTIAL", roleId: role.id, companyMemberships: { create: memberships.map(m => ({ organizationId: org.id, companyId: m.id })) } } }); }
    const admin = await user("Navigation Admin", adminRole, a, [a, b]), employee = await user("Alpha Employee", employeeRole, a), other = await user("Beta Employee", employeeRole, b), accountant = await user("Navigation Accountant", financeRole, a);
    const alphaProfile = await prisma.employeeProfile.create({ data: { organizationId: org.id, branchId: a.branch.id, userId: employee.id, salary: "1000", joiningDate: new Date("2026-01-01") } });
    const betaProfile = await prisma.employeeProfile.create({ data: { organizationId: org.id, branchId: b.branch.id, userId: other.id, salary: "1000", joiningDate: new Date("2026-01-01") } });
    async function seedJournal(c, label) {
      const cash = await prisma.account.create({ data: { organizationId: org.id, companyId: c.id, code: "101000", name: "Bank", type: "ASSET" } });
      const equity = await prisma.account.create({ data: { organizationId: org.id, companyId: c.id, code: "300000", name: "Equity", type: "EQUITY" } });
      const journal = await prisma.accountingJournal.create({ data: { organizationId: org.id, companyId: c.id, code: "MISC", name: "Miscellaneous", type: "MISCELLANEOUS" } });
      const entry = await prisma.journalEntry.create({ data: { organizationId: org.id, companyId: c.id, branchId: c.branch.id, bookId: c.book.id, journalId: journal.id, date: new Date("2026-01-01"), entryNumber: label, description: label, status: "DRAFT", journalItems: { create: [{ organizationId: org.id, branchId: c.branch.id, accountId: cash.id, currency: c.functionalCurrency, debit: "10", credit: "0" }, { organizationId: org.id, branchId: c.branch.id, accountId: equity.id, currency: c.functionalCurrency, debit: "0", credit: "10" }] } } });
      await prisma.journalEntry.update({ where: { id: entry.id }, data: { status: "POSTED", postedAt: new Date() } });
    }
    await seedJournal(a, "Alpha Journal"); await seedJournal(b, "Beta Journal");
    await prisma.expenseReport.create({ data: { organizationId: org.id, branchId: a.branch.id, employeeUserId: employee.id, responsibleId: admin.id, title: "Alpha Travel", currency: "GBP", totalAmount: "25" } });
    await prisma.expenseReport.create({ data: { organizationId: org.id, branchId: b.branch.id, employeeUserId: other.id, title: "Beta Travel", currency: "USD", totalAmount: "25" } });
    await master.query('INSERT INTO "Organization" (id,name,subdomain,"dbUrl","activeModules","maxBranches",status,"provisionStatus","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,20,\'ACTIVE\',\'READY\',NOW(),NOW())', [org.id, "Temporary UI navigation acceptance", subdomain, connectionUrl.toString(), JSON.stringify(["hr", "accounting", "expenses"])]); registered = true;
    const secret = process.env.TENANT_SESSION_SECRET ?? (process.env.SESSION_SECRET ? process.env.SESSION_SECRET + ":tenant" : "sigma-tenant-fallback-secret-min-32-chars");
    async function token(u, role, c, bookId = c.book.id) { return new SignJWT({ userId: u.id, name: u.name, email: u.email, organizationId: org.id, branchId: c.branch.id, companyId: c.id, bookId, roleId: role.id, roleName: role.name, permissions: role.permissions }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("15m").sign(new TextEncoder().encode(secret)); }
    const adminToken = await token(admin, adminRole, a), employeeToken = await token(employee, employeeRole, a), financeToken = await token(accountant, financeRole, a);
    async function api(route, jwt = adminToken, body, expected = 200) {
      const url = new URL(`http://localhost:${port}` + route); url.searchParams.set("subdomain", subdomain);
      const response = await fetch(url, { method: body ? "POST" : "GET", headers: { Cookie: "sigma_tenant_session=" + jwt, Origin: `http://localhost:${port}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) });
      const result = await response.json(); assert.equal(response.status, expected, route + ": " + JSON.stringify(result)); return result;
    }
    const workspace = await api("/api/tenant/workspace"); assert.equal(workspace.companyId, a.id); assert.ok(!JSON.stringify(workspace).includes("dbUrl"));
    const employeeWorkspace = await api("/api/tenant/workspace", employeeToken); assert.ok(!employeeWorkspace.navigation.some(n => n.group === "Finance"));
    assert.ok(!(await api("/api/tenant/workspace/search?q=Beta")).results.length);
    assert.ok((await api("/api/tenant/workspace/search?q=Alpha")).results.length >= 3);
    assert.ok(!(await api("/api/tenant/workspace/search?q=Alpha", financeToken)).results.some(r => r.kind === "employee"));
    await api(`/api/tenant/workspace/records?kind=employee&id=${betaProfile.id}`, adminToken, undefined, 404);
    await api(`/api/tenant/workspace/records?kind=employee&id=${alphaProfile.id}`, financeToken, undefined, 404);
    await api("/api/tenant/workspace/context", employeeToken, { companyId: b.id, branchId: b.branch.id }, 403);
    await api("/api/tenant/workspace/context", adminToken, { companyId: a.id, branchId: b.branch.id, bookId: a.book.id }, 403);
    await api("/api/tenant/workspace/context", adminToken, { companyId: a.id, branchId: a.branch.id, bookId: b.book.id }, 403);
    await prisma.companyMembership.update({ where: { companyId_userId: { companyId: a.id, userId: accountant.id } }, data: { isActive: false } });
    await api("/api/tenant/workspace", financeToken, undefined, 403);
    console.log("PASS: fresh authorization, company/book/branch isolation, role-filtered navigation/search/detail reads, forged selections and revoked memberships.");
    browser = await chromium.launch(process.platform === "win32" ? { channel: "msedge", headless: true } : { headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: "sigma_tenant_session", value: adminToken, domain: `${subdomain}.localhost`, path: "/", httpOnly: true, sameSite: "Lax" }]);
    const page = await context.newPage(), errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "/dashboard"); await page.getByRole("navigation", { name: "Application navigation", exact: true }).waitFor();
    assert.equal(await page.locator("h1:visible").count(), 1);
    assert.ok(await page.getByRole("button", { name: /^Switch workspace:/ }).isVisible());
    await page.getByRole("button", { name: "Collapse sidebar", exact: true }).click(); assert.ok(await page.locator(".erp-sidebar-collapsed").count());
    await page.reload(); await page.getByRole("button", { name: "Expand sidebar", exact: true }).waitFor(); await page.getByRole("button", { name: "Expand sidebar", exact: true }).click();
    await page.getByRole("button", { name: "Pin current page" }).click(); assert.ok(await page.locator(".erp-sidebar .erp-favorites").isVisible());
    await page.keyboard.press("Control+k"); await page.getByRole("combobox", { name: "Search modules and records" }).fill("Alpha Employee");
    await page.getByRole("option", { name: /Alpha Employee/ }).click(); await page.getByRole("dialog", { name: "Alpha Employee" }).waitFor();
    assert.ok(page.url().includes("recordId=")); await page.getByRole("button", { name: "Close record details" }).click();
    await page.getByRole("button", { name: /^Switch workspace:/ }).click();
    await page.getByRole("combobox", { name: /^Branch:/ }).click();
    await page.getByRole("textbox", { name: "Filter Branch options", exact: true }).fill("Regional 09");
    await page.getByRole("option", { name: "Regional 09", exact: true }).click();
    const companyDropdown = page.getByRole("combobox", { name: /^Company:/ });
    await companyDropdown.click(); await page.getByRole("option", { name: "Beta Company", exact: true }).click();
    assert.ok(await companyDropdown.innerText().then(text => text.includes("Beta Company")), "Custom dropdown did not update its controlled value");
    const bookDropdown = page.getByRole("combobox", { name: /^Accounting book:/ });
    await bookDropdown.focus(); await page.keyboard.press("ArrowDown"); await page.keyboard.press("End"); await page.keyboard.press("Enter");
    assert.ok((await bookDropdown.innerText()).includes("US GAAP"), "Keyboard selection failed");
    await page.getByRole("button", { name: "Use workspace", exact: true }).click();
    await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: /^Switch workspace:/ }).waitFor();
    await page.waitForFunction(() => document.querySelector(".erp-workspace-trigger")?.textContent?.includes("Beta Company"));
    assert.ok(!(await page.evaluate(async () => (await fetch("/api/tenant/workspace/search?q=Alpha")).json())).results.length);
    await page.getByRole("combobox", { name: /^Appearance:/ }).click(); await page.getByRole("option", { name: "Dark", exact: true }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
    fs.mkdirSync(screenshots, { recursive: true }); await page.screenshot({ path: path.join(screenshots, "desktop-dark.png"), fullPage: true });
    await page.getByRole("combobox", { name: /^Appearance:/ }).click(); await page.getByRole("option", { name: "Light", exact: true }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
    await page.screenshot({ path: path.join(screenshots, "desktop-light.png"), fullPage: true });
    const accessibility = await new AxeBuilder({ page }).include(".erp-sidebar").include(".erp-topbar").include(".erp-page-heading").analyze();
    fs.writeFileSync(path.join(screenshots, "accessibility.json"), JSON.stringify(accessibility.violations, null, 2));
    assert.equal(accessibility.violations.length, 0, "Shared shell accessibility violations: " + accessibility.violations.map(v => v.id).join(", "));
    await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    await page.getByRole("navigation", { name: "Mobile application navigation", exact: true }).waitFor(); await page.screenshot({ path: path.join(screenshots, "mobile-navigation.png"), fullPage: true });
    await page.keyboard.press("Escape"); assert.ok(!(await page.locator(".erp-mobile-drawer").isVisible()));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Mobile page overflows horizontally");
    await page.screenshot({ path: path.join(screenshots, "mobile-overview.png"), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(base + "/accounting/journals");
    await page.getByRole("button", { name: "Save draft", exact: true }).waitFor();
    let postedDrafts = 0; const countDraft = request => { if (request.method() === "POST" && request.url().includes("/api/tenant/accounting/drafts")) postedDrafts++; };
    page.on("request", countDraft);
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    assert.ok(await page.locator('.erp-select-trigger[aria-invalid="true"]').count(), "Required custom dropdowns must expose validation");
    assert.equal(postedDrafts, 0, "Required dropdown validation must prevent a financial write"); page.off("request", countDraft);
    await page.getByRole("combobox", { name: /^Journal:/ }).click(); await page.keyboard.press("Escape");
    assert.ok(await page.getByRole("combobox", { name: /^Journal:/ }).evaluate(el => el === document.activeElement));
    await page.getByRole("combobox", { name: /^Journal:/ }).click(); await page.keyboard.press("Tab");
    assert.ok(!await page.locator(".erp-select-panel").count(), "Tab must close the custom dropdown");
    for (const route of ["/accounting", "/accounting/periods", "/accounting/tools", "/accounting/mappings", "/accounting/jobs", "/accounting/companies", "/expenses", "/hr/attendance", "/hr/leaves", "/hr/settings", "/settings/roles"]) {
      await page.goto(base + route); await page.getByRole("navigation", { name: "Application navigation", exact: true }).waitFor();
      assert.equal(await page.locator("h1:visible").count(), 1, "One shared page title required on " + route);
    }
    const platform = (await master.query('SELECT id,name,email FROM "SuperAdmin" ORDER BY id LIMIT 1')).rows[0];
    if (platform) {
      const platformToken = await new SignJWT({ adminId: platform.id, name: platform.name, email: platform.email }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(new TextEncoder().encode(process.env.SESSION_SECRET ?? "sigma-erp-fallback-secret-min-32-chars-long"));
      const platformContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      await platformContext.addCookies([{ name: "sigma_sa_session", value: platformToken, domain: "localhost", path: "/", httpOnly: true }]);
      const platformPage = await platformContext.newPage(); await platformPage.goto("http://localhost:" + port + "/superadmin/dashboard");
      await platformPage.getByRole("navigation", { name: "Platform navigation", exact: true }).waitFor();
      await platformPage.getByRole("link", { name: "Organizations", exact: true }).click(); await platformPage.getByRole("heading", { name: "Organizations", exact: true }).waitFor();
      await platformPage.screenshot({ path: path.join(screenshots, "superadmin.png"), fullPage: true });
      await platformContext.close();
    }
    console.log("PASS: custom dropdown required-field validation/Escape/Tab, every current module shell and SuperAdmin navigation.");
    const limited = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await limited.addCookies([{ name: "sigma_tenant_session", value: employeeToken, domain: `${subdomain}.localhost`, path: "/", httpOnly: true }]);
    const employeePage = await limited.newPage(); await employeePage.goto(base + "/hr"); await employeePage.getByRole("navigation", { name: "Application navigation", exact: true }).waitFor();
    assert.equal(await employeePage.locator(".erp-sidebar").getByText("Finance", { exact: true }).count(), 0);
    assert.equal(await employeePage.getByRole("button", { name: "Add Employee", exact: true }).count(), 0);
    await employeePage.screenshot({ path: path.join(screenshots, "restricted-people.png"), fullPage: true });
    await limited.close(); assert.deepEqual(errors, [], "Browser runtime errors");
    console.log("PASS: desktop navigation, persisted collapse/pins, global search/deep links, custom dropdown pointer/keyboard selection inside dialogs, signed workspace switch, dark/light themes, shell accessibility, mobile drawer/layout and restricted navigation.");
    console.log("Screenshots:", screenshots);
  } catch (error) {
    const failedPage = browser?.contexts()[0]?.pages()[0];
    if (failedPage) { console.error("Failed page:", failedPage.url()); console.error("Focused control:", await failedPage.evaluate(() => document.activeElement?.outerHTML?.slice(0, 400)).catch(() => "unavailable")); fs.mkdirSync(screenshots, { recursive: true }); await failedPage.screenshot({ path: path.join(screenshots, "failure.png"), fullPage: true }).catch(() => {}); }
    throw error;
  } finally {
    if (browser) await browser.close();
    if (registered) await master.query('DELETE FROM "Organization" WHERE id=$1 AND subdomain=$2 AND name=$3', [orgId, subdomain, "Temporary UI navigation acceptance"]);
    if (prisma) await prisma.$disconnect();
    assert.equal(await fingerprint(), before, "SuperAdmin records changed");
    console.log("SuperAdmin records unchanged. Dedicated UI database retained:", dbName);
    await master.end();
  }
}
main().catch(error => { console.error((error.stack ?? error.message).split("Call log:")[0]); process.exitCode = 1; });
