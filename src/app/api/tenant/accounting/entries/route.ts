import { withFinanceRoute } from "@/modules/accounting/company-context";
import { parsePagination, pageResult } from "@/lib/pagination";
import { PERMISSIONS } from "@/lib/permissions";
import { journalEntrySchema } from "@/modules/accounting/schemas";
import { AccountingError, postJournalEntry } from "@/modules/accounting/service";
import { jsonSafe } from "@/modules/accounting/serializers";

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async ({ tenantPrisma, orgId, companyId, bookId, currentUser }) => {
    const { limit, cursor } = parsePagination(request.url);
    const rows = await tenantPrisma.journalEntry.findMany({
      where: { organizationId: orgId, companyId, bookId, ...(currentUser.roleName === "Admin" ? {} : { branchId: currentUser.branchId }) },
      include: { journal: { select: { code: true, name: true } }, journalItems: { include: { account: { select: { code: true, name: true } } } } },
      orderBy: [{ date: "desc" }, { id: "desc" }], take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return Response.json(jsonSafe(pageResult(rows, limit)));
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_POST, mutation: true }, async ({ tenantPrisma, orgId, companyId, bookId, currentUser }) => {
    const parsed = journalEntrySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid journal entry", issues: parsed.error.flatten() }, { status: 422 });
    if (!parsed.data.idempotencyKey) return Response.json({ error: "A stable idempotencyKey is required for posting" }, { status: 422 });
    const branchId = currentUser.roleName === "Admin" ? parsed.data.branchId ?? currentUser.branchId : currentUser.branchId;
    try {
      const entry = await postJournalEntry(tenantPrisma, { ...parsed.data, branchId, organizationId: orgId, companyId, bookId, actorUserId: currentUser.id });
      return Response.json(jsonSafe(entry), { status: 201 });
    } catch (error) {
      if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  });
}
