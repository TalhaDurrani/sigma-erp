import { createHash, randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { AccountingError, postOperationalEntriesInTransaction, reverseOperationalEntriesInTransaction } from "@/modules/accounting/service";
import { D, money, priceLine, tenderTotals, type ReceiptLine, type Tender } from "./money";
import { commandSchema, type Command, type RegisterConfig } from "./schemas";

type Tx = Prisma.TransactionClient;
export class PosCheckoutRejectedError extends AccountingError {}
export type PosScope = { organizationId: string; companyId: string; branchId: string; actorUserId: string; cashier: boolean; manager: boolean };
export type Register = { id: string; name: string; currency: string; config: RegisterConfig };
export type Shift = { id: string; registerId: string; cashierId: string; status: string; openingCash: string; expectedCash: string | null; countedCash: string | null; variance: string | null; closeNote: string | null; reconcileNote: string | null };
export type Ticket = { id: string; shiftId: string; actorUserId: string; fingerprint: string; kind: string; originalId: string | null; currency: string; lines: ReceiptLine[]; tenders: Tender[]; net: string; tax: string; total: string; cash: string; card: string; change: string; entryId: string; salesOrderId: string | null; reason: string | null; createdAt: Date };
function fail(message: string, status = 409): never {
  throw new AccountingError(message, status);
}
function validateMoney<T>(calculate: () => T): T {
  try { return calculate(); } catch (error) { if (error instanceof Error) fail(error.message, 422); throw error; }
}
const where = (s: PosScope) => Prisma.sql`"organizationId"=${s.organizationId} AND "companyId"=${s.companyId} AND "branchId"=${s.branchId}`;
function requireCapability(s: PosScope, manager = false) { if (manager ? !s.manager : !s.cashier) fail("POS permission denied", 403); }
async function audit(tx: Tx, s: PosScope, entityType: string, entityId: string, payload: Prisma.InputJsonObject) {
  await tx.auditLog.create({ data: { organizationId: s.organizationId, branchId: s.branchId, actorUserId: s.actorUserId, action: "CREATE", entityType, entityId, payload } });
}
async function validateScope(tx: Tx, s: PosScope) {
  const branch = await tx.branch.findFirst({ where: { id: s.branchId, organizationId: s.organizationId, companyId: s.companyId, status: "ACTIVE" } });
  const membership = await tx.companyMembership.findFirst({ where: { companyId: s.companyId, organizationId: s.organizationId, userId: s.actorUserId, isActive: true } });
  if (!branch || !membership) fail("Active company membership and company branch required", 403);
}
async function register(tx: Tx, s: PosScope, id: string) {
  const rows = await tx.$queryRaw<Register[]>(Prisma.sql`SELECT * FROM "PosRegister" WHERE ${where(s)} AND id=${id}`);
  return rows[0] ?? fail("Register not found", 404);
}
async function shift(tx: Tx, s: PosScope, id: string, open = true) {
  const rows = await tx.$queryRaw<Shift[]>(Prisma.sql`SELECT *, "openingCash"::text, "expectedCash"::text, "countedCash"::text, variance::text FROM "PosShift" WHERE ${where(s)} AND id=${id} FOR UPDATE`);
  const value = rows[0] ?? fail("Shift not found", 404);
  if (open && value.status !== "OPEN") fail("Shift is closed");
  return value;
}
async function ticket(tx: Tx, s: PosScope, id: string) {
  const rows = await tx.$queryRaw<Ticket[]>(Prisma.sql`SELECT * FROM "PosTicket" WHERE ${where(s)} AND id=${id}`);
  return rows[0] ?? fail("Receipt not found", 404);
}
async function validateRegister(tx: Tx, s: PosScope, config: RegisterConfig) {
  const warehouse = await tx.warehouse.findFirst({ where: { id: config.warehouseId, organizationId: s.organizationId, branchId: s.branchId } });
  const journal = await tx.accountingJournal.findFirst({ where: { id: config.journalId, organizationId: s.organizationId, companyId: s.companyId, isActive: true, OR: [{ branchId: null }, { branchId: s.branchId }] } });
  const ids = [config.cashAccountId, config.cardAccountId, config.revenueAccountId, config.taxAccountId, config.inventoryAccountId, config.cogsAccountId, config.varianceAccountId];
  const accounts = await tx.account.findMany({ where: { id: { in: ids }, organizationId: s.organizationId, companyId: s.companyId, isActive: true, OR: [{ branchId: null }, { branchId: s.branchId }] } });
  if (!warehouse || !journal || ids.some(id => !accounts.some(a => a.id === id))) fail("Register warehouse, journal or accounts are unavailable in this company/branch", 422);
  const types = [[config.cashAccountId, "ASSET"], [config.cardAccountId, "ASSET"], [config.inventoryAccountId, "ASSET"], [config.revenueAccountId, "INCOME"], [config.taxAccountId, "LIABILITY"], [config.cogsAccountId, "EXPENSE"], [config.varianceAccountId, "EXPENSE"]];
  if (types.some(([id, type]) => accounts.find(a => a.id === id)?.type !== type)) fail("Register accounts must match their asset, income, liability and expense roles", 422);
  if (new Set([config.cashAccountId, config.cardAccountId, config.inventoryAccountId]).size !== 3) fail("Cash, card clearing and inventory accounts must be distinct", 422);
}
export async function posSnapshot(client: PrismaClient, s: PosScope, search = "") {
  await validateScope(client, s);
  const [registers, shifts, receipts, products, warehouses, accounts, journals] = await Promise.all([
    client.$queryRaw<Register[]>(Prisma.sql`SELECT * FROM "PosRegister" WHERE ${where(s)} ORDER BY name`),
    client.$queryRaw<Shift[]>(Prisma.sql`SELECT *, "openingCash"::text, "expectedCash"::text, "countedCash"::text, variance::text FROM "PosShift" WHERE ${where(s)} AND (${s.manager} OR "cashierId"=${s.actorUserId}) ORDER BY "openedAt" DESC LIMIT 50`),
    client.$queryRaw<Ticket[]>(Prisma.sql`SELECT * FROM "PosTicket" WHERE ${where(s)} AND (${s.manager} OR "actorUserId"=${s.actorUserId}) ORDER BY "createdAt" DESC, id DESC LIMIT 50`),
    // Legacy catalog has no companyId. Only explicit branch-owned products are safe to sell.
    client.product.findMany({ where: { organizationId: s.organizationId, branchId: s.branchId, isActive: true, OR: [{ name: { contains: search, mode: "insensitive" } }, { sku: { contains: search, mode: "insensitive" } }, { barcode: search }] }, select: { id: true, name: true, sku: true, barcode: true, salePrice: true, type: true }, orderBy: [{ name: "asc" }, { id: "asc" }], take: 40 }),
    s.manager ? client.warehouse.findMany({ where: { organizationId: s.organizationId, branchId: s.branchId }, select: { id: true, name: true } }) : [],
    s.manager ? client.account.findMany({ where: { organizationId: s.organizationId, companyId: s.companyId, isActive: true, OR: [{ branchId: null }, { branchId: s.branchId }] }, select: { id: true, name: true, code: true, type: true }, orderBy: { code: "asc" } }) : [],
    s.manager ? client.accountingJournal.findMany({ where: { organizationId: s.organizationId, companyId: s.companyId, isActive: true, OR: [{ branchId: null }, { branchId: s.branchId }] }, select: { id: true, name: true } }) : [],
  ]);
  const company = await client.company.findFirstOrThrow({ where: { id: s.companyId, organizationId: s.organizationId } });
  return { registers, shifts, receipts, products: products.map(p => ({ ...p, salePrice: money(p.salePrice, company.functionalCurrency).toString() })), warehouses, accounts, journals, currentUserId: s.actorUserId, scopeKey: `${s.organizationId}:${s.companyId}:${s.branchId}:${s.actorUserId}`, capabilities: { cashier: s.cashier, manager: s.manager } };
}
export async function getPosReceipt(client: PrismaClient, s: PosScope, id: string) {
  await validateScope(client, s);
  const value = await ticket(client, s, id);
  if (!s.manager && value.actorUserId !== s.actorUserId) fail("Receipt access denied", 403);
  return value;
}
async function sealCheckoutRejection(client: PrismaClient, s: PosScope, requestKey: string, reason: string) {
  return client.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${s.organizationId}, 0))::text`;
    await validateScope(tx, s);
    const committed = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT id FROM "PosTicket" WHERE ${where(s)} AND "requestKey"=${requestKey}`);
    if (committed.length) return false;
    const entityId = `${s.companyId}:${requestKey}`;
    if (!await tx.auditLog.findFirst({ where: { organizationId: s.organizationId, branchId: s.branchId, entityType: "PosCheckoutRejected", entityId }, select: { id: true } })) await audit(tx, s, "PosCheckoutRejected", entityId, { requestKey, reason });
    return true;
  });
}
export async function posCommand(client: PrismaClient, s: PosScope, value: unknown) {
  const parsed = commandSchema.safeParse(value);
  if (!parsed.success) {
    const reason = parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ");
    const raw = value as { action?: unknown; requestKey?: unknown } | null;
    if (s.cashier && raw?.action === "checkout" && typeof raw.requestKey === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(raw.requestKey) && await sealCheckoutRejection(client, s, raw.requestKey, reason)) throw new PosCheckoutRejectedError(reason, 422);
    fail(reason, 422);
  }
  const cmd = parsed.data;
  requireCapability(s, ["register", "return", "void", "reconcile"].includes(cmd.action));
  try { return await client.$transaction(async tx => {
    // Same lock order as shared Accounting; serializes POS stock and cash decisions per tenant.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${s.organizationId}, 0))::text`;
    await validateScope(tx, s);
    if (cmd.action === "register") {
      const { action: _action, ...config } = cmd; void _action;
      await validateRegister(tx, s, config);
      const company = await tx.company.findFirstOrThrow({ where: { id: s.companyId, organizationId: s.organizationId } });
      const id = randomUUID();
      await tx.$executeRaw`INSERT INTO "PosRegister" (id,"organizationId","companyId","branchId",name,currency,config) VALUES (${id},${s.organizationId},${s.companyId},${s.branchId},${config.name},${company.functionalCurrency},${JSON.stringify(config)}::jsonb)`;
      await audit(tx, s, "PosRegister", id, { config });
      return register(tx, s, id);
    }
    if (cmd.action === "open") {
      const reg = await register(tx, s, cmd.registerId);
      if (!new D(cmd.openingCash).equals(money(cmd.openingCash, reg.currency))) fail("Opening cash has invalid currency precision", 422);
      const existing = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "PosShift" WHERE status='OPEN' AND ("registerId"=${reg.id} OR ("organizationId"=${s.organizationId} AND "companyId"=${s.companyId} AND "cashierId"=${s.actorUserId}))`;
      if (existing.length) fail("Register or cashier already has an open shift");
      const id = randomUUID();
      await tx.$executeRaw`INSERT INTO "PosShift" (id,"organizationId","companyId","branchId","registerId","cashierId","openingCash") VALUES (${id},${s.organizationId},${s.companyId},${s.branchId},${reg.id},${s.actorUserId},${cmd.openingCash}::numeric)`;
      await audit(tx, s, "PosShift", id, { action: "OPEN", openingCash: cmd.openingCash });
      return shift(tx, s, id);
    }
    // A completed request replays its original receipt even after the shift closes.
    const fingerprint = createHash("sha256").update(JSON.stringify(cmd)).digest("hex");
    if ("requestKey" in cmd) {
      const rows = await tx.$queryRaw<Ticket[]>(Prisma.sql`SELECT * FROM "PosTicket" WHERE ${where(s)} AND "requestKey"=${cmd.requestKey}`);
      if (rows[0]) {
        if (rows[0].fingerprint !== fingerprint || rows[0].actorUserId !== s.actorUserId) fail("Checkout request key conflicts with another payload");
        return rows[0];
      }
      if (cmd.action === "checkout" && await tx.auditLog.findFirst({ where: { organizationId: s.organizationId, branchId: s.branchId, entityType: "PosCheckoutRejected", entityId: `${s.companyId}:${cmd.requestKey}` }, select: { id: true } })) throw new PosCheckoutRejectedError("This checkout key was rejected; correct the sale and use a new key", 422);
    }
    const sh = await shift(tx, s, cmd.shiftId, cmd.action !== "reconcile");
    const reg = await register(tx, s, sh.registerId);
    if (["close", "checkout", "quote"].includes(cmd.action) && sh.cashierId !== s.actorUserId) fail("Only the shift cashier may close or sell", 403);
    if (["return", "void"].includes(cmd.action) && sh.cashierId !== s.actorUserId) fail("Refunds require the manager's own open shift", 403);
    if (cmd.action === "close") {
      if (!new D(cmd.countedCash).equals(money(cmd.countedCash, reg.currency))) fail("Counted cash has invalid currency precision", 422);
      const totals = await tx.$queryRaw<{ cash: string }[]>`SELECT COALESCE(SUM(CASE WHEN kind='SALE' THEN cash ELSE -cash END),0)::text AS cash FROM "PosTicket" WHERE "shiftId"=${sh.id}`;
      const expected = new D(sh.openingCash).plus(totals[0].cash), variance = new D(cmd.countedCash).minus(expected);
      if (!variance.isZero() && cmd.note.length < 3) fail("Explain the cash discrepancy", 422);
      await tx.$executeRaw`UPDATE "PosShift" SET status='CLOSED',"closedAt"=NOW(),"countedCash"=${cmd.countedCash}::numeric,"expectedCash"=${expected.toString()}::numeric,variance=${variance.toString()}::numeric,"closeNote"=${cmd.note} WHERE id=${sh.id}`;
      await audit(tx, s, "PosShift", sh.id, { action: "CLOSE", expected: expected.toString(), counted: cmd.countedCash, variance: variance.toString(), note: cmd.note });
      return shift(tx, s, sh.id, false);
    }
    if (cmd.action === "reconcile") {
      if (sh.status === "RECONCILED") return sh;
      if (sh.status !== "CLOSED") fail("Close the shift before reconciliation");
      const variance = new D(sh.variance!), id = randomUUID(); let entryId: string | null = null;
      if (!variance.isZero()) {
        const positive = variance.gt(0), amount = variance.abs().toString();
        const entry = await postOperationalEntriesInTransaction(tx, { organizationId: s.organizationId, companyId: s.companyId, branchId: s.branchId, actorUserId: s.actorUserId, journalId: reg.config.journalId, date: new Date(), description: `POS shift discrepancy ${sh.id}: ${cmd.note}`, sourceType: "POS_SHIFT_VARIANCE", sourceId: sh.id, idempotencyKey: `pos-variance:${sh.id}`, lines: [{ accountId: reg.config.cashAccountId, debit: positive ? amount : "0", credit: positive ? "0" : amount }, { accountId: reg.config.varianceAccountId, debit: positive ? "0" : amount, credit: positive ? amount : "0" }] });
        entryId = entry.id;
      }
      await tx.$executeRaw`UPDATE "PosShift" SET status='RECONCILED',"reconciledAt"=NOW(),"reconciledById"=${s.actorUserId},"varianceEntryId"=${entryId},"reconcileNote"=${cmd.note} WHERE id=${sh.id}`;
      await audit(tx, s, "PosShift", sh.id, { action: "RECONCILE", note: cmd.note, entryId, auditId: id });
      return shift(tx, s, sh.id, false);
    }
    await validateRegister(tx, s, reg.config);
    return issue(tx, s, sh, reg, cmd, fingerprint);
  }, { timeout: 30000, maxWait: 15000 }); }
  catch (error) {
    if (cmd.action === "checkout" && error instanceof AccountingError && [409, 422].includes(error.status)) {
      // A failed transaction rolled back. Reserve its key under the same lock so
      // a delayed duplicate cannot commit after the client is allowed to edit.
      const rejected = await sealCheckoutRejection(client, s, cmd.requestKey, error.message);
      if (rejected) throw new PosCheckoutRejectedError(error.message, error.status);
    }
    throw error;
  }
}

async function issue(tx: Tx, s: PosScope, sh: Shift, reg: Register, cmd: Extract<Command, { action: "checkout" | "quote" | "return" | "void" }>, fingerprint: string) {
  const id = randomUUID(), correction = cmd.action === "return" || cmd.action === "void";
  let lines: ReceiptLine[], tenders: Tender[], original: Ticket | null = null;
  if (cmd.action === "checkout" || cmd.action === "quote") {
    if (new Set(cmd.lines.map(l => l.productId)).size !== cmd.lines.length) fail("Combine duplicate products into one cart line", 422);
    lines = [];
    for (const line of cmd.lines) {
      const product = await tx.product.findFirst({ where: { id: line.productId, organizationId: s.organizationId, branchId: s.branchId, isActive: true } });
      if (!product) fail("Product not found in this branch", 422);
      let rate = "0";
      if (product.taxRateId) {
        const tax = await tx.taxRate.findFirst({ where: { id: product.taxRateId, organizationId: s.organizationId, isActive: true, OR: [{ branchId: null }, { branchId: s.branchId }] } });
        if (!tax || tax.rate.lt(0) || tax.rate.gt(100)) fail("Product tax rate is unavailable or invalid", 422);
        rate = tax.rate.toString();
      }
      const price = line.unitPrice ?? money(product.salePrice, reg.currency).toString();
      const changed = !new D(price).equals(money(product.salePrice, reg.currency)) || new D(line.discount).gt(0);
      if (changed && (!s.manager || !cmd.reason)) fail("Price overrides and discounts require a manager and reason", 403);
      if (!new D(price).equals(money(price, reg.currency))) fail("Price has invalid currency precision", 422);
      lines.push(validateMoney(() => priceLine({ productId: product.id, name: product.name, quantity: line.quantity, unitPrice: price, discount: line.discount, costPrice: product.type === "STORABLE" ? product.costPrice.toString() : "0", stockTracked: product.type === "STORABLE", taxPercent: rate }, reg.currency)));
    }
    tenders = cmd.action === "quote" ? [] : cmd.tenders;
  } else {
    original = await ticket(tx, s, cmd.ticketId);
    const originalShift = await shift(tx, s, original.shiftId, false);
    if (originalShift.registerId !== reg.id) fail("Use the original register for a return or void", 422);
    if (original.kind !== "SALE" || original.currency !== reg.currency) fail("Only an original sale in this currency can be corrected", 422);
    const previous = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "PosTicket" WHERE "originalId"=${original.id}`;
    if (previous.length) fail("Sale has already been returned or voided");
    lines = original.lines;
    tenders = original.tenders.map(t => ({ method: t.method, amount: t.amount, ...(t.method === "CARD" ? { reference: cmd.cardRefundReference } : {}) }));
  }
  const sum = (key: "net" | "tax" | "total") => lines.reduce((v, l) => v.plus(l[key]), new D(0)).toString();
  const net = sum("net"), tax = sum("tax"), total = sum("total");
  if (new D(total).lte(0)) fail("A receipt must have a positive total", 422);
  if (cmd.action === "quote") return { lines, net, tax, total, currency: reg.currency };
  const totals = validateMoney(() => tenderTotals(tenders, total, reg.currency));
  if (new D(totals.card).gt(0) && (reg.config.cardMode !== "EXTERNAL" || tenders.some(t => t.method === "CARD" && !t.reference))) fail("Record a completed external card payment/refund reference; live processing is not configured", 422);
  if (reg.config.fiscalMode === "EXTERNAL" && !cmd.fiscalReference) fail("A fiscal provider receipt reference is required", 422);
  if (correction && new D(totals.cash).gt(0)) {
    const balances = await tx.$queryRaw<{ cash: string }[]>`SELECT COALESCE(SUM(CASE WHEN kind='SALE' THEN cash ELSE -cash END),0)::text AS cash FROM "PosTicket" WHERE "shiftId"=${sh.id}`;
    if (new D(sh.openingCash).plus(balances[0].cash).lt(totals.cash)) fail("Insufficient cash in the refund shift");
  }
  let cost = new D(0);
  for (const line of lines) {
    const product = await tx.product.findFirst({ where: { id: line.productId, organizationId: s.organizationId, branchId: s.branchId } });
    if (!product) fail("Receipt product is no longer available in this branch", 422);
    if (!(line.stockTracked ?? product.type === "STORABLE")) continue;
    const stock = await tx.$queryRaw<{ available: string }[]>`SELECT COALESCE(SUM(CASE WHEN "toWarehouseId"=${reg.config.warehouseId} THEN quantity ELSE 0 END - CASE WHEN "fromWarehouseId"=${reg.config.warehouseId} THEN quantity ELSE 0 END),0)::text AS available FROM "StockMove" WHERE "organizationId"=${s.organizationId} AND "branchId"=${s.branchId} AND "productId"=${product.id}`;
    if (!correction && new D(stock[0].available).lt(line.quantity)) fail(`Insufficient stock for ${line.name}`);
    cost = cost.plus(money(new D(line.quantity).times(line.costPrice), reg.currency));
    await tx.stockMove.create({ data: { organizationId: s.organizationId, branchId: s.branchId, productId: product.id, fromWarehouseId: correction ? null : reg.config.warehouseId, toWarehouseId: correction ? reg.config.warehouseId : null, type: correction ? "IN" : "OUT", quantity: line.quantity, unitCost: line.costPrice, reference: `POS ${correction ? cmd.action.toUpperCase() : "SALE"}`, referenceId: id } });
  }
  const postingLines = [
    { accountId: reg.config.cashAccountId, debit: totals.cash, credit: "0" },
    { accountId: reg.config.cardAccountId, debit: totals.card, credit: "0" },
    { accountId: reg.config.revenueAccountId, debit: "0", credit: net },
    { accountId: reg.config.taxAccountId, debit: "0", credit: tax },
    { accountId: reg.config.cogsAccountId, debit: cost.toString(), credit: "0" },
    { accountId: reg.config.inventoryAccountId, debit: "0", credit: cost.toString() },
  ].filter(l => new D(l.debit).gt(0) || new D(l.credit).gt(0));
  let entry: { id: string };
  if (original) {
    const reversals = await reverseOperationalEntriesInTransaction(tx, { organizationId: s.organizationId, companyId: s.companyId, branchId: s.branchId, actorUserId: s.actorUserId, date: new Date(), reason: `POS ${cmd.action} ${id}: ${cmd.reason}`, sourceType: "POS_SALE", sourceId: original.id });
    const originalEntry = await tx.journalEntry.findFirstOrThrow({ where: { id: original.entryId, organizationId: s.organizationId, companyId: s.companyId } });
    entry = { id: reversals.find(r => r.bookId === originalEntry.bookId)!.entryId };
  } else {
    entry = await postOperationalEntriesInTransaction(tx, { organizationId: s.organizationId, companyId: s.companyId, branchId: s.branchId, actorUserId: s.actorUserId, journalId: reg.config.journalId, date: new Date(), description: `POS checkout ${id}`, reference: id, sourceType: "POS_SALE", sourceId: id, idempotencyKey: `pos:${s.companyId}:${cmd.requestKey}`, lines: postingLines });
  }
  let salesOrderId: string | null = null;
  if (!correction) {
    let customer = await tx.customer.findFirst({ where: { organizationId: s.organizationId, branchId: s.branchId, name: "POS walk-in", isActive: true } });
    customer ??= await tx.customer.create({ data: { organizationId: s.organizationId, branchId: s.branchId, name: "POS walk-in", currency: reg.currency } });
    const sale = await tx.salesOrder.create({ data: { organizationId: s.organizationId, branchId: s.branchId, customerId: customer.id, reference: id, status: "DELIVERED", currency: reg.currency, totalAmount: total, taxAmount: tax, discountAmount: lines.reduce((v, l) => v.plus(l.discount), new D(0)), confirmedAt: new Date(), createdById: s.actorUserId, lines: { create: lines.map(l => ({ organizationId: s.organizationId, branchId: s.branchId, productId: l.productId, description: l.name, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, taxAmount: l.tax, totalAmount: l.total, deliveredQty: l.quantity })) } } });
    salesOrderId = sale.id;
  } else if (original?.salesOrderId) {
    await tx.salesOrder.updateMany({ where: { id: original.salesOrderId, organizationId: s.organizationId, branchId: s.branchId }, data: { status: "CANCELLED", notes: `POS ${cmd.action}: ${id}; ${cmd.reason}` } });
  }
  const kind = cmd.action === "checkout" ? "SALE" : cmd.action.toUpperCase();
  await tx.$executeRaw`INSERT INTO "PosTicket" (id,"organizationId","companyId","branchId","shiftId","actorUserId","requestKey",fingerprint,kind,"originalId",currency,net,tax,total,cash,card,"change",lines,tenders,reason,"fiscalReference","entryId","salesOrderId") VALUES (${id},${s.organizationId},${s.companyId},${s.branchId},${sh.id},${s.actorUserId},${cmd.requestKey},${fingerprint},${kind},${original?.id ?? null},${reg.currency},${net}::numeric,${tax}::numeric,${total}::numeric,${totals.cash}::numeric,${totals.card}::numeric,${totals.change}::numeric,${JSON.stringify(lines)}::jsonb,${JSON.stringify(tenders)}::jsonb,${cmd.reason ?? null},${cmd.fiscalReference ?? null},${entry.id},${salesOrderId})`;
  await audit(tx, s, "PosTicket", id, { kind, originalId: original?.id ?? null, requestKey: cmd.requestKey, entryId: entry.id, reason: cmd.reason ?? null });
  return ticket(tx, s, id);
}
