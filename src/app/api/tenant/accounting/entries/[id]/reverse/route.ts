import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";
import { AccountingError, reverseJournalEntry } from "@/modules/accounting/service";
import { jsonSafe } from "@/modules/accounting/serializers";

const schema = z.object({ date: z.coerce.date(), reason: z.string().trim().min(3).max(500) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_POST, mutation: true }, async ({ tenantPrisma, orgId, companyId, bookId, currentUser }) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid reversal", issues: parsed.error.flatten() }, { status: 422 });
    try {
      const { id } = await context.params;
      const entry = await reverseJournalEntry(tenantPrisma, { organizationId: orgId, companyId, bookId, entryId: id, actorUserId: currentUser.id, branchId: currentUser.roleName === "Admin" ? undefined : currentUser.branchId, ...parsed.data });
      return Response.json(jsonSafe(entry));
    } catch (error) {
      if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  });
}
