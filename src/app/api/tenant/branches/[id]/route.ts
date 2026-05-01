import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";

async function getOrgContext() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  if (!orgId) return null;
  
  const org = await masterPrisma.organization.findUnique({
    where: { id: orgId },
  });
  
  if (!org) return null;
  return { orgId, org };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org } = context;
    const { id } = await params;
    const { name, location, isHeadOffice } = await request.json();

    const tenantPrisma = createTenantClient(org.dbUrl);

    // Verify branch belongs to this org
    const existing = await tenantPrisma.branch.findFirst({
      where: { id, organizationId: orgId },
    });

    if (!existing) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Branch not found" }, { status: 404 });
    }

    const branch = await tenantPrisma.branch.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(location !== undefined ? { location } : {}),
        ...(isHeadOffice !== undefined ? { isHeadOffice } : {}),
      },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ branch });
  } catch (err) {
    console.error("Error updating branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org } = context;
    const { id } = await params;

    const tenantPrisma = createTenantClient(org.dbUrl);

    // Verify branch belongs to this org
    const existing = await tenantPrisma.branch.findFirst({
      where: { id, organizationId: orgId },
    });

    if (!existing) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Branch not found" }, { status: 404 });
    }

    // Prevent deleting head office if it's the only branch
    if (existing.isHeadOffice) {
      const count = await tenantPrisma.branch.count({
        where: { organizationId: orgId },
      });
      if (count === 1) {
        await tenantPrisma.$disconnect();
        return Response.json(
          { error: "Cannot delete the only branch. Create another branch first." },
          { status: 400 }
        );
      }
    }

    await tenantPrisma.branch.delete({
      where: { id },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ ok: true });
  } catch (err) {
    console.error("Error deleting branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
