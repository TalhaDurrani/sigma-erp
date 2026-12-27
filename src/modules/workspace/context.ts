import { withTenantRoute, type TenantRouteContext } from "@/lib/api-utils";
import { hasPermission, type Permission } from "@/lib/permissions";
import { hasModule } from "@/lib/modules";
import { navigationFor } from "@/lib/navigation";

export function workspaceAllowed(context: TenantRouteContext, restrictions: Record<string, boolean>, permission: Permission) {
  return restrictions["*"] !== false && restrictions[permission] !== false && context.currentUser.permissions[permission] !== false && (context.currentUser.roleName === "Admin" || hasPermission(context.currentUser.permissions, permission));
}

export async function getWorkspace(context: TenantRouteContext) {
  const { tenantPrisma, orgId, currentUser, session } = context;
  const memberships = await tenantPrisma.companyMembership.findMany({
    where: { organizationId: orgId, userId: currentUser.id, isActive: true },
    select: { permissions: true, company: { select: { id: true, name: true, code: true, isDefault: true, functionalCurrency: true, locale: true, timezone: true,
      branches: { where: { organizationId: orgId, status: "ACTIVE", ...(currentUser.roleName === "Admin" ? {} : { id: currentUser.branchId ?? "" }) }, select: { id: true, name: true, isHeadOffice: true }, orderBy: { name: "asc" } },
      books: { where: { organizationId: orgId, isActive: true }, select: { id: true, name: true, isPrimary: true }, orderBy: { code: "asc" } },
    } } }, orderBy: { company: { code: "asc" } },
  });
  const available = memberships.filter(m => (m.permissions as Record<string, boolean>)["*"] !== false && m.company.branches.length);
  const selected = session.companyId ? available.find(m => m.company.id === session.companyId) : available.find(m => m.company.isDefault) ?? available[0];
  if (!selected) return null;
  const branchId = currentUser.roleName === "Admin" ? session.branchId : currentUser.branchId;
  // A stale or forged selected branch must never fall back to a broader scope.
  if (!branchId || !selected.company.branches.some(b => b.id === branchId)) return null;
  const restrictions = selected.permissions as Record<string, boolean>;
  const permissions = { ...currentUser.permissions, ...Object.fromEntries(Object.entries(restrictions).filter(([, value]) => value === false)) };
  const canReadBooks = hasModule(context.org.activeModules, "accounting") && workspaceAllowed(context, restrictions, "accounting.view");
  const book = canReadBooks ? (session.bookId ? selected.company.books.find(b => b.id === session.bookId) : selected.company.books.find(b => b.isPrimary)) : undefined;
  if (canReadBooks && !book) return null;
  return {
    organization: { id: orgId, name: context.org.name },
    user: { id: currentUser.id, name: session.name, email: session.email, role: currentUser.roleName },
    companies: available.map(m => ({ ...m.company, books: hasModule(context.org.activeModules, "accounting") && workspaceAllowed(context, m.permissions as Record<string, boolean>, "accounting.view") ? m.company.books : [] })),
    companyId: selected.company.id, branchId, bookId: book?.id ?? null,
    navigation: navigationFor({ modules: context.org.activeModules, role: currentUser.roleName, permissions }),
    restrictions, permissions,
  };
}

export async function withWorkspace(request: Request, handler: (context: TenantRouteContext, workspace: NonNullable<Awaited<ReturnType<typeof getWorkspace>>>) => Promise<Response>) {
  return withTenantRoute(request, {}, async context => {
    const workspace = await getWorkspace(context);
    if (!workspace) return Response.json({ error: "Workspace access changed. Sign in again or select an authorized company." }, { status: 403 });
    return handler(context, workspace);
  });
}
