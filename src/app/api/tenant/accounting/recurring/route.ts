import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { journalPreview } from "@/modules/accounting/journal-workflow";
import { zonedStart } from "@/modules/accounting/recurrence.cjs";
import { AccountingError } from "@/modules/accounting/service";
import { Prisma } from "../../../../../../prisma/generated/tenant";
import { journalEntrySchema } from "@/modules/accounting/schemas";
import { postingFingerprint } from "@/modules/accounting/precision";
import { createHash } from "node:crypto";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
const schema = z.object({ requestKey: z.string().trim().min(8).max(120), name: z.string().trim().min(3).max(150), frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL"]), startDate: day, endDate: day.nullable().optional(), journal: z.unknown() });
export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => Response.json(await c.tenantPrisma.recurringJournalTemplate.findMany({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, ...(c.currentUser.roleName === "Admin" ? {} : { branchId: c.currentUser.branchId ?? "" }) }, orderBy: { createdAt: "desc" } })));
}
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_PREPARE, mutation: true }, async c => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid recurring journal template", issues: parsed.error.flatten() }, { status: 422 });
    const input = parsed.data;
    if (!c.currentUser.branchId) return Response.json({ error: "Select a company branch" }, { status: 422 });
    if (input.endDate && input.endDate < input.startDate) return Response.json({ error: "End precedes the schedule start" }, { status: 422 });
    const journal = typeof input.journal === "object" && input.journal ? input.journal : {};
    const parsedJournal = journalEntrySchema.safeParse({ ...journal, branchId: c.currentUser.branchId, date: input.startDate });
    if (!parsedJournal.success) return Response.json({ error: "Invalid recurring journal lines" }, { status: 422 });
    const fingerprint = createHash("sha256").update(JSON.stringify([input.name, input.frequency, input.startDate, input.endDate ?? null, postingFingerprint(parsedJournal.data)])).digest("hex");
    const saved = await c.tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${c.orgId}, 0))::text`;
      const previous = await tx.recurringJournalTemplate.findFirst({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, OR: [{ requestKey: input.requestKey }, { fingerprint }] } });
      if (previous) {
        if (previous.fingerprint !== fingerprint || previous.requestKey !== input.requestKey || previous.preparedById !== c.currentUser.id) throw new AccountingError("Recurring request key or identical template already exists", 409);
        return previous;
      }
      const preview = await journalPreview(tx, { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: c.currentUser.branchId, actorUserId: c.currentUser.id }, { ...journal, branchId: c.currentUser.branchId, date: input.startDate });
      const company = await tx.company.findFirstOrThrow({ where: { id: c.companyId, organizationId: c.orgId }, select: { timezone: true } });
      const template = await tx.recurringJournalTemplate.create({ data: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: c.currentUser.branchId!, preparedById: c.currentUser.id, requestKey: input.requestKey, fingerprint, name: input.name, frequency: input.frequency, startDate: new Date(input.startDate), nextDate: new Date(input.startDate), endDate: input.endDate ? new Date(input.endDate) : null, payload: JSON.parse(JSON.stringify(preview.payload)) as Prisma.InputJsonValue } });
      await tx.financeJob.create({ data: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: c.currentUser.branchId, kind: "GENERATE_JOURNAL_DRAFT", deduplicationKey: `recurring:${template.id}:${input.startDate}`, payload: { templateId: template.id, accountingDate: input.startDate }, availableAt: zonedStart(input.startDate, company.timezone) } });
      await tx.auditLog.create({ data: { organizationId: c.orgId, actorUserId: c.currentUser.id, branchId: c.currentUser.branchId, entityType: "RecurringJournalTemplate", entityId: template.id, action: "CREATE", payload: { frequency: input.frequency, startDate: input.startDate } } });
      return template;
    });
    return Response.json(saved, { status: 201 });
  });
}
export async function PATCH(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW, mutation: true }, async c => {
    const parsed = z.object({ id: z.string().uuid(), isActive: z.boolean() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Template id and active flag required" }, { status: 422 });
    const input = parsed.data;
    return c.tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${c.orgId}, 0))::text`;
      const key = "recurring:" + input.id;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
      const template = await tx.recurringJournalTemplate.findFirst({ where: { id: input.id, organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, ...(c.currentUser.roleName === "Admin" ? {} : { branchId: c.currentUser.branchId ?? "" }) } });
      if (!template) throw new AccountingError("Recurring template not found", 404);
      const allowed = (p: typeof PERMISSIONS.ACCOUNTING_PREPARE | typeof PERMISSIONS.ACCOUNTING_JOBS_MANAGE) => c.currentUser.permissions[p] !== false && c.currentUser.permissions["*"] !== false && (c.currentUser.roleName === "Admin" || hasPermission(c.currentUser.permissions, p));
      if (!(template.preparedById === c.currentUser.id && allowed(PERMISSIONS.ACCOUNTING_PREPARE)) && !allowed(PERMISSIONS.ACCOUNTING_JOBS_MANAGE)) throw new AccountingError("Only the preparer or a job manager may change this schedule", 403);
      if (input.isActive && template.endDate && template.nextDate > template.endDate) throw new AccountingError("The schedule has finished; create a new version to extend it", 409);
      const saved = await tx.recurringJournalTemplate.update({ where: { id: template.id }, data: { isActive: input.isActive } });
      if (input.isActive) {
        const day = template.nextDate.toISOString().slice(0, 10), company = await tx.company.findFirstOrThrow({ where: { id: c.companyId } });
        const job = await tx.financeJob.upsert({ where: { organizationId_companyId_deduplicationKey: { organizationId: c.orgId, companyId: c.companyId, deduplicationKey: `recurring:${template.id}:${day}` } }, create: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, branchId: template.branchId, kind: "GENERATE_JOURNAL_DRAFT", deduplicationKey: `recurring:${template.id}:${day}`, payload: { templateId: template.id, accountingDate: day }, availableAt: zonedStart(day, company.timezone) }, update: {} });
        if (["CANCELLED", "FAILED", "UNCONFIGURED"].includes(job.status)) {
          if (job.attempts >= 20) throw new AccountingError("Schedule retry limit reached; create a reviewed replacement template", 409);
          await tx.financeJob.update({ where: { id: job.id }, data: { status: "PENDING", availableAt: zonedStart(day, company.timezone), maxAttempts: Math.min(20, job.attempts + 5), leaseToken: null, leasedUntil: null, lastError: null, completedAt: null } });
        }
      }
      await tx.auditLog.create({ data: { organizationId: c.orgId, actorUserId: c.currentUser.id, entityType: "RecurringJournalTemplate", entityId: template.id, action: input.isActive ? "RESUME" : "PAUSE" } });
      return Response.json(saved);
    });
  });
}
