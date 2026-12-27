import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "Invalid calendar date");
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(2).max(100), from: day, to: day }),
  z.object({ action: z.enum(["close", "reopen"]), id: z.string().uuid() }),
]);
export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async ({ tenantPrisma, orgId, companyId, bookId }) =>
    Response.json(await tenantPrisma.fiscalPeriod.findMany({ where: { organizationId: orgId, companyId, bookId }, orderBy: { startsAt: "desc" } })));
}
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW, mutation: true }, async ({ tenantPrisma, orgId, companyId, bookId, currentUser }) => {
    const parsed = command.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid period command", issues: parsed.error.flatten() }, { status: 422 });
    const input = parsed.data;
    const permission = input.action === "create" ? PERMISSIONS.ACCOUNTING_CONFIG_MANAGE : PERMISSIONS.ACCOUNTING_CLOSE;
    if (currentUser.permissions[permission] === false || currentUser.permissions["*"] === false || (currentUser.roleName !== "Admin" && !hasPermission(currentUser.permissions, permission))) return Response.json({ error: "Forbidden" }, { status: 403 });
    return tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${orgId}, 0))::text`;
      if (input.action === "create") {
        const startsAt = new Date(input.from), endsAt = new Date(input.to + "T23:59:59.999Z");
        if (startsAt > endsAt) return Response.json({ error: "Period end precedes start" }, { status: 422 });
        const overlap = await tx.fiscalPeriod.findFirst({ where: { organizationId: orgId, companyId, bookId, OR: [{ name: input.name }, { startsAt: { lte: endsAt }, endsAt: { gte: startsAt } }] } });
        if (overlap) return Response.json({ error: "Period name or dates overlap an existing period" }, { status: 409 });
        const saved = await tx.fiscalPeriod.create({ data: { organizationId: orgId, companyId, bookId, name: input.name, startsAt, endsAt } });
        await tx.auditLog.create({ data: { organizationId: orgId, actorUserId: currentUser.id, action: "CREATE", entityType: "FiscalPeriod", entityId: saved.id } });
        return Response.json(saved, { status: 201 });
      }
      const period = await tx.fiscalPeriod.findFirst({ where: { id: input.id, organizationId: orgId, companyId, bookId } });
      if (!period) return Response.json({ error: "Period not found" }, { status: 404 });
      if (input.action === "close") {
        const drafts = await tx.journalEntry.count({ where: { organizationId: orgId, companyId, bookId, status: "DRAFT", date: { gte: period.startsAt, lte: period.endsAt } } });
        if (drafts) return Response.json({ error: "Post or cancel all draft journals before closing" }, { status: 409 });
        const prepared = await tx.journalDraft.findMany({ where: { organizationId: orgId, companyId, bookId, status: { in: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] } }, select: { payload: true } });
        const pending = prepared.some(draft => {
          const date = new Date((draft.payload as { date?: string }).date ?? "");
          return !Number.isFinite(date.valueOf()) || (date >= period.startsAt && date <= period.endsAt);
        });
        if (pending) return Response.json({ error: "Resolve or cancel prepared journals in this period before closing" }, { status: 409 });
        const dateRange = { gte: period.startsAt, lte: period.endsAt };
        const [taxDocuments, fxRuns, settlements] = await Promise.all([
          tx.financeTaxDocument.count({ where: { organizationId: orgId, companyId, accountingDate: dateRange, status: { in: ["DRAFT", "SUBMITTED", "APPROVED"] } } }),
          tx.financeFxRun.count({ where: { organizationId: orgId, companyId, bookId, accountingDate: dateRange, status: { in: ["SUBMITTED", "APPROVED"] } } }),
          tx.settlementOperation.count({ where: { organizationId: orgId, companyId, date: dateRange, status: { in: ["DRAFT", "SUBMITTED", "APPROVED"] } } }),
        ]);
        if (taxDocuments || fxRuns || settlements) {
          return Response.json({ error: "Resolve open tax adjustments, FX valuations and settlements in this period before closing", taxDocuments, fxRuns, settlements }, { status: 409 });
        }
      }
      const saved = await tx.fiscalPeriod.update({ where: { id: period.id }, data: { status: input.action === "close" ? "CLOSED" : "OPEN", closedAt: input.action === "close" ? new Date() : null } });
      await tx.auditLog.create({ data: { organizationId: orgId, actorUserId: currentUser.id, action: input.action.toUpperCase(), entityType: "FiscalPeriod", entityId: period.id } });
      return Response.json(saved);
    });
  });
}

