import { cookies } from "next/headers";
import { z } from "zod";
import { withTenantRoute } from "@/lib/api-utils";
import { createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";
import { workspaceAllowed } from "@/modules/workspace/context";
import { hasModule } from "@/lib/modules";

const schema = z.object({ companyId: z.string().uuid(), branchId: z.string().uuid(), bookId: z.string().uuid().optional() });
export async function POST(request: Request) {
  return withTenantRoute(request, { mutation: true }, async context => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Select a valid company and branch" }, { status: 422 });
    const input = parsed.data, { tenantPrisma, orgId, currentUser, session } = context;
    const [membership, branch, books] = await Promise.all([
      tenantPrisma.companyMembership.findFirst({ where: { organizationId: orgId, companyId: input.companyId, userId: currentUser.id, isActive: true }, select: { permissions: true } }),
      tenantPrisma.branch.findFirst({ where: { organizationId: orgId, companyId: input.companyId, id: input.branchId, status: "ACTIVE" }, select: { id: true } }),
      tenantPrisma.accountingBook.findMany({ where: { organizationId: orgId, companyId: input.companyId, isActive: true }, select: { id: true, isPrimary: true } }),
    ]);
    if (!membership || !branch || (membership.permissions as Record<string, boolean>)["*"] === false || (currentUser.roleName !== "Admin" && input.branchId !== currentUser.branchId)) return Response.json({ error: "Company or branch access denied" }, { status: 403 });
    const canReadBooks = hasModule(context.org.activeModules, "accounting") && workspaceAllowed(context, membership.permissions as Record<string, boolean>, "accounting.view");
    const book = canReadBooks ? (input.bookId ? books.find(b => b.id === input.bookId) : books.find(b => b.isPrimary)) : undefined;
    if ((input.bookId && !canReadBooks) || (canReadBooks && !book)) return Response.json({ error: "Accounting book access denied" }, { status: 403 });
    const token = await createTenantToken({ ...session, companyId: input.companyId, branchId: input.branchId, bookId: book?.id, roleId: currentUser.roleId, roleName: currentUser.roleName, permissions: currentUser.permissions });
    (await cookies()).set(TENANT_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TENANT_MAX_AGE_SECONDS });
    return Response.json({ ok: true });
  });
}
