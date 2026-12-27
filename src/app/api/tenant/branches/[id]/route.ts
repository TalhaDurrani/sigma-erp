import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import { invalidateTenantHrReferenceCache } from "@/lib/tenant-data";

async function getOrgContext() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const roleName = headersList.get("x-role-name");
  if (!orgId) return null;
  
  const org = await masterPrisma.organization.findUnique({
    where: { id: orgId },
  });
  
  if (!org) return null;
  return { orgId, org, roleName };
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
    if (context.roleName !== "Admin") {
      return Response.json({ error: "Admin role required" }, { status: 403 });
    }

    const { id } = await params;
    const { name, location, isHeadOffice } = await request.json();

    const tenantPrisma = createTenantClient(org.dbUrl);

    // Verify branch belongs to this org
    const existing = await tenantPrisma.branch.findFirst({
      where: { id, organizationId: orgId, status: "ACTIVE" },
    });

    if (!existing) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Branch not found" }, { status: 404 });
    }

    if (isHeadOffice === true && !existing.isHeadOffice) {
      const existingHeadOffice = await tenantPrisma.branch.findFirst({
        where: {
          organizationId: orgId,
          status: "ACTIVE",
          isHeadOffice: true,
          NOT: { id },
        },
      });

      if (existingHeadOffice) {
        await tenantPrisma.$disconnect();
        return Response.json({ error: "Head office already exists" }, { status: 409 });
      }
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

    invalidateTenantHrReferenceCache(context.orgId);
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
    if (context.roleName !== "Admin") {
      return Response.json({ error: "Admin role required" }, { status: 403 });
    }

    const { id } = await params;

    const tenantPrisma = createTenantClient(org.dbUrl);

    // Verify branch belongs to this org
    const existing = await tenantPrisma.branch.findFirst({
      where: { id, organizationId: orgId, status: "ACTIVE" },
    });

    if (!existing) {
      await tenantPrisma.$disconnect();
      return Response.json({ error: "Branch not found" }, { status: 404 });
    }

    if (existing.isHeadOffice) {
      await tenantPrisma.$disconnect();
      return Response.json(
        { error: "Cannot archive the head office branch." },
        { status: 400 }
      );
    }

    await tenantPrisma.branch.update({
      where: { id },
      data: {
        status: "ARCHIVED",
        archivedAt: new Date(),
      },
    });

    await tenantPrisma.$disconnect();

    invalidateTenantHrReferenceCache(context.orgId);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Error deleting branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
