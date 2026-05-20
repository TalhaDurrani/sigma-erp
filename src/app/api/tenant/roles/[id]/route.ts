import { NextRequest, NextResponse } from "next/server";
import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getOrgContext();
    if (!context) return NextResponse.json({ error: "No organization context" }, { status: 400 });

    const { orgId, org, roleName } = context;
    if (roleName !== "Admin") return NextResponse.json({ error: "Admin role required" }, { status: 403 });

    const { id } = await params;
    const { name, permissions } = await request.json();

    const tenantPrisma = createTenantClient(org.dbUrl);

    // 1. Fetch existing role
    const existingRole = await tenantPrisma.role.findUnique({ where: { id } });
    
    if (!existingRole || existingRole.organizationId !== orgId) {
      await tenantPrisma.$disconnect();
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    // 2. Protect system roles from being edited
    if (existingRole.isSystem) {
      await tenantPrisma.$disconnect();
      return NextResponse.json({ error: "Cannot modify system roles" }, { status: 403 });
    }

    // 3. Update the role
    const updatedRole = await tenantPrisma.role.update({
      where: { id },
      data: {
        name: name?.trim(),
        permissions: permissions || {},
      },
    });

    await tenantPrisma.$disconnect();
    return NextResponse.json({ role: updatedRole });
  } catch (err) {
    console.error("Error updating role:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getOrgContext();
    if (!context) return NextResponse.json({ error: "No organization context" }, { status: 400 });

    const { orgId, org, roleName } = context;
    if (roleName !== "Admin") return NextResponse.json({ error: "Admin role required" }, { status: 403 });

    const { id } = await params;
    const tenantPrisma = createTenantClient(org.dbUrl);

    // 1. Fetch existing role and see how many users have it
    const existingRole = await tenantPrisma.role.findUnique({ 
      where: { id },
      include: { _count: { select: { users: true } } }
    });

    if (!existingRole || existingRole.organizationId !== orgId) {
      await tenantPrisma.$disconnect();
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    // 2. Protect system roles
    if (existingRole.isSystem) {
      await tenantPrisma.$disconnect();
      return NextResponse.json({ error: "Cannot delete system roles" }, { status: 403 });
    }

    // 3. Protect roles that are currently assigned to users
    if (existingRole._count.users > 0) {
      await tenantPrisma.$disconnect();
      return NextResponse.json({ error: "Cannot delete a role that is assigned to users. Reassign them first." }, { status: 400 });
    }

    // 4. Delete the role
    await tenantPrisma.role.delete({ where: { id } });

    await tenantPrisma.$disconnect();
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Error deleting role:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}