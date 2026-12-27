import { Prisma } from "../../../../../../prisma/generated/tenant";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { parsePagination, pageResult } from "@/lib/pagination";
import { PERMISSIONS } from "@/lib/permissions";
import { expenseReportSchema } from "@/modules/expenses/schemas";
import { jsonSafe } from "@/modules/accounting/serializers";

export async function GET(request: Request) {
  return withFinanceRoute(request, { module: "expenses", permission: PERMISSIONS.EXPENSES_VIEW }, async ({ tenantPrisma, orgId, companyId, session, currentUser }) => {
    const { limit, cursor } = parsePagination(request.url);
    const params = new URL(request.url).searchParams;
    const view = params.get("view") ?? "mine";
    const status = params.get("status");
    const branches = await tenantPrisma.branch.findMany({ where: { organizationId: orgId, companyId }, select: { id: true } });
    const rows = await tenantPrisma.expenseReport.findMany({
      where: {
        organizationId: orgId,
        branchId: { in: branches.map(b => b.id) },
        ...(session.roleName === "Admin" ? {} : { branchId: session.branchId }),
        ...(view === "approve" ? { responsibleId: currentUser.id } : view === "all" && session.roleName === "Admin" ? {} : { employeeUserId: currentUser.id }),
        ...(status ? { status: status as never } : {}),
      },
      include: { expenses: { include: { expenseCategory: { select: { name: true } } } }, journalEntry: { select: { id: true, entryNumber: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return Response.json(jsonSafe(pageResult(rows, limit)));
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { module: "expenses", permission: PERMISSIONS.EXPENSES_CREATE, mutation: true }, async ({ tenantPrisma, orgId, companyId, session, currentUser }) => {
    const parsed = expenseReportSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid expense report", issues: parsed.error.flatten() }, { status: 422 });
    const branchId = session.roleName === "Admin" ? parsed.data.branchId ?? session.branchId : session.branchId;
    if (!branchId) return Response.json({ error: "Select a branch" }, { status: 422 });
    if (!await tenantPrisma.branch.findFirst({ where: { id: branchId, organizationId: orgId, companyId, status: "ACTIVE" } })) return Response.json({ error: "Branch does not belong to the selected company" }, { status: 422 });
    const categoryIds = [...new Set(parsed.data.lines.map((line) => line.categoryId))];
    const categories = await tenantPrisma.expenseCategory.findMany({ where: { id: { in: categoryIds }, organizationId: orgId, isActive: true, debitAccount: { companyId }, OR: [{ branchId: null }, { branchId }] } });
    if (categories.length !== categoryIds.length) return Response.json({ error: "Invalid expense category" }, { status: 422 });
    const categoryMap = new Map(categories.map((category) => [category.id, category]));
    if (parsed.data.responsibleId) {
      const approver = await tenantPrisma.user.findFirst({ where: { id: parsed.data.responsibleId, organizationId: orgId, status: "ACTIVE", deletedAt: null, companyMemberships: { some: { companyId, isActive: true } } } });
      if (!approver) return Response.json({ error: "Responsible approver not found" }, { status: 422 });
    }
    const total = parsed.data.lines.reduce((sum, line) => sum.plus(new Prisma.Decimal(line.amount)), new Prisma.Decimal(0));
    const creditIds = [...new Set(parsed.data.lines.map(l => l.creditAccountId).filter((id): id is string => !!id))];
    if (creditIds.length && await tenantPrisma.account.count({ where: { id: { in: creditIds }, organizationId: orgId, companyId, isActive: true, OR: [{ branchId: null }, { branchId }] } }) !== creditIds.length) return Response.json({ error: "Credit account does not belong to the report company and branch" }, { status: 422 });
    const report = await tenantPrisma.expenseReport.create({
      data: {
        organizationId: orgId, branchId, title: parsed.data.title, employeeUserId: currentUser.id,
        responsibleId: parsed.data.responsibleId, currency: parsed.data.currency, totalAmount: total,
        expenses: { create: parsed.data.lines.map((line) => {
          const amount = new Prisma.Decimal(line.amount);
          const tax = new Prisma.Decimal(line.taxAmount ?? 0);
          return {
            organizationId: orgId, branchId, title: line.title, description: line.description,
            expenseDate: line.expenseDate, merchant: line.merchant, categoryId: line.categoryId,
            category: categoryMap.get(line.categoryId)!.name, amount, subtotal: amount.minus(tax), taxAmount: tax,
            currency: parsed.data.currency, expenseType: line.expenseType, creditAccountId: line.creditAccountId,
            departmentId: line.departmentId, createdById: currentUser.id, spentById: currentUser.id, status: "DRAFT",
          };
        }) },
      },
      include: { expenses: true },
    });
    return Response.json(jsonSafe(report), { status: 201 });
  });
}
