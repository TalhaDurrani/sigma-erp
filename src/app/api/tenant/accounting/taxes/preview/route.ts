import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { accountingDay, isoCurrency, taxAmount, taxCode, taxDirection, taxTiming } from "@/modules/accounting/tax-calculation";
import { resolveTaxCalculation } from "@/modules/accounting/tax-service";

const schema = z.object({ code: taxCode, date: accountingDay, currency: isoCurrency, amount: taxAmount, direction: taxDirection, timing: taxTiming });

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW, mutation: true }, async c => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid tax calculation" }, { status: 422 });
    const result = await resolveTaxCalculation(c.tenantPrisma, {
      ...parsed.data, organizationId: c.orgId, companyId: c.companyId, date: new Date(parsed.data.date),
    });
    return Response.json(result);
  });
}
