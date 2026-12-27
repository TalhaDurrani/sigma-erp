import { withFinanceRoute, financeAllowed } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";
import { AccountingError } from "@/modules/accounting/service";
import { getPosReceipt, posCommand, posSnapshot, PosCheckoutRejectedError, type PosScope } from "@/modules/pos/service";

async function handle(request: Request, mutation: boolean) {
  return withFinanceRoute(request, { module: "sales", permission: PERMISSIONS.POS_VIEW, mutation }, async context => {
    const branchId = context.currentUser.branchId;
    if (!branchId) return Response.json({ error: "Select an active company branch to use POS" }, { status: 409 });
    const scope: PosScope = { organizationId: context.orgId, companyId: context.companyId, branchId, actorUserId: context.currentUser.id, cashier: financeAllowed(context, PERMISSIONS.POS_CASHIER), manager: financeAllowed(context, PERMISSIONS.POS_MANAGER) };
    try {
      if (mutation) {
        let body: unknown;
        try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        return Response.json({ result: await posCommand(context.tenantPrisma, scope, body) });
      }
      const url = new URL(request.url), receiptId = url.searchParams.get("receipt");
      if (receiptId) return Response.json({ receipt: await getPosReceipt(context.tenantPrisma, scope, receiptId) });
      return Response.json(await posSnapshot(context.tenantPrisma, scope, (url.searchParams.get("q") ?? "").slice(0, 120)));
    } catch (error) {
      if (error instanceof PosCheckoutRejectedError) return Response.json({ error: error.message, checkoutRejected: true }, { status: error.status });
      if (error instanceof AccountingError) throw error;
      if (error instanceof Error && /discount|Tenders|Tender|Cash received/.test(error.message)) return Response.json({ error: error.message }, { status: 422 });
      console.error("POS request failed", error instanceof Error ? error.name : "Unknown error");
      return Response.json({ error: "POS operation failed. No partial checkout was committed. Retry with the same checkout key." }, { status: 500 });
    }
  });
}
export async function GET(request: Request) { return handle(request, false); }
export async function POST(request: Request) { return handle(request, true); }
