/* eslint-disable @typescript-eslint/no-require-imports -- Explicit, transactional tenant migration. */
require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { Client } = require("pg");
const { Prisma } = require("../prisma/generated/tenant");
const migrationArgument = process.argv.indexOf("--migration");
const migration = migrationArgument < 0 ? "20261106000200_precision_journal_workflow" : process.argv[migrationArgument + 1];
const supportedMigrations = [
  "20261106000200_precision_journal_workflow",
  "20261106000300_finance_source_events",
  "20261106000400_recurring_journals",
  "20261106000500_recurring_request_identity",
  "20261210000100_finance_tax",
  "20261210000200_finance_fx",
  "20261210000300_finance_settlement",
  "20261210000400_tax_ledger_links",
];
if (!supportedMigrations.includes(migration)) throw Error("Unsupported finance migration");
const sql = fs.readFileSync("prisma/migrations/tenant/" + migration + "/migration.sql", "utf8");
const columns = [...sql.matchAll(/ALTER TABLE "(\w+)" ALTER COLUMN "(\w+)" TYPE DECIMAL\((\d+), (\d+)\)/g)].map(m => ({ table: m[1], column: m[2], digits: +m[3], scale: +m[4] }));
const digest = rows => crypto.createHash("sha256").update(JSON.stringify(rows)).digest("hex");
async function main() {
  const i = process.argv.indexOf("--database"), target = process.argv[i + 1];
  if (i < 0 || !/^sigma_[a-z0-9_]+$/.test(target)) throw Error("Specify an exact Sigma tenant --database name");
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL }); await master.connect(); let db;
  const adminFingerprint = async () => digest((await master.query('SELECT * FROM "SuperAdmin" ORDER BY id')).rows);
  const adminBefore = await adminFingerprint();
  try {
    if (target === new URL(process.env.MASTER_DATABASE_URL).pathname.slice(1)) throw Error("Master database is not a tenant migration target");
    const registered = (await master.query('SELECT id,"dbUrl" FROM "Organization"')).rows.find(r => new URL(r.dbUrl).pathname.slice(1) === target);
    if (!registered && !/^sigma_finance_acceptance_[0-9]+$/.test(target)) throw Error("Target is not a registered tenant or an isolated finance acceptance database");
    const url = new URL(registered?.dbUrl ?? process.env.MASTER_DATABASE_URL); url.pathname = "/" + target;
    db = new Client({ connectionString: url.toString() }); await db.connect();
    assert.equal((await db.query("SELECT current_database() AS name")).rows[0].name, target);
    if (!(await db.query("SELECT to_regclass('public.\"Company\"') AS name")).rows[0].name) throw Error("Company/book migration must be applied first");
    if ((await db.query('SELECT name FROM "_SigmaMigration" WHERE name=$1', [migration])).rowCount) {
      console.log("Already applied:", target, migration); return;
    }
    const rounding = [];
    for (const c of columns) {
      const field = '"' + c.column + '"', table = '"' + c.table + '"';
      const finite = (await db.query(`SELECT COUNT(*) FROM ${table} WHERE ${field}::text IN ('NaN','Infinity','-Infinity')`)).rows[0].count;
      if (finite !== "0") throw Error("Non-finite values require explicit repair in " + c.table + "." + c.column);
      const range = (await db.query(`SELECT COUNT(*) FROM ${table} WHERE ABS(${field}::numeric)>=POWER(10::numeric,$1::int)`, [c.digits - c.scale])).rows[0].count;
      if (range !== "0") throw Error("Numeric range exceeded in " + c.table + "." + c.column);
      const changed = (await db.query(`SELECT COUNT(*) FROM ${table} WHERE ${field}::numeric<>ROUND(${field}::numeric,$1::int)`, [c.scale])).rows[0].count;
      if (changed !== "0") rounding.push({ table: c.table, column: c.column, rowsRounded: changed, scale: c.scale });
    }
    console.log(JSON.stringify({ database: target, numericColumnsValidated: columns.length, rounding, mode: process.argv.includes("--apply") ? "APPLY" : "PREFLIGHT_ONLY" }));
    if (!process.argv.includes("--apply")) return;
    await db.query("BEGIN");
    try {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", ["sigma:tenant-migrations"]);
      if ((await db.query('SELECT name FROM "_SigmaMigration" WHERE name=$1', [migration])).rowCount) {
        await db.query("COMMIT");
        console.log("Already applied:", target, migration);
        return;
      }
      const counts = async () => (await db.query('SELECT (SELECT COUNT(*) FROM "JournalEntry") entries,(SELECT COUNT(*) FROM "JournalItem") lines,(SELECT COUNT(*) FROM "Account") accounts,(SELECT COUNT(*) FROM "User") users')).rows[0];
      const totals = async () => (await db.query('SELECT COALESCE(SUM(debit),0)::text debit,COALESCE(SUM(credit),0)::text credit FROM "JournalItem"')).rows[0];
      const before = await counts(), balances = await totals();
      const usersBefore = digest((await db.query('SELECT id,"passwordHash","roleId",status FROM "User" ORDER BY id')).rows);
      await db.query(sql);
      assert.deepEqual(await counts(), before);
      const after = await totals(); assert.ok(new Prisma.Decimal(after.debit).equals(balances.debit)); assert.ok(new Prisma.Decimal(after.credit).equals(balances.credit));
      assert.equal(digest((await db.query('SELECT id,"passwordHash","roleId",status FROM "User" ORDER BY id')).rows), usersBefore);
      await db.query('INSERT INTO "_SigmaMigration" (name) VALUES ($1)', [migration]);
      await db.query("COMMIT");
      console.log(JSON.stringify({ database: target, migration, preservedRecords: before, ledgerTotalsPreserved: true, userCredentialsPreserved: true }));
    } catch (e) { await db.query("ROLLBACK"); throw e; }
  } finally {
    if (db) await db.end(); assert.equal(await adminFingerprint(), adminBefore); console.log("SuperAdmin preservation: PASS"); await master.end();
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
