import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";

const schema = z.object({ requireJournalApproval: z.boolean(), roundingAccountId: z.string().uuid().nullable(), reason: z.string().trim().min(10).max(500) });
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, companyId, currentUser }) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Provide accounting controls and a reason of at least ten characters" }, { status: 422 });
    const input = parsed.data;
    return tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${orgId}, 0))::text`;
      if (input.roundingAccountId && !await tx.account.findFirst({ where: { id: input.roundingAccountId, organizationId: orgId, companyId, branchId: null, isActive: true, type: { in: ["INCOME", "EXPENSE"] } } })) return Response.json({ error: "Choose an active shared income/expense rounding account in this company" }, { status: 422 });
      const settings = await tx.accountingSettings.findFirst({ where: { organizationId: orgId, companyId } });
      if (!settings) return Response.json({ error: "Configure accounting first" }, { status: 409 });
      const saved = await tx.accountingSettings.update({ where: { id: settings.id }, data: { requireJournalApproval: input.requireJournalApproval, roundingAccountId: input.roundingAccountId } });
      await tx.auditLog.create({ data: { organizationId: orgId, actorUserId: currentUser.id, entityType: "AccountingSettings", entityId: settings.id, action: "UPDATE_CONTROLS", payload: { previousApprovalRequired: settings.requireJournalApproval, approvalRequired: input.requireJournalApproval, roundingAccountId: input.roundingAccountId, reason: input.reason } } });
      return Response.json(saved);
    });
  });
}
