import { withTenantRoute, type TenantRouteContext } from "@/lib/api-utils";
import type { Permission } from "@/lib/permissions";
import { hasPermission } from "@/lib/permissions";
import type { ModuleId } from "@/lib/modules";
import { AccountingError } from "@/modules/accounting/service";

export type FinanceRouteContext = TenantRouteContext & { companyId: string; bookId: string };

export async function withFinanceRoute(
  request: Request,
  options: { permission: Permission; mutation?: boolean; module?: ModuleId },
  handler: (context: FinanceRouteContext) => Promise<Response>
) {
  return withTenantRoute(request, { module: "accounting", ...options }, async context => {
    const { tenantPrisma, orgId, currentUser, session } = context;
    if (!financeAllowed(context, options.permission)) return Response.json({ error: "Forbidden" }, { status: 403 });
    const company = await tenantPrisma.company.findFirst({
      where: { organizationId: orgId, ...(session.companyId ? { id: session.companyId } : { isDefault: true }) },
      include: { memberships: { where: { userId: currentUser.id, isActive: true, organizationId: orgId } } },
    });
    if (!company || company.memberships.length !== 1) return Response.json({ error: "Company membership is unavailable; select an authorized company" }, { status: 403 });
    const overrides = company.memberships[0].permissions as Record<string, boolean>;
    // Company grants may restrict existing role grants, never elevate them.
    if (overrides[options.permission] === false || overrides["*"] === false) return Response.json({ error: "Company permission denied" }, { status: 403 });
    const branchId = currentUser.roleName === "Admin" ? session.branchId : currentUser.branchId;
    if (branchId && !await tenantPrisma.branch.findFirst({ where: { id: branchId, organizationId: orgId, companyId: company.id, status: "ACTIVE" }, select: { id: true } })) {
      return Response.json({ error: "Selected branch does not belong to the company" }, { status: 403 });
    }
    if (!branchId && currentUser.roleName !== "Admin") return Response.json({ error: "An active company branch is required" }, { status: 403 });
    const book = await tenantPrisma.accountingBook.findFirst({ where: { organizationId: orgId, companyId: company.id, isActive: true, ...(session.bookId ? { id: session.bookId } : { isPrimary: true }) } });
    if (!book) return Response.json({ error: "Selected accounting book is unavailable" }, { status: 403 });
    try {
      return await handler({ ...context, companyId: company.id, bookId: book.id, currentUser: { ...currentUser, branchId, permissions: { ...currentUser.permissions, ...Object.fromEntries(Object.entries(overrides).filter(([, value]) => value === false)) } } });
    } catch (error) {
      if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  });
}

export function financeAllowed(context: Pick<TenantRouteContext, "currentUser">, permission: Permission) {
  const { permissions, roleName } = context.currentUser;
  return permissions["*"] !== false && permissions[permission] !== false && (roleName === "Admin" || hasPermission(permissions, permission));
}
