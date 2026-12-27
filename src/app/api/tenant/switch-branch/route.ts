import { verifyTenantToken, createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";
import { cookies } from "next/headers";
import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";

export async function POST(request: Request) {
  try {
    const { branchId } = await request.json();
    
    if (!branchId) {
      return Response.json({ error: "branchId required" }, { status: 400 });
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(TENANT_COOKIE_NAME)?.value;
    
    if (!token) {
      return Response.json({ error: "Not authenticated" }, { status: 401 });
    }

    const session = await verifyTenantToken(token);
    if (!session) {
      return Response.json({ error: "Invalid session" }, { status: 401 });
    }

    const headersList = await headers();
    const orgId = headersList.get("x-organization-id");
    if (!orgId || orgId !== session.organizationId) {
      return Response.json({ error: "Invalid organization context" }, { status: 403 });
    }

    if (session.roleName !== "Admin") {
      return Response.json({ error: "Only organization admins can switch branches" }, { status: 403 });
    }

    const org = await masterPrisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);
    const branch = await tenantPrisma.branch.findFirst({
      where: {
        id: branchId,
        organizationId: orgId,
        status: "ACTIVE",
        company: { ...(session.companyId ? { id: session.companyId } : { isDefault: true }), memberships: { some: { userId: session.userId, isActive: true } } },
      },
    });
    await tenantPrisma.$disconnect();

    if (!branch) {
      return Response.json({ error: "Branch not found or archived" }, { status: 404 });
    }

    // Create new token with updated branch
    const newToken = await createTenantToken({
      userId: session.userId,
      email: session.email,
      name: session.name,
      organizationId: session.organizationId,
      branchId,
      companyId: branch.companyId,
      bookId: session.bookId,
      roleId: session.roleId,
      roleName: session.roleName,
      permissions: session.permissions,
    });

    // Update cookie
    cookieStore.set(TENANT_COOKIE_NAME, newToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: TENANT_MAX_AGE_SECONDS,
      path: "/",
    });

    return Response.json({ ok: true });
  } catch (err) {
    console.error("Error switching branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
