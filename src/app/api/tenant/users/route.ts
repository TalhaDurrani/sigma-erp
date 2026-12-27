import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";
import { normalizeEmail } from "@/lib/validation";

// --- GET: Fetches all users for the organization ---
export async function GET() {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org, roleName, branchId } = context;

    if (roleName !== "Admin" && !branchId) {
      return Response.json({ error: "No branch assigned" }, { status: 403 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);

    const users = await tenantPrisma.user.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        ...(roleName === "Admin" ? {} : { branchId }),
      },
      include: {
        branch: true,
        role: true,
      },
      orderBy: { createdAt: "desc" },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ 
      users: users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
        branchId: user.branchId,
        branchName: user.branch?.name ?? null,
        roleId: user.roleId,
        role: user.role?.name ?? "Unknown",
      })) 
    });
  } catch (err) {
    console.error("Error fetching users:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

// --- POST: Creates a new user ---
export async function POST(request: Request) {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org, roleName } = context;
    
    // Only an Admin can create new users
    if (roleName !== "Admin") {
      return Response.json({ error: "Admin role required to create users" }, { status: 403 });
    }

    // Now we extract roleId directly from the request body
    const { name, email, password, branchId, roleId } = await request.json();
    const normalizedEmail = normalizeEmail(email);
    
    if (!name || !normalizedEmail || !password || !branchId || !roleId) {
      return Response.json({ error: "name, email, password, branchId, and roleId are required" }, { status: 400 });
    }

    if (typeof password !== "string" || password.length < 8) {
      return Response.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);

    // 1. Verify the branch exists
    const branch = await tenantPrisma.branch.findFirst({
      where: { id: branchId, organizationId: orgId, status: "ACTIVE" },
    });

    if (!branch) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Branch not found" }, { status: 404 });
    }

    // 2. Verify the role actually exists in this organization
    const roleToAssign = await tenantPrisma.role.findFirst({
      where: { id: roleId, organizationId: orgId }
    });

    if (!roleToAssign || (roleToAssign.branchId && roleToAssign.branchId !== branchId)) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Selected role is not available for this branch" }, { status: 404 });
    }

    // 3. Ensure email is unique
    const existingEmail = await tenantPrisma.user.findFirst({
      where: { organizationId: orgId, email: normalizedEmail, deletedAt: null },
    });
    
    if (existingEmail) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Email already in use" }, { status: 409 });
    }

    // 4. Hash password and create the user
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await tenantPrisma.user.create({
      data: {
        organizationId: orgId,
        branchId,
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        roleId: roleToAssign.id, // Assigning the dynamic role!
        status: "ACTIVE",
        companyMemberships: { create: { organizationId: orgId, companyId: branch.companyId } },
      },
    });

    await tenantPrisma.$disconnect();

    return Response.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
        branchId: user.branchId,
        roleId: roleToAssign.id,
        role: roleToAssign.name,
      },
    }, { status: 201 });
  } catch (err) {
    console.error("Error creating user:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
