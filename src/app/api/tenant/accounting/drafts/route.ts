import { z } from "zod";
import { withFinanceRoute, type FinanceRouteContext } from "@/modules/accounting/company-context";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { saveJournalDraft, journalCommand, journalPreview, type JournalScope } from "@/modules/accounting/journal-workflow";
import { jsonSafe } from "@/modules/accounting/serializers";
import { parsePagination, pageResult } from "@/lib/pagination";

function scope(c: FinanceRouteContext): JournalScope { return { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: c.currentUser.roleName === "Admin" ? undefined : c.currentUser.branchId, actorUserId: c.currentUser.id }; }
const commandSchema = z.object({ id: z.string().uuid(), action: z.enum(["submit", "approve", "reject", "post", "cancel", "preview"]), reason: z.string().trim().max(500).optional() });
export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => {
    const { limit, cursor } = parsePagination(request.url);
    const rows = await c.tenantPrisma.journalDraft.findMany({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, ...(c.currentUser.roleName === "Admin" ? {} : { branchId: c.currentUser.branchId }) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    const ids = rows.map(r => r.id);
    const audit = await c.tenantPrisma.auditLog.findMany({ where: { organizationId: c.orgId, entityType: "JournalDraft", entityId: { in: ids } }, select: { id: true, entityId: true, actorUserId: true, action: true, createdAt: true, payload: true }, orderBy: { createdAt: "asc" } });
    return Response.json(jsonSafe({ ...pageResult(rows, limit), audit, actorUserId: c.currentUser.id }));
  });
}
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_PREPARE, mutation: true }, async c => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Journal payload required" }, { status: 422 });
    const key = z.string().min(8).max(120).safeParse(body.idempotencyKey);
    if (!key.success) return Response.json({ error: "A stable idempotencyKey is required to prepare a journal" }, { status: 422 });
    const saved = await saveJournalDraft(c.tenantPrisma, scope(c), { ...body, branchId: c.currentUser.roleName === "Admin" ? body.branchId ?? c.currentUser.branchId : c.currentUser.branchId }, undefined, "MANUAL", `manual:${key.data}`);
    return Response.json(jsonSafe(saved), { status: 201 });
  });
}
export async function PUT(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_PREPARE, mutation: true }, async c => {
    const body = await request.json().catch(() => null);
    const identity = z.object({ id: z.string().uuid(), revision: z.number().int().positive() }).safeParse(body);
    if (!identity.success) return Response.json({ error: "Draft id and revision required" }, { status: 422 });
    const saved = await saveJournalDraft(c.tenantPrisma, scope(c), { ...body, branchId: c.currentUser.roleName === "Admin" ? body.branchId ?? c.currentUser.branchId : c.currentUser.branchId }, identity.data);
    return Response.json(jsonSafe(saved));
  });
}
export async function PATCH(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW, mutation: true }, async c => {
    const parsed = commandSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid journal action" }, { status: 422 });
    const { action, id, reason } = parsed.data;
    const permission = action === "approve" || action === "reject" ? PERMISSIONS.ACCOUNTING_APPROVE : action === "post" ? PERMISSIONS.ACCOUNTING_POST : action === "preview" ? PERMISSIONS.ACCOUNTING_VIEW : PERMISSIONS.ACCOUNTING_PREPARE;
    const denied = c.currentUser.permissions[permission] === false || c.currentUser.permissions["*"] === false;
    if (denied || (c.currentUser.roleName !== "Admin" && !hasPermission(c.currentUser.permissions, permission))) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (action === "preview") {
      const draft = await c.tenantPrisma.journalDraft.findFirst({ where: { id, organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, ...(c.currentUser.roleName === "Admin" ? {} : { branchId: c.currentUser.branchId }) } });
      if (!draft) return Response.json({ error: "Journal draft not found" }, { status: 404 });
      return Response.json(jsonSafe(await c.tenantPrisma.$transaction(tx => journalPreview(tx, scope(c), draft.payload))));
    }
    return Response.json(jsonSafe(await journalCommand(c.tenantPrisma, scope(c), id, action, reason)));
  });
}
