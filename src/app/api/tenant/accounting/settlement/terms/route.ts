import { PERMISSIONS } from "@/lib/permissions";
import { financeAllowed, withFinanceRoute } from "@/modules/accounting/company-context";
import { settlementTermInput } from "@/modules/accounting/settlement-input";
import { createSettlementTerm } from "@/modules/accounting/settlement-service";
import { jsonSafe } from "@/modules/accounting/serializers";

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async c => {
    if (!financeAllowed(c, PERMISSIONS.ACCOUNTING_CONFIG_MANAGE)) return Response.json({ error: "Forbidden" }, { status: 403 });
    const input = settlementTermInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return Response.json({ error: input.error.issues[0]?.message ?? "Payment term is invalid" }, { status: 422 });
    const saved = await createSettlementTerm(c.tenantPrisma, {
      organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: c.currentUser.branchId, actorUserId: c.currentUser.id,
    }, input.data);
    return Response.json(jsonSafe(saved), { status: 201 });
  });
}
