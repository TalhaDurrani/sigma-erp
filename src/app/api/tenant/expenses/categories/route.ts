import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";
import { expenseCategorySchema } from "@/modules/expenses/schemas";

export async function GET(request: Request) {
  return withFinanceRoute(request, { module: "expenses", permission: PERMISSIONS.EXPENSES_VIEW }, async ({ tenantPrisma, orgId, companyId, session }) => {
    const categories = await tenantPrisma.expenseCategory.findMany({
      where: { organizationId: orgId, isActive: true, debitAccount: { companyId }, ...(session.roleName === "Admin" ? {} : { OR: [{ branchId: null }, { branchId: session.branchId }] }) },
      include: { debitAccount: { select: { code: true, name: true } }, defaultTax: true }, orderBy: { name: "asc" },
    });
    return Response.json(categories);
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { module: "expenses", permission: PERMISSIONS.EXPENSES_CONFIG_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, companyId, session }) => {
    const parsed = expenseCategorySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid category", issues: parsed.error.flatten() }, { status: 422 });
    const account = await tenantPrisma.account.findFirst({ where: { id: parsed.data.debitAccountId, organizationId: orgId, companyId, type: "EXPENSE", isActive: true } });
    if (!account) return Response.json({ error: "Expense account not found" }, { status: 422 });
    const category = await tenantPrisma.expenseCategory.create({ data: { organizationId: orgId, branchId: session.roleName === "Admin" ? null : session.branchId, ...parsed.data } });
    return Response.json(category, { status: 201 });
  });
}
