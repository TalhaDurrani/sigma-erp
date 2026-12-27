/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
function load(relative) {
  const filename = path.resolve(relative), loaded = { exports: {} }, local = createRequire(filename);
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('require', 'module', 'exports', source)(id => id.startsWith('@/') ? load('src/' + id.slice(2) + '.ts') : local(id), loaded, loaded.exports);
  return loaded.exports;
}
module.exports = { load };
test('rejected first checkouts can be corrected; unknown outcomes retain their key', () => {
  const { keepPendingCheckout, PosResponseError } = load('src/modules/pos/checkout-retry.ts');
  assert.equal(keepPendingCheckout(new PosResponseError('Cash received is insufficient', 422), false), false);
  assert.equal(keepPendingCheckout(new Error('Network disconnected'), false), true);
  assert.equal(keepPendingCheckout(new PosResponseError('Server failed', 500), false), true);
  assert.equal(keepPendingCheckout(new PosResponseError('Sign in again', 401), true), true);
  assert.equal(keepPendingCheckout(new PosResponseError('Key conflict', 409), true), true);
  assert.equal(keepPendingCheckout(new PosResponseError('Stock unavailable; key permanently rejected', 409, true), true), false);
});
test('POS uses decimal prices, discounts and shared tax rounding', () => {
  const { priceLine, tenderTotals } = load('src/modules/pos/money.ts');
  const line = priceLine({ productId: 'p', name: 'Item', quantity: '3', unitPrice: '0.10', discount: '0.01', costPrice: '0.02', taxPercent: '20' }, 'GBP');
  assert.equal(line.net, '0.29'); assert.equal(line.tax, '0.06'); assert.equal(line.total, '0.35');
  assert.deepEqual(tenderTotals([{ method: 'CASH', amount: '0.35', received: '1.00' }], '0.35', 'GBP'), { cash: '0.35', card: '0.00', change: '0.65' });
  assert.throws(() => tenderTotals([{ method: 'CASH', amount: '0.34', received: '1' }], '0.35', 'GBP'), /exactly/);
  assert.throws(() => tenderTotals([{ method: 'CASH', amount: '0.35', received: '0.30' }], '0.35', 'GBP'), /received/);
  assert.throws(() => priceLine({ productId: 'p', name: 'Item', quantity: '1', unitPrice: '1', discount: '2', costPrice: '0', taxPercent: '0' }, 'GBP'), /discount/i);
  const fractional = priceLine({ productId: 'p', name: 'Weighted', quantity: '0.125', unitPrice: '8', discount: '0', costPrice: '2', taxPercent: '5' }, 'BHD');
  assert.equal(fractional.total, '1.050');
  assert.equal(priceLine({ productId: 'p', name: 'JPY', quantity: '1', unitPrice: '101', discount: '0', costPrice: '0', taxPercent: '10' }, 'JPY').total, '111');
  assert.throws(() => tenderTotals([{ method: 'CASH', amount: '1.001', received: '2' }], '1.001', 'GBP'), /precision/);
});
