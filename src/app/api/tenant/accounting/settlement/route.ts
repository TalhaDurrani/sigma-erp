import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { financeAllowed, withFinanceRoute, type FinanceRouteContext } from "@/modules/accounting/company-context";
import { settlementCommandSchema, settlementDate, settlementInput, type SettlementScope } from "@/modules/accounting/settlement-input";
import { prepareSettlement, previewSettlement, settlementCommand, settlementWorkspace } from "@/modules/accounting/settlement-service";
import { AccountingError } from "@/modules/accounting/service";
import { jsonSafe } from "@/modules/accounting/serializers";

function scope(c: FinanceRouteContext): SettlementScope {
  return { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: c.currentUser.branchId, actorUserId: c.currentUser.id };
}

function permission(c: FinanceRouteContext, value: Parameters<typeof financeAllowed>[1]) {
  if (!financeAllowed(c, value)) throw new AccountingError("Forbidden", 403);
}

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => {
    const queryDate = new URL(request.url).searchParams.get("asOf");
    const parsed = settlementDate.safeParse(queryDate ?? new Date().toISOString().slice(0, 10));
    if (!parsed.success) return Response.json({ error: "Use an ISO accounting date" }, { status: 422 });
    const result = await settlementWorkspace(c.tenantPrisma, scope(c), new Date(parsed.data));
    return Response.json(jsonSafe({ ...result, capabilities: {
      prepare: financeAllowed(c, PERMISSIONS.ACCOUNTING_PREPARE),
      approve: financeAllowed(c, PERMISSIONS.ACCOUNTING_APPROVE),
      post: financeAllowed(c, PERMISSIONS.ACCOUNTING_POST),
      pay: financeAllowed(c, PERMISSIONS.ACCOUNTING_SETTLEMENT_PAY),
      configure: financeAllowed(c, PERMISSIONS.ACCOUNTING_CONFIG_MANAGE),
    } }));
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_PREPARE, mutation: true }, async c => {
    permission(c, PERMISSIONS.ACCOUNTING_PREPARE);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Settlement payload required" }, { status: 422 });
    const { requestKey, action, ...payload } = body;
    const input = settlementInput.safeParse(payload);
    if (!input.success) return Response.json({ error: input.error.issues[0]?.message ?? "Settlement payload is invalid" }, { status: 422 });
    if (action === "preview") return Response.json(jsonSafe(await previewSettlement(c.tenantPrisma, scope(c), input.data)));
    const key = z.string().trim().min(8).max(120).safeParse(requestKey);
    if (action !== undefined || !key.success) return Response.json({ error: "A stable settlement requestKey is required" }, { status: 422 });
    return Response.json(jsonSafe(await prepareSettlement(c.tenantPrisma, scope(c), input.data, key.data)), { status: 201 });
  });
}

export async function PATCH(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW, mutation: true }, async c => {
    const parsed = settlementCommandSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Settlement command is invalid" }, { status: 422 });
    const { action } = parsed.data;
    const result = await settlementCommand(c.tenantPrisma, scope(c), parsed.data, kind => {
      if (action === "submit" || action === "cancel") permission(c, PERMISSIONS.ACCOUNTING_PREPARE);
      if (action === "approve") permission(c, PERMISSIONS.ACCOUNTING_APPROVE);
      if (action === "post" || action === "reverse") {
        permission(c, kind === "PAYMENT" || kind === "REFUND" ? PERMISSIONS.ACCOUNTING_SETTLEMENT_PAY : PERMISSIONS.ACCOUNTING_POST);
      }
    });
    return Response.json(jsonSafe(result));
  });
}
