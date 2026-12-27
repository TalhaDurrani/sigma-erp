/* eslint-disable @typescript-eslint/no-require-imports -- Shared hashing for the Next server and Node worker. */
const { createHash } = require("node:crypto");
const { Prisma } = require("../../../prisma/generated/tenant");
function postingFingerprint(input) {
  const lines = input.lines.map(l => JSON.stringify([l.accountId, new Prisma.Decimal(l.debit ?? 0).toString(), new Prisma.Decimal(l.credit ?? 0).toString(), l.branchId ?? input.branchId ?? null, l.label ?? null, l.currency ?? null, l.amountCurrency == null ? null : new Prisma.Decimal(l.amountCurrency).toString(), l.exchangeRate == null ? null : new Prisma.Decimal(l.exchangeRate).toString(), ...(l.skipBookMapping ? [true] : [])])).sort();
  return createHash("sha256").update(JSON.stringify([input.journalId, new Date(input.date).toISOString(), input.branchId ?? null, input.description, input.reference ?? null, lines])).digest("hex");
}
module.exports = { postingFingerprint };
