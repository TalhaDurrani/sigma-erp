import { z } from "zod";
import { withFinanceRoute } from "@/modules/accounting/company-context";
import { PERMISSIONS } from "@/lib/permissions";
import { moneySchema } from "@/modules/accounting/schemas";
import { openingPayload, allocationPayload } from "@/modules/accounting/journal-tools";
import { journalPreview, saveJournalDraftInTransaction } from "@/modules/accounting/journal-workflow";
import { jsonSafe } from "@/modules/accounting/serializers";
import { createHash } from "node:crypto";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
const common = { action: z.enum(["preview", "create"]), journalId: z.string().uuid(), date: day, description: z.string().trim().min(3).max(250), requestKey: z.string().trim().min(8).max(100) };
const schema = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("OPENING"), csv: z.string().min(20).max(200_000) }),
  z.object({ ...common, kind: z.literal("ALLOCATION"), sourceAccountId: z.string().uuid(), basis: z.enum(["FIXED", "BALANCE"]), targetDirection: z.enum(["DEBIT", "CREDIT"]), amount: moneySchema.optional(), targets: z.array(z.object({ accountId: z.string().uuid(), weight: z.string().regex(/^\d{1,3}(?:\.\d{1,8})?$/) })).min(1).max(100) }),
]);
export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_PREPARE, mutation: true }, async c => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid journal tool request", issues: parsed.error.flatten() }, { status: 422 });
    if (!c.currentUser.branchId) return Response.json({ error: "Select a company branch" }, { status: 422 });
    const input = parsed.data;
    return c.tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${c.orgId}, 0))::text`;
      const { action: _action, ...specification } = input;
      void _action;
      const fingerprint = createHash("sha256").update(JSON.stringify(specification)).digest("hex");
      const requestKey = `${input.kind}:${input.requestKey}`;
      if (input.action === "create") {
        const previous = await tx.journalDraft.findFirst({ where: { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, requestKey } });
        if (previous) {
          if (previous.preparationFingerprint !== fingerprint || previous.preparedById !== c.currentUser.id || previous.branchId !== c.currentUser.branchId) return Response.json({ error: "Preparation request key conflicts with an earlier request" }, { status: 409 });
          return Response.json(jsonSafe(previous), { status: 201 });
        }
      }
      const scope = { organizationId: c.orgId, companyId: c.companyId, bookId: c.bookId, actorUserId: c.currentUser.id, branchId: c.currentUser.roleName === "Admin" ? undefined : c.currentUser.branchId };
      const payload = input.kind === "OPENING" ? await openingPayload(tx, scope, { ...input, branchId: c.currentUser.branchId! }) : await allocationPayload(tx, scope, { ...input, branchId: c.currentUser.branchId! });
      const preview = await journalPreview(tx, scope, payload);
      if (input.action === "preview") return Response.json(jsonSafe(preview));
      const draft = await saveJournalDraftInTransaction(tx, scope, payload, undefined, input.kind, requestKey, fingerprint);
      return Response.json(jsonSafe(draft), { status: 201 });
    });
  });
}
