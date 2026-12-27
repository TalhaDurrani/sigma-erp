import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { accountingDay } from "@/modules/accounting/tax-calculation";
import { readTaxRegister } from "@/modules/accounting/tax-service";

const range = z.object({ from: accountingDay, through: accountingDay, offset: z.coerce.number().int().min(0).max(50000).default(0) });

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_REPORTS_VIEW }, async c => {
    const parsed = range.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success || parsed.data.from > parsed.data.through) return Response.json({ error: "Provide a valid reporting date range" }, { status: 422 });
    const { from, through, offset } = parsed.data;
    const report = await readTaxRegister(c.tenantPrisma, {
      organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId,
      branchId: c.currentUser.roleName === "Admin" && c.currentUser.branchId === null ? undefined : c.currentUser.branchId,
    }, from, through, offset);
    return Response.json(report);
  });
}
