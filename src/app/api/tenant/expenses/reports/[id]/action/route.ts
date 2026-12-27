import { withFinanceRoute } from "@/modules/accounting/company-context";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { expenseActionSchema } from "@/modules/expenses/schemas";
import { AccountingError } from "@/modules/accounting/service";
import { jsonSafe } from "@/modules/accounting/serializers";
import { decideExpenseReport, payExpenseReport, postExpenseReport, submitExpenseReport } from "@/modules/expenses/service";

export async function POST(request: Request, route: { params: Promise<{ id: string }> }) {
  return withFinanceRoute(request, { module: "expenses", permission: PERMISSIONS.EXPENSES_VIEW, mutation: true }, async (context) => {
    const parsed = expenseActionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid action", issues: parsed.error.flatten() }, { status: 422 });
    const { id } = await route.params;
    const isAdmin = context.currentUser.roleName === "Admin";
    const accessibleReport = await context.tenantPrisma.expenseReport.findFirst({
      where: { id, organizationId: context.orgId, ...(isAdmin ? {} : { branchId: context.currentUser.branchId }) },
      select: { id: true, branchId: true },
    });
    if (!accessibleReport) return Response.json({ error: "Expense report not found" }, { status: 404 });
    if (!accessibleReport.branchId || !await context.tenantPrisma.branch.findFirst({ where: { id: accessibleReport.branchId, companyId: context.companyId, organizationId: context.orgId } })) return Response.json({ error: "Expense report not found in selected company" }, { status: 404 });
    const allowed = (permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => context.currentUser.permissions[permission] !== false && context.currentUser.permissions["*"] !== false && (isAdmin || hasPermission(context.currentUser.permissions, permission));
    try {
      if (parsed.data.action === "submit") {
        if (!allowed(PERMISSIONS.EXPENSES_CREATE)) return Response.json({ error: "Forbidden" }, { status: 403 });
        return Response.json(jsonSafe(await submitExpenseReport(context.tenantPrisma, { organizationId: context.orgId, companyId: context.companyId, reportId: id, actorUserId: context.currentUser.id, isAdmin })));
      }
      if (parsed.data.action === "approve" || parsed.data.action === "refuse") {
        if (!allowed(PERMISSIONS.EXPENSES_APPROVE)) return Response.json({ error: "Forbidden" }, { status: 403 });
        return Response.json(jsonSafe(await decideExpenseReport(context.tenantPrisma, {
          organizationId: context.orgId, companyId: context.companyId, reportId: id, actorUserId: context.currentUser.id, isAdmin,
          approve: parsed.data.action === "approve", reason: parsed.data.action === "refuse" ? parsed.data.reason : undefined,
        })));
      }
      if (parsed.data.action === "post") {
        if (!allowed(PERMISSIONS.EXPENSES_POST)) return Response.json({ error: "Forbidden" }, { status: 403 });
        const organization = await context.tenantPrisma.organization.findUnique({ where: { id: context.orgId }, select: { currency: true } });
        return Response.json(jsonSafe(await postExpenseReport(context.tenantPrisma, {
          organizationId: context.orgId, companyId: context.companyId, reportId: id, journalId: parsed.data.journalId,
          actorUserId: context.currentUser.id, currency: organization?.currency ?? "USD", idempotencyKey: parsed.data.idempotencyKey,
        })));
      }
      if (parsed.data.action === "pay") {
        if (!allowed(PERMISSIONS.EXPENSES_PAY)) return Response.json({ error: "Forbidden" }, { status: 403 });
        return Response.json(jsonSafe(await payExpenseReport(context.tenantPrisma, {
          organizationId: context.orgId, companyId: context.companyId, reportId: id, journalId: parsed.data.journalId, accountId: parsed.data.accountId,
          actorUserId: context.currentUser.id, idempotencyKey: parsed.data.idempotencyKey,
        })));
      }
      const report = await context.tenantPrisma.expenseReport.findFirst({ where: { id, organizationId: context.orgId } });
      if (!report) throw new AccountingError("Expense report not found", 404);
      if (!isAdmin && report.employeeUserId !== context.currentUser.id) throw new AccountingError("Forbidden", 403);
      if (report.status !== "REFUSED") throw new AccountingError("Only refused reports can return to draft", 409);
      const saved = await context.tenantPrisma.expenseReport.update({ where: { id }, data: { status: "DRAFT" } });
      await context.tenantPrisma.expense.updateMany({ where: { reportId: id }, data: { status: "DRAFT" } });
      return Response.json(jsonSafe(saved));
    } catch (error) {
      if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  });
}
