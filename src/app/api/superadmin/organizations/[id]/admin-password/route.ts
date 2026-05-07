import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";

// Helper function to get admin user info
async function getAdminUser(orgId: string, orgDbUrl: string) {
  const tenantPrisma = createTenantClient(orgDbUrl);

  try {
    // Find the first admin user (or any active user)
    const adminUser = await tenantPrisma.user.findFirst({
      where: {
        organizationId: orgId,
        status: "ACTIVE",
        deletedAt: null,
      },
      include: { role: true },
      orderBy: { createdAt: "asc" },
    });

    return adminUser;
  } finally {
    await tenantPrisma.$disconnect();
  }
}

// GET endpoint to fetch admin user info
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Get organization to find tenant DB URL
    const org = await masterPrisma.organization.findUnique({
      where: { id },
    });

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    const adminUser = await getAdminUser(id, org.dbUrl);

    if (!adminUser) {
      return Response.json(
        { error: "No active user found in this organization" },
        { status: 404 }
      );
    }

    return Response.json({
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        role: adminUser.role?.name || "Unknown",
      },
    });
  } catch (err) {
    console.error("Error fetching admin user:", err);
    return Response.json(
      { error: "Failed to fetch admin user" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { newPassword } = body;

    if (!newPassword || newPassword.length < 8) {
      return Response.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    // Get organization to find tenant DB URL
    const org = await masterPrisma.organization.findUnique({
      where: { id },
    });

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    // Get admin user using helper
    const adminUser = await getAdminUser(id, org.dbUrl);

    if (!adminUser) {
      return Response.json(
        { error: "No active user found in this organization" },
        { status: 404 }
      );
    }

    // Create tenant DB client for update
    const tenantPrisma = createTenantClient(org.dbUrl);

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, 10);

    // Update password
    await tenantPrisma.user.update({
      where: { id: adminUser.id },
      data: { passwordHash },
    });

    await tenantPrisma.$disconnect();

    return Response.json({
      success: true,
      message: "Admin password updated successfully",
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
      },
    });
  } catch (err) {
    console.error("Error updating admin password:", err);
    return Response.json(
      { error: "Failed to update admin password" },
      { status: 500 }
    );
  }
}
