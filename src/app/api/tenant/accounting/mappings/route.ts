import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
const schema = z.object({ eventType: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,79}$/), sourceAccountId: z.string().uuid(), targetAccountId: z.string().uuid(), validFrom: day, validTo: day.nullable().optional(), reason: z.string().trim().min(10).max(500) });
export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => {
    const mappings = await c.tenantPrisma.bookAccountMapping.findMany({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId }, orderBy: [{ eventType: "asc" }, { validFrom: "desc" }] });
    const accounts = await c.tenantPrisma.account.findMany({ where: { organizationId: c.orgId, companyId: c.companyId, id: { in: mappings.flatMap(m => [m.sourceAccountId, m.targetAccountId]) } }, select: { id: true, code: true, name: true } });
    return Response.json(mappings.map(m => ({ ...m, source: accounts.find(a => a.id === m.sourceAccountId), target: accounts.find(a => a.id === m.targetAccountId) })));
  });
}
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async c => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid effective account mapping", issues: parsed.error.flatten() }, { status: 422 });
    const input = parsed.data, validFrom = new Date(input.validFrom), validTo = input.validTo ? new Date(input.validTo + "T23:59:59.999Z") : null;
    if (validTo && validTo < validFrom) return Response.json({ error: "Effective end precedes start" }, { status: 422 });
    return c.tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${c.orgId}, 0))::text`;
      const ids = [...new Set([input.sourceAccountId, input.targetAccountId])];
      if (await tx.account.count({ where: { id: { in: ids }, organizationId: c.orgId, companyId: c.companyId, branchId: null, isActive: true } }) !== ids.length) return Response.json({ error: "Mappings require active shared accounts in the selected company" }, { status: 422 });
      const conflict = await tx.bookAccountMapping.findFirst({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, eventType: input.eventType, sourceAccountId: input.sourceAccountId, validFrom: { lte: validTo ?? new Date("9999-12-31") }, OR: [{ validTo: null }, { validTo: { gte: validFrom } }] } });
      if (conflict) return Response.json({ error: "An effective mapping overlaps these dates; end the earlier rule before adding its successor" }, { status: 409 });
      const saved = await tx.bookAccountMapping.create({ data: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, eventType: input.eventType, sourceAccountId: input.sourceAccountId, targetAccountId: input.targetAccountId, validFrom, validTo, createdById: c.currentUser.id } });
      await tx.auditLog.create({ data: { organizationId: c.orgId, actorUserId: c.currentUser.id, entityType: "BookAccountMapping", entityId: saved.id, action: "CREATE", payload: { reason: input.reason, eventType: input.eventType, sourceAccountId: input.sourceAccountId, targetAccountId: input.targetAccountId, bookId: c.bookId } } });
      return Response.json(saved, { status: 201 });
    });
  });
}
export async function PATCH(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async c => {
    const parsed = z.object({ id: z.string().uuid(), validTo: day, reason: z.string().trim().min(10).max(500) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Mapping id, effective end and reason required" }, { status: 422 });
    const input = parsed.data, validTo = new Date(input.validTo + "T23:59:59.999Z");
    return c.tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${c.orgId}, 0))::text`;
      const mapping = await tx.bookAccountMapping.findFirst({ where: { id: input.id, organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId } });
      if (!mapping) return Response.json({ error: "Mapping not found" }, { status: 404 });
      const latest = await tx.journalEntry.findFirst({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, status: { in: ["POSTED", "REVERSED"] } }, orderBy: { date: "desc" }, select: { date: true } });
      if (validTo < mapping.validFrom || validTo < new Date() || (latest && validTo < latest.date) || (mapping.validTo && validTo > mapping.validTo)) return Response.json({ error: "Only prospective shortening of a mapping is allowed; posted accounting history must remain covered" }, { status: 409 });
      const saved = await tx.bookAccountMapping.update({ where: { id: mapping.id }, data: { validTo } });
      await tx.auditLog.create({ data: { organizationId: c.orgId, actorUserId: c.currentUser.id, entityType: "BookAccountMapping", entityId: mapping.id, action: "END_RULE", payload: { validTo: validTo.toISOString(), reason: input.reason } } });
      return Response.json(saved);
    });
  });
}
