import { withFinanceRoute } from "@/modules/accounting/company-context";
import { hasPermission, mergePermissions, PERMISSIONS } from "@/lib/permissions";

export async function GET(request: Request) {
  return withFinanceRoute(request, { module: "expenses", permission: PERMISSIONS.EXPENSES_VIEW }, async ({ tenantPrisma, orgId, companyId, currentUser }) => {
    const allowed = (p: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => currentUser.permissions[p] !== false && currentUser.permissions["*"] !== false && (currentUser.roleName === "Admin" || hasPermission(currentUser.permissions, p));
    const capabilities = { create: allowed(PERMISSIONS.EXPENSES_CREATE), approve: allowed(PERMISSIONS.EXPENSES_APPROVE), post: allowed(PERMISSIONS.EXPENSES_POST), pay: allowed(PERMISSIONS.EXPENSES_PAY), configure: allowed(PERMISSIONS.EXPENSES_CONFIG_MANAGE) };
    const [company, accounts, journals, members] = await Promise.all([
      tenantPrisma.company.findFirstOrThrow({ where: { id: companyId, organizationId: orgId }, select: { name: true, functionalCurrency: true } }),
      capabilities.post || capabilities.pay || capabilities.configure ? tenantPrisma.account.findMany({ where: { organizationId: orgId, companyId, isActive: true, ...(currentUser.roleName === "Admin" ? {} : { OR: [{ branchId: null }, { branchId: currentUser.branchId }] }) }, select: { id: true, code: true, name: true, type: true }, orderBy: { code: "asc" } }) : [],
      capabilities.post || capabilities.pay ? tenantPrisma.accountingJournal.findMany({ where: { organizationId: orgId, companyId, isActive: true, ...(currentUser.roleName === "Admin" ? {} : { OR: [{ branchId: null }, { branchId: currentUser.branchId }] }) }, select: { id: true, code: true, name: true } }) : [],
      tenantPrisma.companyMembership.findMany({ where: { organizationId: orgId, companyId, isActive: true, user: { status: "ACTIVE", deletedAt: null } }, select: { permissions: true, user: { select: { id: true, name: true, role: { select: { name: true, permissions: true } }, customPermissions: true } } } }),
    ]);
    const approvers = members.filter(m => {
      const overrides = m.permissions as Record<string, boolean>;
      return m.user.id !== currentUser.id && overrides[PERMISSIONS.EXPENSES_APPROVE] !== false && overrides["*"] !== false && (m.user.role.name === "Admin" || hasPermission(mergePermissions(m.user.role.permissions, m.user.customPermissions), PERMISSIONS.EXPENSES_APPROVE));
    }).map(m => ({ id: m.user.id, name: m.user.name }));
    return Response.json({ company, capabilities, accounts, journals, approvers });
  });
}
