import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { parsePagination, pageResult } from "@/lib/pagination";

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => {
    const { limit, cursor } = parsePagination(request.url);
    const jobs = await c.tenantPrisma.financeJob.findMany({ where: { organizationId: c.orgId, companyId: c.companyId, OR: [{ bookId: c.bookId }, { bookId: null }], ...(c.currentUser.roleName === "Admin" ? {} : { branchId: c.currentUser.branchId }) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    const attempts = await c.tenantPrisma.financeJobAttempt.findMany({ where: { jobId: { in: jobs.map(j => j.id) } }, orderBy: { startedAt: "asc" } });
    const canRetry = c.currentUser.permissions[PERMISSIONS.ACCOUNTING_JOBS_MANAGE] !== false && (c.currentUser.roleName === "Admin" || hasPermission(c.currentUser.permissions, PERMISSIONS.ACCOUNTING_JOBS_MANAGE));
    return Response.json({ ...pageResult(jobs, limit), attempts, canRetry });
  });
}
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_JOBS_MANAGE, mutation: true }, async c => {
    const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Job id required" }, { status: 422 });
    return c.tenantPrisma.$transaction(async tx => {
      const job = await tx.financeJob.findFirst({ where: { id: parsed.data.id, organizationId: c.orgId, companyId: c.companyId, OR: [{ bookId: c.bookId }, { bookId: null }], ...(c.currentUser.roleName === "Admin" ? {} : { branchId: c.currentUser.branchId }) } });
      if (!job) return Response.json({ error: "Job not found" }, { status: 404 });
      if (job.attempts >= 20) return Response.json({ error: "Maximum retry attempts reached; resolve the failed integration before creating a replacement event" }, { status: 409 });
      const changed = await tx.financeJob.updateMany({ where: { id: job.id, status: { in: ["FAILED", "UNCONFIGURED"] } }, data: { status: "PENDING", availableAt: new Date(), maxAttempts: Math.min(20, job.attempts + 5), lastError: null, leaseToken: null, leasedUntil: null } });
      if (!changed.count) return Response.json({ error: "Only failed or unconfigured jobs may be retried" }, { status: 409 });
      await tx.auditLog.create({ data: { organizationId: c.orgId, actorUserId: c.currentUser.id, entityType: "FinanceJob", entityId: job.id, action: "RETRY" } });
      return Response.json({ ok: true });
    });
  });
}
