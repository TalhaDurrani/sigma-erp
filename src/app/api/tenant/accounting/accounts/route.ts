import { withFinanceRoute } from "@/modules/accounting/company-context";
import { parsePagination, pageResult } from "@/lib/pagination";
import { PERMISSIONS } from "@/lib/permissions";
import { accountSchema } from "@/modules/accounting/schemas";
import { jsonSafe } from "@/modules/accounting/serializers";

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async ({ tenantPrisma, orgId, companyId, currentUser }) => {
    const { limit, cursor } = parsePagination(request.url);
    const rows = await tenantPrisma.account.findMany({
      where: { organizationId: orgId, companyId, isActive: true, ...(currentUser.roleName === "Admin" ? {} : { OR: [{ branchId: null }, { branchId: currentUser.branchId }] }) }, orderBy: [{ code: "asc" }, { id: "asc" }],
      take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return Response.json(jsonSafe(pageResult(rows, limit)));
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_ACCOUNTS_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, companyId }) => {
    const parsed = accountSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid account", issues: parsed.error.flatten() }, { status: 422 });
    const duplicate = await tenantPrisma.account.findFirst({ where: { organizationId: orgId, companyId, branchId: null, OR: [{ code: parsed.data.code }, { name: parsed.data.name }] } });
    if (duplicate) return Response.json({ error: "Account code or name already exists" }, { status: 409 });
    const account = await tenantPrisma.account.create({ data: { organizationId: orgId, companyId, ...parsed.data } });
    return Response.json(jsonSafe(account), { status: 201 });
  });
}
