/* eslint-disable @typescript-eslint/no-require-imports */
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
async function main() {
  const f = JSON.parse(fs.readFileSync('tests/.pos-fixture.json', 'utf8'));
  if (!/^sigma_pos_acceptance_[0-9]+$/.test(f.database)) throw Error('Dedicated POS database required');
  const database = 'sigma_pos_master_' + Date.now();
  if (!/^sigma_pos_master_[0-9]+$/.test(database)) throw Error('Unsafe master test database');
  const control = new Client({ connectionString: process.env.MASTER_DATABASE_URL }); await control.connect();
  try { await control.query('CREATE DATABASE "' + database + '"'); } finally { await control.end(); }
  const url = new URL(process.env.MASTER_DATABASE_URL); url.pathname = '/' + database;
  const master = new Client({ connectionString: url.toString() }); await master.connect();
  const tenantUrl = new URL(process.env.MASTER_DATABASE_URL); tenantUrl.pathname = '/' + f.database;
  const tenant = new Client({ connectionString: tenantUrl.toString() }); await tenant.connect();
  try {
    for (const dir of fs.readdirSync('prisma/migrations/master', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
      const file = path.join('prisma/migrations/master', dir, 'migration.sql');
      if (fs.existsSync(file)) await master.query(fs.readFileSync(file, 'utf8'));
    }
    await master.query('INSERT INTO "Organization" (id,name,subdomain,"dbUrl","activeModules","maxBranches",status,"provisionStatus","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,20,\'ACTIVE\',\'READY\',NOW(),NOW())', [f.organizationId, 'POS isolated acceptance', 'posacceptance', tenantUrl.toString(), JSON.stringify(['sales', 'accounting', 'inventory'])]);
    await tenant.query('UPDATE "User" SET "passwordHash"=$1 WHERE id=$2', [await bcrypt.hash('POS-Acceptance-Only-2026!', 10), f.userId]);
    f.masterDatabase = database;
    fs.writeFileSync('tests/.pos-fixture.json', JSON.stringify(f, null, 2));
    console.log('PASS isolated POS master registration in ' + database + '; no existing master/tenant records mutated');
  } finally { await tenant.end(); await master.end(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
