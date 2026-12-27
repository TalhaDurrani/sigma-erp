import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { financeAllowed, withFinanceRoute } from "@/modules/accounting/company-context";
import { functionalValue, fxDate, getFxCompany, isFxCurrency, recordFxRate, resolveFxQuote, saveFxPolicy } from "@/modules/accounting/fx";
import { previewFxRevaluation, submitFxRevaluation, updateFxRun } from "@/modules/accounting/fx-revaluation";
import { AccountingError } from "@/modules/accounting/service";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(value);
  return value >= "0001-01-01" && Number.isFinite(parsed.getTime()) && fxDate(parsed) === value;
}).transform(value => new Date(value));
const uuid = z.string().uuid();
const reason = z.string().trim().min(10).max(500);
const requestKey = z.string().trim().min(8).max(120);
const currency = z.string().refine(isFxCurrency);
const kind = z.enum(["SPOT", "CLOSING"]);
const valuation = { date, journalId: uuid };
const policyFields = {
  realizedGainAccountId: uuid, realizedLossAccountId: uuid,
  unrealizedGainAccountId: uuid.nullable(), unrealizedLossAccountId: uuid.nullable(),
  assetAdjustmentAccountId: uuid.nullable(), liabilityAdjustmentAccountId: uuid.nullable(),
  monetaryAccountIds: z.array(uuid).max(100),
};
const actions = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rate"), currency, date, kind, rate: z.string().regex(/^\d{1,16}(?:\.\d{1,12})?$/).refine(value => /[1-9]/.test(value)), source: z.string().trim().min(2).max(120), requestKey, reason }),
  z.object({ action: z.literal("policy"), ...policyFields, reason }),
  z.object({ action: z.literal("convert"), currency, date, kind, amount: z.string().regex(/^-?\d{1,18}(?:\.\d{1,6})?$/) }),
  z.object({ action: z.literal("preview"), ...valuation }),
  z.object({ action: z.literal("submit"), ...valuation, fingerprint: z.string().regex(/^[0-9a-f]{64}$/), requestKey }),
  z.object({ action: z.literal("approve"), id: uuid, reason }),
  z.object({ action: z.literal("reject"), id: uuid, reason }),
  z.object({ action: z.literal("cancel"), id: uuid, reason }),
  z.object({ action: z.literal("post"), id: uuid }),
  z.object({ action: z.literal("reverse"), id: uuid, date, reason }),
]);

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async context => {
    const { tenantPrisma, orgId: organizationId, companyId, bookId, currentUser } = context;
    const scope = { organizationId, companyId };
    const branchId = currentUser.branchId;
    const [company, book, policy, rates, runs, accounts, journals, branch] = await Promise.all([
      getFxCompany(tenantPrisma, scope),
      tenantPrisma.accountingBook.findFirstOrThrow({ where: { ...scope, id: bookId }, select: { name: true } }),
      tenantPrisma.financeFxPolicy.findFirst({ where: { ...scope, bookId } }),
      tenantPrisma.financeFxRate.findMany({
        where: scope, take: 100, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
        select: { id: true, currency: true, functionalCurrency: true, effectiveDate: true, kind: true, source: true, rate: true, revision: true, reason: true },
      }),
      branchId ? tenantPrisma.financeFxRun.findMany({
        where: { ...scope, bookId, branchId }, take: 50, orderBy: { createdAt: "desc" },
        select: { id: true, status: true, preparedById: true, approvedById: true, decisionReason: true, accountingDate: true, reversalDate: true, reversalReason: true, postedEntryId: true, reversalEntryId: true, snapshot: true },
      }) : [],
      financeAllowed(context, PERMISSIONS.ACCOUNTING_CONFIG_MANAGE) ? tenantPrisma.account.findMany({
        where: { ...scope, branchId: null, isActive: true, type: { in: ["ASSET", "LIABILITY", "INCOME", "EXPENSE"] } },
        orderBy: { code: "asc" }, select: { id: true, code: true, type: true, name: true },
      }) : [],
      branchId ? tenantPrisma.accountingJournal.findMany({
        where: { ...scope, type: "MISCELLANEOUS", isActive: true, OR: [{ branchId: null }, { branchId }] },
        orderBy: { code: "asc" }, select: { id: true, code: true, name: true },
      }) : [],
      branchId ? tenantPrisma.branch.findFirst({ where: { ...scope, id: branchId }, select: { name: true } }) : null,
    ]);
    return Response.json({
      company, book, branch, policy, accounts, journals,
      rates: rates.map(rate => ({ ...rate, rate: rate.rate.toFixed(), effectiveDate: fxDate(rate.effectiveDate) })),
      runs: runs.map(run => ({ ...run, accountingDate: fxDate(run.accountingDate), reversalDate: run.reversalDate && fxDate(run.reversalDate) })),
      currentUserId: currentUser.id,
      capabilities: {
        configure: financeAllowed(context, PERMISSIONS.ACCOUNTING_CONFIG_MANAGE),
        prepare: financeAllowed(context, PERMISSIONS.ACCOUNTING_PREPARE),
        approve: financeAllowed(context, PERMISSIONS.ACCOUNTING_APPROVE),
        post: financeAllowed(context, PERMISSIONS.ACCOUNTING_POST),
      },
    });
  });
}

