import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";

async function getOrgContext() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const roleName = headersList.get("x-role-name");
  if (!orgId) return null;

  const org = await masterPrisma.organization.findUnique({ where: { id: orgId } });
  if (!org) return null;

  return { orgId, org, roleName };
}

export async function GET() {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org } = context;
    const tenantPrisma = createTenantClient(org.dbUrl);

    const users = await tenantPrisma.user.findMany({
      where: { organizationId: orgId, deletedAt: null },
      include: {
        branch: true,
        role: true,
      },
      orderBy: { createdAt: "desc" },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      branchId: user.branchId,
      branchName: user.branch?.name ?? null,
      role: user.role?.name ?? "Unknown",
    })) });
  } catch (err) {
    console.error("Error fetching users:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org, roleName } = context;
    if (roleName !== "Admin") {
      return Response.json({ error: "Admin role required" }, { status: 403 });
    }

    const { name, email, password, branchId } = await request.json();
    if (!name || !email || !password || !branchId) {
      return Response.json({ error: "name, email, password, and branchId are required" }, { status: 400 });
    }

    if (typeof password !== "string" || password.length < 8) {
      return Response.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);

    const branch = await tenantPrisma.branch.findFirst({
      where: { id: branchId, organizationId: orgId, status: "ACTIVE" },
    });

    if (!branch) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Branch not found" }, { status: 404 });
    }

    const existingEmail = await tenantPrisma.user.findFirst({
      where: { organizationId: orgId, email, deletedAt: null },
    });
    if (existingEmail) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Email already in use" }, { status: 409 });
    }

    const adminRole = await tenantPrisma.role.findFirst({
      where: { organizationId: orgId, name: "Admin", branchId: null },
    });

    if (!adminRole) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Admin role not found" }, { status: 500 });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await tenantPrisma.user.create({
      data: {
        organizationId: orgId,
        branchId,
        name: String(name).trim(),
        email: String(email).trim().toLowerCase(),
        passwordHash,
        roleId: adminRole.id,
        status: "ACTIVE",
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
        role: adminRole.name,
      },
    }, { status: 201 });
  } catch (err) {
    console.error("Error creating user:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
