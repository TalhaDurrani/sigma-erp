import { withWorkspace, workspaceAllowed } from "@/modules/workspace/context";

export async function GET(request: Request) {
  return withWorkspace(request, async (context, workspace) => {
    const { tenantPrisma, orgId, currentUser } = context;
    const company = workspace.companies.find(c => c.id === workspace.companyId)!;
    const canViewUsers = workspaceAllowed(context, workspace.restrictions, "core.users.view");
    const canManageRoles = workspaceAllowed(context, workspace.restrictions, "core.roles.manage");
    const branchesFilter = { organizationId: orgId, companyId: company.id, status: "ACTIVE" as const, ...(currentUser.roleName === "Admin" ? {} : { id: workspace.branchId }) };
    const [branches, users, roles] = await Promise.all([
      tenantPrisma.branch.findMany({ where: branchesFilter, orderBy: { createdAt: "asc" } }),
      canViewUsers ? tenantPrisma.user.findMany({ where: { organizationId: orgId, deletedAt: null, companyMemberships: { some: { organizationId: orgId, companyId: company.id, isActive: true } }, ...(currentUser.roleName === "Admin" ? {} : { branchId: workspace.branchId }) }, select: { id: true, name: true, email: true, status: true, branchId: true, branch: { select: { name: true } }, roleId: true, role: { select: { name: true } } }, orderBy: { createdAt: "desc" } }) : [],
      canManageRoles ? tenantPrisma.role.findMany({ where: { organizationId: orgId, OR: [{ branchId: null }, { branchId: { in: company.branches.map(b => b.id) } }] }, select: { id: true, name: true, branchId: true }, orderBy: { name: "asc" } }) : [],
    ]);
    return Response.json({
      user: { ...workspace.user, roleId: currentUser.roleId, branchId: workspace.branchId },
      org: { id: orgId, name: context.org.name, subdomain: context.org.subdomain, currency: company.functionalCurrency, activeModules: context.org.activeModules, availableRoutes: workspace.navigation.map(n => n.href), maxBranches: context.org.maxBranches },
      capabilities: { manageUsers: currentUser.roleName === "Admin" && workspaceAllowed(context, workspace.restrictions, "core.users.manage"), manageBranches: currentUser.roleName === "Admin" && workspaceAllowed(context, workspace.restrictions, "core.branches.manage"), manageRoles: canManageRoles, viewUsers: canViewUsers },
      branches, users: users.map(({ branch, role, ...user }) => ({ ...user, branchName: branch?.name ?? null, role: role.name })), roles,
    }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
