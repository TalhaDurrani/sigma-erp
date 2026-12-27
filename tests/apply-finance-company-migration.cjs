/* eslint-disable @typescript-eslint/no-require-imports -- Explicit local deployment utility. */
// Usage: node tests/apply-finance-company-migration.cjs --database <verified-name>
// Applies only the company/book migration, never resets or removes business records.
require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { Client } = require("pg");
const migration = "20261106000100_company_accounting_books";
async function main() {
  const index = process.argv.indexOf("--database"), target = process.argv[index + 1];
  if (index < 0 || !/^sigma_[a-z0-9_]+$/.test(target)) throw Error("An exact Sigma tenant database name is required");
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL });
  await master.connect();
  const fingerprint = async () => crypto.createHash("sha256").update(JSON.stringify((await master.query('SELECT * FROM "SuperAdmin" ORDER BY id')).rows)).digest("hex");
  const beforeAdmin = await fingerprint();
  let db;
  try {
    if (target === new URL(process.env.MASTER_DATABASE_URL).pathname.slice(1)) throw Error("Master database cannot be migrated as tenant");
    const registered = (await master.query('SELECT "dbUrl" FROM "Organization"')).rows.find(o => new URL(o.dbUrl).pathname.slice(1) === target);
    if (!registered && !/^sigma_finance_acceptance_[0-9]+$/.test(target)) throw Error("Target is neither registered nor an isolated finance acceptance database");
    const url = new URL(registered?.dbUrl ?? process.env.MASTER_DATABASE_URL); url.pathname = "/" + target;
    db = new Client({ connectionString: url.toString() }); await db.connect();
    const actual = (await db.query("SELECT current_database() AS name")).rows[0].name;
    assert.equal(actual, target);
    await db.query("BEGIN");
    try {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", ["sigma:tenant-migrations"]);
      if (!(await db.query("SELECT to_regclass('public.\"AccountingSettings\"') AS name")).rows[0].name) throw Error("Accounting core must be migrated first");
      await db.query('CREATE TABLE IF NOT EXISTS "_SigmaMigration" ("name" TEXT PRIMARY KEY, "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())');
      const applied = await db.query('SELECT name FROM "_SigmaMigration" WHERE name=$1', [migration]);
      if (applied.rowCount) { console.log("Already applied:", target, migration); await db.query("COMMIT"); return; }
      const counts = async () => (await db.query('SELECT (SELECT COUNT(*) FROM "JournalEntry") AS entries, (SELECT COUNT(*) FROM "JournalItem") AS lines, (SELECT COUNT(*) FROM "Account") AS accounts, (SELECT COUNT(*) FROM "User") AS users')).rows[0];
      const before = await counts();
      const usersBefore = crypto.createHash("sha256").update(JSON.stringify((await db.query('SELECT id,"passwordHash","roleId",status FROM "User" ORDER BY id')).rows)).digest("hex");
      await db.query(fs.readFileSync("prisma/migrations/tenant/" + migration + "/migration.sql", "utf8"));
      assert.deepEqual(await counts(), before, "Business record counts changed");
      const usersAfter = crypto.createHash("sha256").update(JSON.stringify((await db.query('SELECT id,"passwordHash","roleId",status FROM "User" ORDER BY id')).rows)).digest("hex");
      assert.equal(usersAfter, usersBefore, "User credentials or roles changed");
      const unassigned = (await db.query('SELECT COUNT(*) FROM "JournalEntry" WHERE "companyId" IS NULL OR "bookId" IS NULL')).rows[0].count;
      assert.equal(unassigned, "0");
      await db.query('INSERT INTO "_SigmaMigration" (name) VALUES ($1)', [migration]);
      await db.query("COMMIT");
      console.log(JSON.stringify({ database: target, migration, preservedRecords: before, usersPreserved: true, ledgerAssigned: true }));
    } catch (e) { await db.query("ROLLBACK"); throw e; }
  } finally {
    if (db) await db.end();
    assert.equal(await fingerprint(), beforeAdmin, "SuperAdmin records changed");
    console.log("SuperAdmin preservation: PASS");
    await master.end();
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
