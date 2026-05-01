import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";

export async function POST(request: Request) {
  try {
    // Get organization context from middleware headers
    const orgId = request.headers.get("x-organization-id");
    const subdomain = request.headers.get("x-subdomain");
    
    if (!orgId || !subdomain) {
      return Response.json({ error: "Invalid organization context" }, { status: 400 });
    }

    // Get organization to find tenant DB URL
    const org = await masterPrisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    const { email, password } = await request.json();
    if (!email || !password) {
      return Response.json({ error: "Email and password required" }, { status: 400 });
    }

    // Create tenant DB client dynamically
    const tenantPrisma = createTenantClient(org.dbUrl);

    // Find user with role
    const user = await tenantPrisma.user.findFirst({
      where: {
        organizationId: orgId,
        email,
        deletedAt: null,
      },
      include: {
        role: true,
      },
    });

    if (!user) {
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }

    // Parse permissions from role
    const permissions = (user.role.permissions as Record<string, boolean>) || {};

    // Create session token
    const token = await createTenantToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      organizationId: orgId,
      branchId: user.branchId,
      roleId: user.roleId,
      roleName: user.role.name,
      permissions,
    });

    // Set cookie
    const cookieStore = await cookies();
    cookieStore.set(TENANT_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: TENANT_MAX_AGE_SECONDS,
      path: "/",
    });

    await tenantPrisma.$disconnect();

    return Response.json({
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
        branchId: user.branchId,
      },
    });
  } catch (err) {
    console.error("Tenant login error:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
