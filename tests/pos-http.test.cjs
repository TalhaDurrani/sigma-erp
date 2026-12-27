/* eslint-disable @typescript-eslint/no-require-imports */
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const f = JSON.parse(fs.readFileSync('tests/.pos-fixture.json', 'utf8'));
const base = 'http://localhost:3217';
async function main() {
  if (!/^sigma_pos_acceptance_[0-9]+$/.test(f.database)) throw Error('Dedicated POS database required');
  const url = new URL(process.env.MASTER_DATABASE_URL); url.pathname = '/' + f.database;
  const db = new Client({ connectionString: url.toString() }); await db.connect();
  let cookie = '';
  async function api(path, body, expected = 200, origin = base) {
    const response = await fetch(base + path + (path.includes('?') ? '&' : '?') + 'subdomain=posacceptance', { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...(cookie ? { Cookie: cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), redirect: 'manual', signal: AbortSignal.timeout(120000) });
    const text = await response.text(); assert.equal(response.status, expected, path + ': ' + text.slice(0, 500));
    if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    return text && !(response.status >= 300 && response.status < 400) ? JSON.parse(text) : null;
  }
  try {
    await api('/api/tenant/pos', undefined, 307);
    await api('/api/auth/login', { subdomain: 'posacceptance', email: 'pos-manager@example.invalid', password: 'POS-Acceptance-Only-2026!' });
    const adminCookie = cookie;
    const snapshot = await api('/api/tenant/pos?q=1234567890'); assert.ok(snapshot.products.some(p => p.id === f.productId)); assert.equal(snapshot.capabilities.manager, true);
    await api('/api/tenant/pos', { action: 'open', registerId: f.registerId, openingCash: '50' }, 403, 'https://untrusted.invalid');
    const shift = snapshot.shifts.find(s => s.status === 'OPEN' && s.cashierId === snapshot.currentUserId) ?? (await api('/api/tenant/pos', { action: 'open', registerId: f.registerId, openingCash: '50' })).result;
    const input = { action: 'checkout', shiftId: shift.id, requestKey: randomUUID(), lines: [{ productId: f.productId, quantity: '1' }], tenders: [{ method: 'CASH', amount: '12', received: '20' }] };
    const badKey = randomUUID();
    const badTender = await api('/api/tenant/pos', { ...input, requestKey: badKey, tenders: [{ method: 'CASH', amount: '12', received: '1' }] }, 422);
    assert.equal(badTender.checkoutRejected, true);
    assert.equal((await api('/api/tenant/pos', { ...input, requestKey: badKey }, 422)).checkoutRejected, true, 'Rejected request cannot commit later');
    const sale = (await api('/api/tenant/pos', input)).result; assert.equal(sale.total, '12'); assert.equal(sale.change, '8'); assert.ok(sale.entryId);
    const replay = await Promise.all(Array.from({ length: 3 }, () => api('/api/tenant/pos', input))); assert.ok(replay.every(r => r.result.id === sale.id));
    await api('/api/tenant/pos', { ...input, lines: [{ productId: f.productId, quantity: '2' }] }, 409);
    const receipt = (await api('/api/tenant/pos?receipt=' + sale.id)).receipt; assert.equal(receipt.id, sale.id);
    const refund = (await api('/api/tenant/pos', { action: 'return', shiftId: shift.id, ticketId: sale.id, requestKey: randomUUID(), reason: 'HTTP customer return' })).result; assert.equal(refund.originalId, sale.id);
    const close = (await api('/api/tenant/pos', { action: 'close', shiftId: shift.id, countedCash: '48', note: 'HTTP two pound shortage' })).result; assert.equal(close.expectedCash, '50.000000'); assert.equal(close.variance, '-2.000000');
    const reconciled = (await api('/api/tenant/pos', { action: 'reconcile', shiftId: shift.id, note: 'HTTP manager checked shortage' })).result; assert.equal(reconciled.status, 'RECONCILED');
    console.log('PASS authenticated HTTP barcode, shift, sale + receipt, three concurrent retries, conflicting key, return, cash discrepancy and reconciliation; rejected untrusted origin');
    const roleId = randomUUID(), userId = randomUUID();
    await db.query('INSERT INTO "Role" (id,"organizationId",name,permissions) VALUES ($1,$2,$3,$4)', [roleId, f.organizationId, 'POS Cashier ' + roleId.slice(0, 8), JSON.stringify({ 'pos.cashier': true })]);
    const email = 'pos-cashier-' + userId.slice(0, 8) + '@example.invalid';
    await db.query('INSERT INTO "User" (id,"organizationId","branchId",name,email,"passwordHash","roleId",status,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,\'ACTIVE\',NOW(),NOW())', [userId, f.organizationId, f.branchId, 'POS Cashier', email, await bcrypt.hash('POS-Acceptance-Only-2026!', 10), roleId]);
    await db.query('INSERT INTO "CompanyMembership" (id,"organizationId","companyId","userId") VALUES ($1,$2,$3,$4)', [randomUUID(), f.organizationId, f.companyId, userId]);
    await api('/api/auth/login', { subdomain: 'posacceptance', email, password: 'POS-Acceptance-Only-2026!' });
    const cashier = await api('/api/tenant/pos'); assert.equal(cashier.capabilities.manager, false); assert.equal(cashier.accounts.length, 0); assert.equal(cashier.receipts.length, 0);
    await api('/api/tenant/pos', { action: 'reconcile', shiftId: shift.id, note: 'Unauthorized review' }, 403);
    await api('/api/tenant/pos', { action: 'return', shiftId: shift.id, ticketId: sale.id, requestKey: randomUUID(), reason: 'Unauthorized refund' }, 403);
    await api('/api/tenant/pos?receipt=' + sale.id, undefined, 403);
    await db.query('UPDATE "CompanyMembership" SET permissions=$1 WHERE "companyId"=$2 AND "userId"=$3', [JSON.stringify({ 'pos.cashier': false }), f.companyId, userId]);
    const restricted = await api('/api/tenant/pos'); assert.equal(restricted.capabilities.cashier, false);
    await api('/api/tenant/pos', { action: 'open', registerId: f.registerId, openingCash: '0' }, 403);
    await db.query('UPDATE "CompanyMembership" SET "isActive"=FALSE WHERE "companyId"=$1 AND "userId"=$2', [f.companyId, userId]);
    await api('/api/tenant/pos', undefined, 403);
    cookie = adminCookie;
    const other = (await db.query('SELECT id,"companyId" FROM "Branch" WHERE "organizationId"=$1 AND "companyId"<>$2 LIMIT 1', [f.organizationId, f.companyId])).rows[0];
    const foreignBook = (await db.query('SELECT id FROM "AccountingBook" WHERE "companyId"=$1 AND "isPrimary"', [other.companyId])).rows[0];
    await db.query('UPDATE "CompanyMembership" SET "isActive"=TRUE WHERE "companyId"=$1 AND "userId"=$2', [other.companyId, f.userId]);
    await api('/api/tenant/accounting/context', { companyId: other.companyId, bookId: foreignBook.id, branchId: other.id });
    assert.equal((await api('/api/tenant/pos')).receipts.length, 0);
    await api('/api/tenant/pos?receipt=' + sale.id, undefined, 404);
    await api('/api/tenant/pos', { action: 'open', registerId: f.registerId, openingCash: '0' }, 404);
    await api('/api/tenant/accounting/context', { companyId: f.companyId, bookId: f.bookId, branchId: f.branchId });
    console.log('PASS HTTP cashier/manager separation, private receipt filtering, company permission denial, revoked membership and signed company context isolation');
  } finally { await db.end(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
