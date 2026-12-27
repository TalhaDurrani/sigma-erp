import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { withFinanceRoute, type FinanceRouteContext } from "@/modules/accounting/company-context";
import { commandTaxDocument, prepareTaxDocument, taxDocumentCommand, taxDocumentPreview, taxDocumentSchema, taxRequestKey } from "@/modules/accounting/tax-documents";

function scope(c: FinanceRouteContext) {
  return { organizationId: c.orgId, companyId: c.companyId, actorUserId: c.currentUser.id, branchId: c.currentUser.branchId };
}

export async function GET(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_VIEW }, async c => {
    const search = new URL(request.url).searchParams;
    const page = z.coerce.number().int().min(0).max(50000).safeParse(search.get("offset") ?? "0");
    if (!page.success) return Response.json({ error: "Invalid document offset" }, { status: 422 });
    const pageSize = 30;
    const documents = await c.tenantPrisma.financeTaxDocument.findMany({
      where: { organizationId: c.orgId, companyId: c.companyId, branchId: c.currentUser.branchId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page.data, take: pageSize + 1,
      select: { id: true, accountingDate: true, status: true, preparedById: true, rejectionReason: true, reversalDate: true, payload: true },
    });
    return Response.json({
      documents: documents.slice(0, pageSize).map(doc => ({
        ...doc, accountingDate: doc.accountingDate.toISOString().slice(0, 10), reversalDate: doc.reversalDate?.toISOString().slice(0, 10) ?? null,
      })),
      nextOffset: documents.length > pageSize ? page.data + pageSize : null,
    });
  });
}

export async function POST(request: Request) {
  return withFinanceRoute(request, { permission: PERMISSIONS.ACCOUNTING_PREPARE, mutation: true }, async c => {
    const body = await request.json().catch(() => null);
    const parsed = z.object({ action: z.enum(["preview", "prepare"]), document: taxDocumentSchema, requestKey: taxRequestKey.optional() }).safeParse(body);
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid tax document" }, { status: 422 });
    if (parsed.data.action === "preview") return Response.json(await taxDocumentPreview(c.tenantPrisma, scope(c), parsed.data.document));
    if (!parsed.data.requestKey) return Response.json({ error: "Provide a stable request key" }, { status: 422 });
    const document = await prepareTaxDocument(c.tenantPrisma, scope(c), parsed.data.document, parsed.data.requestKey);
    return Response.json({ id: document.id, status: document.status }, { status: 201 });
  });
}

export async function PATCH(request: Request) {
  const parsed = taxDocumentCommand.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid tax document action" }, { status: 422 });
  const command = parsed.data;
  const permission = {
    submit: PERMISSIONS.ACCOUNTING_PREPARE, cancel: PERMISSIONS.ACCOUNTING_PREPARE,
    approve: PERMISSIONS.ACCOUNTING_APPROVE, reject: PERMISSIONS.ACCOUNTING_APPROVE,
    post: PERMISSIONS.ACCOUNTING_POST, reverse: PERMISSIONS.ACCOUNTING_POST,
  }[command.action];
  return withFinanceRoute(request, { permission, mutation: true }, async c => {
    const saved = await commandTaxDocument(c.tenantPrisma, scope(c), command);
    return Response.json({ id: saved.id, status: saved.status, postedEntryId: saved.postedEntryId });
  });
}
