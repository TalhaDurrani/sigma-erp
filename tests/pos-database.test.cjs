/* eslint-disable @typescript-eslint/no-require-imports */
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const ts = require('typescript');
const { Client } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('../prisma/generated/tenant');
function load(relative) {
  const filename = path.resolve(relative), loaded = { exports: {} }, local = createRequire(filename);
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('require', 'module', 'exports', source)(id => id.startsWith('@/') ? load('src/' + id.slice(2) + '.ts') : id.startsWith('.') && fs.existsSync(path.resolve(path.dirname(filename), id + '.ts')) ? load(path.resolve(path.dirname(filename), id + '.ts')) : local(id), loaded, loaded.exports);
  return loaded.exports;
}
async function main() {
  const database = 'sigma_pos_acceptance_' + Date.now();
  assert.match(database, /^sigma_pos_acceptance_[0-9]+$/);
  const control = new Client({ connectionString: process.env.MASTER_DATABASE_URL }); await control.connect();
  let client;
  try {
    await control.query('CREATE DATABASE "' + database + '"');
    const url = new URL(process.env.MASTER_DATABASE_URL); url.pathname = '/' + database;
    const db = new Client({ connectionString: url.toString() }); await db.connect();
    try {
      for (const dir of fs.readdirSync('prisma/migrations/tenant', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
        const file = path.join('prisma/migrations/tenant', dir, 'migration.sql');
        if (fs.existsSync(file)) { await db.query('BEGIN'); try { await db.query(fs.readFileSync(file, 'utf8')); await db.query('COMMIT'); } catch (e) { await db.query('ROLLBACK'); throw e; } }
      }
    } finally { await db.end(); }
    console.log('PASS additive tenant migration replay into dedicated POS database');
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString(), max: 6 }) });
    const { createCompany } = load('src/modules/accounting/companies.ts');
    const { ensureAccountingSetup } = load('src/modules/accounting/service.ts');
    const { posCommand, posSnapshot, getPosReceipt } = load('src/modules/pos/service.ts');
    const org = await client.organization.create({ data: { name: 'POS Acceptance', subdomain: database, currency: 'GBP' } });
    const company = await client.$transaction(tx => createCompany(tx, org.id, { code: 'POS', name: 'POS UK', countryCode: 'GB', functionalCurrency: 'GBP', reportingCurrency: 'GBP', locale: 'en-GB', timezone: 'Europe/London', primaryBasis: 'IFRS', fiscalYearStartMonth: 1, fiscalYearStartDay: 1 }, undefined, true));
    const branch = await client.branch.findFirstOrThrow({ where: { companyId: company.id } });
    const role = await client.role.create({ data: { organizationId: org.id, name: 'Admin', permissions: { '*': true } } });
    const user = await client.user.create({ data: { organizationId: org.id, branchId: branch.id, roleId: role.id, name: 'POS Manager', email: 'pos-manager@example.invalid', passwordHash: 'NOT_A_LOGIN_CREDENTIAL' } });
    await client.companyMembership.create({ data: { organizationId: org.id, companyId: company.id, userId: user.id } });
    await ensureAccountingSetup(client, { organizationId: org.id, companyId: company.id, currency: 'GBP', countryCode: 'GB', packId: 'generic-v1', requireJournalApproval: false });
    const scope = { organizationId: org.id, companyId: company.id, branchId: branch.id, actorUserId: user.id, cashier: true, manager: true };
    const warehouse = await client.warehouse.create({ data: { organizationId: org.id, branchId: branch.id, name: 'POS Stock' } });
    const accounts = await client.account.findMany({ where: { companyId: company.id } });
    const account = code => accounts.find(a => a.code === code).id;
    const inventory = await client.account.create({ data: { organizationId: org.id, companyId: company.id, name: 'Inventory', code: '120000', type: 'ASSET' } });
    const journal = await client.accountingJournal.findFirstOrThrow({ where: { companyId: company.id, code: 'SAL' } });
    const reg = await posCommand(client, scope, { action: 'register', name: 'Till One', warehouseId: warehouse.id, journalId: journal.id, cashAccountId: account('100000'), cardAccountId: account('101000'), revenueAccountId: account('400000'), taxAccountId: account('220000'), inventoryAccountId: inventory.id, cogsAccountId: account('500000'), varianceAccountId: account('599000'), cardMode: 'EXTERNAL', fiscalMode: 'DISABLED' });
    const sh = await posCommand(client, scope, { action: 'open', registerId: reg.id, openingCash: '100' });
    await assert.rejects(posCommand(client, scope, { action: 'open', registerId: reg.id, openingCash: '10' }), /already has an open/);
    const tax = await client.taxRate.create({ data: { organizationId: org.id, branchId: branch.id, name: 'VAT 20', rate: '20', taxType: 'SALE' } });
    const product = await client.product.create({ data: { organizationId: org.id, branchId: branch.id, name: 'POS Coffee', sku: 'COFFEE', barcode: '1234567890', salePrice: '10', costPrice: '4', taxRateId: tax.id } });
    await client.stockMove.create({ data: { organizationId: org.id, branchId: branch.id, productId: product.id, toWarehouseId: warehouse.id, quantity: '10', unitCost: '4', type: 'IN' } });
    const saleInput = { action: 'checkout', shiftId: sh.id, requestKey: randomUUID(), lines: [{ productId: product.id, quantity: '2', discount: '1' }], tenders: [{ method: 'CASH', amount: '22.80', received: '30' }], reason: 'Manager promotion' };
    const { tenders: _tenders, ...quoteInput } = saleInput; void _tenders;
    const quote = await posCommand(client, scope, { ...quoteInput, action: 'quote' });
    assert.equal(quote.total, '22.8');
    const rejectedTenderKey = randomUUID();
    await assert.rejects(posCommand(client, scope, { ...saleInput, requestKey: rejectedTenderKey, tenders: [{ method: 'CASH', amount: '22.80', received: '1' }] }), error => /Cash received/.test(error.message) && error.constructor.name === 'PosCheckoutRejectedError');
    await assert.rejects(posCommand(client, scope, { ...saleInput, requestKey: rejectedTenderKey }), /key was rejected/);
    const malformedKey = randomUUID();
    await assert.rejects(posCommand(client, scope, { ...saleInput, requestKey: malformedKey, tenders: [{ method: 'CASH', amount: 'invalid' }] }), error => error.constructor.name === 'PosCheckoutRejectedError');
    await assert.rejects(posCommand(client, scope, { ...saleInput, requestKey: malformedKey }), /key was rejected/);
    const sales = await Promise.all(Array.from({ length: 4 }, () => posCommand(client, scope, saleInput)));
    const sale = sales[0]; assert.equal(new Set(sales.map(s => s.id)).size, 1);
    assert.equal(sale.total.toString(), '22.8'); assert.equal(sale.change.toString(), '7.2'); assert.ok(sale.entryId); assert.ok(sale.salesOrderId);
    assert.equal(await client.stockMove.count({ where: { referenceId: sale.id } }), 1);
    assert.equal(await client.journalEntry.count({ where: { sourceType: 'POS_SALE', sourceId: sale.id } }), 2, 'posts both books');
    assert.equal(await client.salesOrder.count({ where: { id: sale.salesOrderId, status: 'DELIVERED' } }), 1);
    await assert.rejects(posCommand(client, scope, { ...saleInput, reason: 'Changed payload' }), /conflicts/);
    await assert.rejects(posCommand(client, { ...scope, manager: false }, { ...saleInput, requestKey: randomUUID() }), /manager/);
    const scanned = await posSnapshot(client, scope, product.barcode); assert.equal(scanned.products[0].id, product.id);
    console.log('PASS register setup, opening cash, barcode, decimal discounted/taxed sale, Sales + stock + two accounting books, four concurrent duplicate checkouts, conflicting replay and cashier discount rejection');
    const refundInput = { action: 'return', shiftId: sh.id, ticketId: sale.id, requestKey: randomUUID(), reason: 'Customer returned the entire purchase' };
    await assert.rejects(posCommand(client, { ...scope, manager: false }, refundInput), /permission denied/);
    const refund = await posCommand(client, scope, refundInput); assert.equal(refund.total.toString(), sale.total.toString());
    const originalPosting = await client.journalEntry.findUniqueOrThrow({ where: { id: sale.entryId }, include: { journalItems: true } });
    assert.equal(originalPosting.status, 'REVERSED'); assert.equal(originalPosting.reversedEntryId, refund.entryId);
    const reversalPosting = await client.journalEntry.findUniqueOrThrow({ where: { id: refund.entryId }, include: { journalItems: true } });
    const amounts = items => items.map(l => [l.accountId, l.debit.toString(), l.credit.toString()].join(':')).sort();
    assert.deepEqual(amounts(reversalPosting.journalItems), originalPosting.journalItems.map(l => [l.accountId, l.credit.toString(), l.debit.toString()].join(':')).sort());
    assert.equal((await posCommand(client, scope, refundInput)).id, refund.id);
    await assert.rejects(posCommand(client, scope, { ...refundInput, requestKey: randomUUID() }), /already been/);
    assert.equal(await client.salesOrder.count({ where: { id: sale.salesOrderId, status: 'CANCELLED' } }), 1);
    const positions = await client.$queryRawUnsafe('SELECT SUM(CASE WHEN "toWarehouseId"=$1 THEN quantity ELSE -quantity END)::text AS qty FROM "StockMove" WHERE "productId"=$2', warehouse.id, product.id); assert.equal(Number(positions[0].qty), 10);
    await assert.rejects(client.$executeRawUnsafe('UPDATE "PosTicket" SET reason=$1 WHERE id=$2', 'Rewrite', sale.id), /immutable/);
    console.log('PASS manager-only return, duplicate-safe refund, original receipt immutability, stock restored and Sales cancellation');
    const cardInput = { ...saleInput, requestKey: randomUUID(), lines: [{ productId: product.id, quantity: '1' }], tenders: [{ method: 'CARD', amount: '12', reference: 'external-payment-001' }] };
    const cardSale = await posCommand(client, scope, cardInput);
    await assert.rejects(posCommand(client, scope, { action: 'void', shiftId: sh.id, ticketId: cardSale.id, requestKey: randomUUID(), reason: 'Wrong transaction' }), /external card/);
    const voided = await posCommand(client, scope, { action: 'void', shiftId: sh.id, ticketId: cardSale.id, requestKey: randomUUID(), reason: 'Wrong transaction', cardRefundReference: 'external-refund-001' }); assert.equal(voided.kind, 'VOID');
    const rollbackKey = randomUUID(), beforeMoves = await client.stockMove.count();
    await client.accountingSettings.update({ where: { companyId: company.id }, data: { lockDate: new Date('2099-01-01') } });
    await assert.rejects(posCommand(client, scope, { ...cardInput, requestKey: rollbackKey }), /locked/);
    assert.equal(await client.stockMove.count(), beforeMoves); assert.equal((await client.$queryRawUnsafe('SELECT id FROM "PosTicket" WHERE "requestKey"=$1', rollbackKey)).length, 0);
    await client.accountingSettings.update({ where: { companyId: company.id }, data: { lockDate: null } });
    await assert.rejects(posCommand(client, scope, { ...cardInput, requestKey: rollbackKey }), error => /rejected/.test(error.message) && error.constructor.name === 'PosCheckoutRejectedError');
    await assert.rejects(posCommand(client, scope, { ...saleInput, requestKey: randomUUID(), lines: [{ productId: product.id, quantity: '100' }], tenders: [{ method: 'CASH', amount: '1200', received: '1200' }] }), /Insufficient stock/);
    console.log('PASS external card sale/void references, accounting lock rollback with no stock/receipt side effects, oversell rejection');
    await assert.rejects(posCommand(client, scope, { action: 'close', shiftId: sh.id, countedCash: '95', note: '' }), /Explain/);
    const closed = await posCommand(client, scope, { action: 'close', shiftId: sh.id, countedCash: '95', note: 'Cash count short by five' });
    assert.equal(closed.expectedCash, '100.000000'); assert.equal(closed.variance, '-5.000000');
    assert.equal((await posCommand(client, scope, saleInput)).id, sale.id, 'replay works on closed shift');
    await assert.rejects(posCommand(client, { ...scope, manager: false }, { action: 'reconcile', shiftId: sh.id, note: 'Review count' }), /permission denied/);
    const reconciled = await posCommand(client, scope, { action: 'reconcile', shiftId: sh.id, note: 'Reviewed shortage and posted variance' }); assert.equal(reconciled.status, 'RECONCILED');
    assert.equal(await client.journalEntry.count({ where: { sourceType: 'POS_SHIFT_VARIANCE', sourceId: sh.id } }), 2);
    console.log('PASS cash discrepancy expected=100 counted=95 variance=-5, close explanation, closed-shift replay and manager reconciliation in both books');
    const otherBranch = await client.branch.create({ data: { organizationId: org.id, companyId: company.id, name: 'Other branch' } });
    const otherScope = { ...scope, branchId: otherBranch.id };
    assert.equal((await posSnapshot(client, otherScope)).registers.length, 0);
    await assert.rejects(getPosReceipt(client, otherScope, sale.id), /not found/);
    await assert.rejects(posCommand(client, otherScope, { action: 'open', registerId: reg.id, openingCash: '0' }), /not found/);
    const foreignCompany = await client.$transaction(tx => createCompany(tx, org.id, { code: 'OTHER', name: 'Other Company', countryCode: 'GB', functionalCurrency: 'GBP', reportingCurrency: 'GBP', locale: 'en-GB', timezone: 'UTC', primaryBasis: 'IFRS', fiscalYearStartMonth: 1, fiscalYearStartDay: 1 }, user.id));
    const foreignBranch = await client.branch.findFirstOrThrow({ where: { companyId: foreignCompany.id } });
    const foreignScope = { ...scope, companyId: foreignCompany.id, branchId: foreignBranch.id };
    assert.equal((await posSnapshot(client, foreignScope)).receipts.length, 0);
    await assert.rejects(getPosReceipt(client, foreignScope, sale.id), /not found/);
    await assert.rejects(posCommand(client, { ...scope, companyId: foreignCompany.id }, { action: 'open', registerId: reg.id, openingCash: '0' }), /company branch/);
    await client.companyMembership.update({ where: { companyId_userId: { companyId: foreignCompany.id, userId: user.id } }, data: { isActive: false } });
    await assert.rejects(posSnapshot(client, foreignScope), /membership/);
    console.log('PASS company and branch isolation for registers, receipts, products and active memberships');
    const ledger = await client.journalItem.findMany({ where: { organizationId: org.id }, include: { journalEntry: true } });
    for (const book of company.books) {
      const lines = ledger.filter(l => l.journalEntry.bookId === book.id);
      const { Prisma } = require('../prisma/generated/tenant');
      assert.equal(lines.reduce((sum, l) => sum.plus(l.debit).minus(l.credit), new Prisma.Decimal(0)).toString(), '0');
    }
    const fixture = { database, organizationId: org.id, companyId: company.id, branchId: branch.id, userId: user.id, bookId: company.books.find(b => b.isPrimary).id, registerId: reg.id, productId: product.id };
    fs.writeFileSync('tests/.pos-fixture.json', JSON.stringify(fixture, null, 2));
    console.log('PASS balanced ledgers. Dedicated database retained for HTTP/browser verification: ' + database);
  } finally { if (client) await client.$disconnect(); await control.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
