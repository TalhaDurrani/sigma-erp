import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";
import { mergePermissions } from "@/lib/permissions";
import { normalizeEmail } from "@/lib/validation";

export async function POST(request: Request) {
  let tenantPrisma: ReturnType<typeof createTenantClient> | null = null;

  try {
    const body = await request.json();
    const { email, password, subdomain: bodySubdomain } = body;
    const normalizedEmail = normalizeEmail(email);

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

    if (!normalizedEmail || typeof password !== "string" || !password) {
      return Response.json({ error: "Valid email and password required" }, { status: 400 });
    }

    // Get organization to find tenant DB URL
    const org = await masterPrisma.organization.findUnique({
      where: { id: finalOrgId },
    });

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    // Create tenant DB client dynamically
    tenantPrisma = createTenantClient(org.dbUrl);

    // Find user
    const user = await tenantPrisma.user.findFirst({
      where: {
        organizationId: finalOrgId,
        email: normalizedEmail,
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
    const permissions = mergePermissions(role?.permissions, user.customPermissions);
    const membership = await tenantPrisma.companyMembership.findFirst({
      where: { organizationId: finalOrgId, userId: user.id, isActive: true, ...(branch ? { companyId: branch.companyId } : { company: { isDefault: true } }) },
      include: { company: { select: { books: { where: { isPrimary: true, isActive: true }, select: { id: true } } } } },
    });
    if (!membership) return Response.json({ error: "No active company membership; contact your administrator" }, { status: 403 });

    // Create session token
    const token = await createTenantToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      organizationId: finalOrgId,
      branchId: user.branchId,
      companyId: membership.companyId,
      bookId: membership.company.books[0]?.id,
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
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: TENANT_MAX_AGE_SECONDS,
      path: "/",
    });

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
  } finally {
    await tenantPrisma?.$disconnect();
  }
}