export async function POST(request: Request) {
  const parsed = actions.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Check the amount, currency, accounting date and required fields", issues: parsed.error.flatten() }, { status: 422 });
  const input = parsed.data;
  const permissions = {
    rate: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, policy: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE,
    convert: PERMISSIONS.ACCOUNTING_VIEW, preview: PERMISSIONS.ACCOUNTING_VIEW,
    submit: PERMISSIONS.ACCOUNTING_PREPARE, cancel: PERMISSIONS.ACCOUNTING_PREPARE,
    approve: PERMISSIONS.ACCOUNTING_APPROVE, reject: PERMISSIONS.ACCOUNTING_APPROVE,
    post: PERMISSIONS.ACCOUNTING_POST, reverse: PERMISSIONS.ACCOUNTING_POST,
  };
  return withFinanceRoute(request, { permission: permissions[input.action], mutation: true }, async context => {
    const { tenantPrisma, orgId: organizationId, companyId, bookId, currentUser } = context;
    const company = { organizationId, companyId };
    if (input.action === "convert") {
      const quote = await resolveFxQuote(tenantPrisma, company, input);
      return Response.json({ quote, amount: input.amount, functionalAmount: functionalValue(input.amount, quote).toFixed() });
    }
    if (input.action === "rate") {
      const saved = await recordFxRate(tenantPrisma, company, currentUser.id, input);
      return Response.json({ id: saved.id, currency: saved.currency, functionalCurrency: saved.functionalCurrency, kind: saved.kind, rate: saved.rate.toFixed(), effectiveDate: fxDate(saved.effectiveDate), revision: saved.revision, source: saved.source });
    }
    if (input.action === "policy") {
      const { action: _, reason, ...accounts } = input;
      void _;
      const adjustmentCount = [accounts.unrealizedGainAccountId, accounts.unrealizedLossAccountId, accounts.assetAdjustmentAccountId, accounts.liabilityAdjustmentAccountId].filter(Boolean).length;
      if (adjustmentCount !== 4 && (adjustmentCount !== 0 || accounts.monetaryAccountIds.length)) throw new AccountingError("Configure all four revaluation accounts, or leave them all empty for realized-only FX", 422);
      return Response.json(await saveFxPolicy(tenantPrisma, { ...company, bookId }, currentUser.id, accounts, reason));
    }
    if (!currentUser.branchId) throw new AccountingError("Select a branch before working with FX revaluations", 422);
    const scope = { ...company, bookId, branchId: currentUser.branchId };
    if (input.action === "preview") return Response.json(await previewFxRevaluation(tenantPrisma, scope, input.date, input.journalId));
    if (input.action === "submit") {
      const run = await submitFxRevaluation(tenantPrisma, scope, currentUser.id, input);
      return Response.json({ id: run.id, status: run.status });
    }
    const run = await updateFxRun(tenantPrisma, scope, currentUser.id, input);
    return Response.json({ id: run.id, status: run.status, postedEntryId: run.postedEntryId, reversalEntryId: run.reversalEntryId });
  });
}
