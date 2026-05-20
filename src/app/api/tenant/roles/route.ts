import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";

export async function GET() {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org } = context;
    const tenantPrisma = createTenantClient(org.dbUrl);

    const roles = await tenantPrisma.role.findMany({
      where: { organizationId: orgId },
      include: {
        _count: {
          select: { users: true }, // Helpful for the UI to see how many users have this role
        },
      },
      // CHANGED THIS LINE: Sort alphabetically by name since createdAt doesn't exist on this model
      orderBy: { name: "asc" }, 
    });

    await tenantPrisma.$disconnect();

    return Response.json({ roles });
  } catch (err) {
    console.error("Error fetching roles:", err);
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

    const body = await request.json();
    const { name, permissions, branchId } = body;

    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return Response.json({ error: "Valid role name is required" }, { status: 400 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);

    // Ensure role name is unique for this org
    const existingRole = await tenantPrisma.role.findFirst({
      where: { 
        organizationId: orgId, 
        name: name.trim(),
        branchId: branchId || null 
      },
    });

    if (existingRole) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "A role with this name already exists" }, { status: 409 });
    }

    // Create custom role (isSystem defaults to false automatically per your schema, but it's good to be explicit if you mapped it)
    const role = await tenantPrisma.role.create({
      data: {
        organizationId: orgId,
        branchId: branchId || null,
        name: name.trim(),
        isSystem: false, 
        permissions: permissions || {}, // JSON object array representing permissions
      },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ role }, { status: 201 });
  } catch (err) {
    console.error("Error creating role:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}