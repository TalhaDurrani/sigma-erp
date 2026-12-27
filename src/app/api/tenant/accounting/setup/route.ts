import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";
import { ensureAccountingSetup, AccountingError } from "@/modules/accounting/service";
import { jsonSafe } from "@/modules/accounting/serializers";

const schema = z.object({ packId: z.enum(["generic-v1", "pk-v1"]), requireJournalApproval: z.boolean().optional(), countryCode: z.string().trim().regex(/^[A-Za-z]{2}$/).transform(v => v.toUpperCase()).optional(), currency: z.string().trim().toUpperCase().refine(v => Intl.supportedValuesOf("currency").includes(v), "Unknown currency").optional(), fiscalYearStartMonth: z.number().int().min(1).max(12).optional(), fiscalYearStartDay: z.number().int().min(1).max(28).optional() });

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, companyId }) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid setup", issues: parsed.error.flatten() }, { status: 422 });
    try {
      const company = await tenantPrisma.company.findFirstOrThrow({ where: { id: companyId, organizationId: orgId } });
      const settings = await ensureAccountingSetup(tenantPrisma, { organizationId: orgId, companyId, ...parsed.data, currency: parsed.data.currency ?? company.functionalCurrency });
      return Response.json(jsonSafe(settings));
    } catch (error) {
      if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  });
}
