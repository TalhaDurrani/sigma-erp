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

export async function GET() {
  try {
    const headersList = await headers();
    const orgId = headersList.get("x-organization-id");
    
    if (!orgId) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    // Get org to find tenant DB URL
    const org = await masterPrisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    // Fetch branches from tenant DB
    const tenantPrisma = createTenantClient(org.dbUrl);
    const branches = await tenantPrisma.branch.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "asc" },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ branches });
  } catch (err) {
    console.error("Error fetching branches:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const context = await getOrgContext();
    if (!context) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const { orgId, org } = context;
    const { name, location, isHeadOffice = false } = await request.json();

    if (!name) {
      return Response.json({ error: "Branch name is required" }, { status: 400 });
    }

    // Check maxBranches limit
    const tenantPrisma = createTenantClient(org.dbUrl);
    
    const existingCount = await tenantPrisma.branch.count({
      where: { organizationId: orgId },
    });

    if (existingCount >= org.maxBranches) {
      await tenantPrisma.$disconnect();
      return Response.json(
        { error: `Maximum ${org.maxBranches} branches allowed. Upgrade your plan to add more.` },
        { status: 403 }
      );
    }

    // Create branch
    const branch = await tenantPrisma.branch.create({
      data: {
        organizationId: orgId,
        name,
        location,
        isHeadOffice,
      },
    });

    await tenantPrisma.$disconnect();

    return Response.json({ branch }, { status: 201 });
  } catch (err) {
    console.error("Error creating branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
