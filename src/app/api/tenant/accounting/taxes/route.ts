import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { withFinanceRoute, type FinanceRouteContext } from "@/modules/accounting/company-context";
import { accountingDay, taxRuleSchema } from "@/modules/accounting/tax-calculation";
import { createTaxRule, endTaxRule } from "@/modules/accounting/tax-service";

function ruleScope(c: FinanceRouteContext) {
  return { organizationId: c.orgId, companyId: c.companyId, actorUserId: c.currentUser.id, branchId: c.currentUser.branchId };
}

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => {
    const rules = await c.tenantPrisma.financeTaxRule.findMany({
      where: { organizationId: c.orgId, companyId: c.companyId },
      orderBy: [{ code: "asc" }, { direction: "asc" }, { timing: "asc" }, { effectiveFrom: "desc" }],
      select: { id: true, code: true, name: true, direction: true, timing: true, effectiveFrom: true, effectiveThrough: true, legs: true },
    });
    return Response.json(rules.map(rule => ({
      ...rule, effectiveFrom: rule.effectiveFrom.toISOString().slice(0, 10), effectiveThrough: rule.effectiveThrough?.toISOString().slice(0, 10) ?? null,
    })));
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async c => {
    const parsed = taxRuleSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid tax rule" }, { status: 422 });
    const rule = await createTaxRule(c.tenantPrisma, ruleScope(c), parsed.data);
    return Response.json({ id: rule.id }, { status: 201 });
  });
}

export async function PATCH(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, mutation: true }, async c => {
    const parsed = z.object({ id: z.string().uuid(), effectiveThrough: accountingDay, reason: z.string().trim().min(3).max(250) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Provide a tax rule, effective end date and reason" }, { status: 422 });
    const rule = await endTaxRule(c.tenantPrisma, ruleScope(c), parsed.data);
    return Response.json({ id: rule.id, effectiveThrough: rule.effectiveThrough?.toISOString().slice(0, 10) });
  });
}
