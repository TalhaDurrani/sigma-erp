import { withFinanceRoute } from "@/modules/accounting/company-context";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { jsonSafe } from "@/modules/accounting/serializers";

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async ({ tenantPrisma, orgId, companyId, bookId, currentUser }) => {
    const branch = currentUser.roleName === "Admin" ? {} : { branchId: currentUser.branchId };
    const [settings, accountCount, journals, draftCount, postedCount, company, book] = await Promise.all([
      tenantPrisma.accountingSettings.findUnique({ where: { companyId } }),
      tenantPrisma.account.count({ where: { organizationId: orgId, companyId, isActive: true } }),
      tenantPrisma.accountingJournal.findMany({ where: { organizationId: orgId, companyId, isActive: true, ...(currentUser.roleName === "Admin" ? {} : { OR: [{ branchId: null }, { branchId: currentUser.branchId }] }) }, orderBy: { code: "asc" } }),
      tenantPrisma.journalDraft.count({ where: { organizationId: orgId, companyId, bookId, status: { in: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] }, ...branch } }),
      tenantPrisma.journalEntry.count({ where: { organizationId: orgId, companyId, bookId, status: "POSTED", ...branch } }),
      tenantPrisma.company.findFirst({ where: { id: companyId, organizationId: orgId }, select: { id: true, name: true, functionalCurrency: true, countryCode: true, locale: true, timezone: true, fiscalYearStartMonth: true, fiscalYearStartDay: true } }),
      tenantPrisma.accountingBook.findFirst({ where: { id: bookId, companyId }, select: { id: true, name: true, basis: true } }),
    ]);
    const allowed = (permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => currentUser.permissions[permission] !== false && currentUser.permissions["*"] !== false && (currentUser.roleName === "Admin" || hasPermission(currentUser.permissions, permission));
    return Response.json(jsonSafe({ actorUserId: currentUser.id, company, book, capabilities: { close: allowed(PERMISSIONS.ACCOUNTING_CLOSE), prepare: allowed(PERMISSIONS.ACCOUNTING_PREPARE), approve: allowed(PERMISSIONS.ACCOUNTING_APPROVE), jobs: allowed(PERMISSIONS.ACCOUNTING_JOBS_MANAGE), configure: allowed(PERMISSIONS.ACCOUNTING_CONFIG_MANAGE), accounts: allowed(PERMISSIONS.ACCOUNTING_ACCOUNTS_MANAGE), post: allowed(PERMISSIONS.ACCOUNTING_POST), reports: allowed(PERMISSIONS.ACCOUNTING_REPORTS_VIEW) }, settings, journals, metrics: { accountCount, journalCount: journals.length, draftCount, postedCount } }));
  });
}
