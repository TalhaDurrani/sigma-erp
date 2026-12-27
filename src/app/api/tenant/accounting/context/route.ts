import { cookies } from "next/headers";
import { z } from "zod";
import { withTenantRoute } from "@/lib/api-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";

const schema = z.object({ companyId: z.string().uuid(), bookId: z.string().uuid(), branchId: z.string().uuid() });
export async function POST(request: Request) {
  return withTenantRoute(request, { module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, mutation: true }, async ({ tenantPrisma, orgId, currentUser, session }) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Select company, book and branch" }, { status: 422 });
    const input = parsed.data;
    const [membership, book, branch] = await Promise.all([
      tenantPrisma.companyMembership.findFirst({ where: { organizationId: orgId, userId: currentUser.id, companyId: input.companyId, isActive: true } }),
      tenantPrisma.accountingBook.findFirst({ where: { organizationId: orgId, companyId: input.companyId, id: input.bookId, isActive: true } }),
      tenantPrisma.branch.findFirst({ where: { organizationId: orgId, companyId: input.companyId, id: input.branchId, status: "ACTIVE" } }),
    ]);
    if (!membership || !book || !branch || (currentUser.roleName !== "Admin" && input.branchId !== currentUser.branchId)) return Response.json({ error: "Company, book or branch access denied" }, { status: 403 });
    const token = await createTenantToken({ ...session, ...input, roleName: currentUser.roleName, roleId: currentUser.roleId, permissions: currentUser.permissions });
    (await cookies()).set(TENANT_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TENANT_MAX_AGE_SECONDS });
    return Response.json({ ok: true, ...input });
  });
}
