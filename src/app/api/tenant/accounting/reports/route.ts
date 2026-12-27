import { buildFinancialReports } from "@/modules/accounting/reporting";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_REPORTS_VIEW }, async ({ tenantPrisma, orgId, companyId, bookId, currentUser }) => {
    const params = new URL(request.url).searchParams;
    const settings = await tenantPrisma.accountingSettings.findUnique({ where: { companyId } });
    const now = new Date();
    const startThisYear = new Date(Date.UTC(now.getUTCFullYear(), (settings?.fiscalYearStartMonth ?? 1) - 1, settings?.fiscalYearStartDay ?? 1));
    const fiscalStart = now < startThisYear ? new Date(Date.UTC(now.getUTCFullYear() - 1, startThisYear.getUTCMonth(), startThisYear.getUTCDate())) : startThisYear;
    const from = params.get("from") ? new Date(params.get("from")!) : fiscalStart;
    const to = params.get("to") ? new Date(params.get("to")!) : new Date();
    if (/^\d{4}-\d{2}-\d{2}$/.test(params.get("to") ?? "")) to.setUTCHours(23, 59, 59, 999);
    if (Number.isNaN(from.valueOf()) || Number.isNaN(to.valueOf()) || from > to) return Response.json({ error: "Invalid date range" }, { status: 422 });

    const lines = await tenantPrisma.journalItem.findMany({
      where: {
        organizationId: orgId,
        ...(currentUser.roleName === "Admin" ? {} : { branchId: currentUser.branchId }),
        journalEntry: { organizationId: orgId, companyId, bookId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: to } },
      },
      select: { debit: true, credit: true, journalEntry: { select: { date: true } }, account: { select: { id: true, code: true, name: true, type: true } } },
    });
    return Response.json(buildFinancialReports(lines, from, to));
  });
}
