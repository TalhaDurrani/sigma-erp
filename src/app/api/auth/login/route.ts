import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, subdomain: bodySubdomain } = body;

    // Get organization context from middleware headers or request body
    const orgId = request.headers.get("x-organization-id");
    const subdomain = request.headers.get("x-subdomain") || bodySubdomain;

    if (!subdomain) {
      return Response.json({ error: "Subdomain is required" }, { status: 400 });
    }

    // If orgId not in headers, fetch from subdomain
    let finalOrgId = orgId;
    if (!finalOrgId) {
      const org = await masterPrisma.organization.findUnique({
        where: { subdomain },
      });
      if (!org) {
        return Response.json({ error: "Organization not found" }, { status: 404 });
      }
      finalOrgId = org.id;
    }

    if (!email || !password) {
      return Response.json({ error: "Email and password required" }, { status: 400 });
    }

    // Get organization to find tenant DB URL
    const org = await masterPrisma.organization.findUnique({
      where: { id: finalOrgId },
    });

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    // Create tenant DB client dynamically
    const tenantPrisma = createTenantClient(org.dbUrl);

    // Find user
    const user = await tenantPrisma.user.findFirst({
      where: {
        organizationId: finalOrgId,
        email,
        status: "ACTIVE",
        deletedAt: null,
      },
    });

    if (!user) {
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }

    // Fetch role and branch separately
    const [role, branch] = await Promise.all([
      user.roleId ? tenantPrisma.role.findUnique({ where: { id: user.roleId } }) : null,
      user.branchId ? tenantPrisma.branch.findUnique({ where: { id: user.branchId } }) : null,
    ]);

    if (branch && branch.status !== "ACTIVE") {
      return Response.json({ error: "Your branch is archived" }, { status: 403 });
    }

    // Parse permissions from role
    const permissions = (role?.permissions as Record<string, boolean>) || {};

    // Create session token
    const token = await createTenantToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      organizationId: finalOrgId,
      branchId: user.branchId,
      roleId: user.roleId,
      roleName: role?.name || "Unknown",
      permissions,
    });

    await tenantPrisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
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
        role: role?.name || "Unknown",
        branchId: user.branchId,
      },
    });
  } catch (err) {
    console.error("Tenant login error:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
