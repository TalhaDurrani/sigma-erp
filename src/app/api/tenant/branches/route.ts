import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";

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
      where: { organizationId: orgId, status: "ACTIVE" },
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
    if (context.roleName !== "Admin") {
      return Response.json({ error: "Admin role required" }, { status: 403 });
    }

    const { name, location, isHeadOffice = false, adminName, adminEmail, adminPassword } = await request.json();

    if (!name) {
      return Response.json({ error: "Branch name is required" }, { status: 400 });
    }

    const createAdmin = adminName || adminEmail || adminPassword;
    if (createAdmin && (!adminName || !adminEmail || !adminPassword)) {
      return Response.json({ error: "Branch admin name, email, and password are required" }, { status: 400 });
    }

    if (createAdmin && String(adminPassword).length < 8) {
      return Response.json({ error: "Admin password must be at least 8 characters" }, { status: 400 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);
    
    const existingCount = await tenantPrisma.branch.count({
      where: { organizationId: orgId, status: "ACTIVE" },
    });

    if (existingCount >= org.maxBranches) {
      await tenantPrisma.$disconnect();
      return Response.json(
        { error: `Maximum ${org.maxBranches} branches allowed. Upgrade your plan to add more.` },
        { status: 403 }
      );
    }

    if (isHeadOffice) {
      const existingHeadOffice = await tenantPrisma.branch.findFirst({
        where: { organizationId: orgId, status: "ACTIVE", isHeadOffice: true },
      });

      if (existingHeadOffice) {
        await tenantPrisma.$disconnect();
        return Response.json({ error: "Head office already exists" }, { status: 409 });
      }
    }

    const branchCreation = await tenantPrisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({
        data: {
          organizationId: orgId,
          name,
          location,
          isHeadOffice,
          status: "ACTIVE",
        },
      });

      if (!createAdmin) {
        return { branch, user: null };
      }

      const existingEmail = await tx.user.findFirst({
        where: { organizationId: orgId, email: adminEmail, deletedAt: null },
      });
      if (existingEmail) {
        throw new Error("Admin email already in use");
      }

      const roleName = "Branch Admin";
      const branchRole = await tx.role.upsert({
        where: {
          organizationId_branchId_name: {
            organizationId: orgId,
            branchId: branch.id,
            name: roleName,
          },
        },
        update: {
          permissions: { "*": true },
        },
        create: {
          organizationId: orgId,
          branchId: branch.id,
          name: roleName,
          isSystem: false,
          permissions: { "*": true },
        },
      });

      const passwordHash = await bcrypt.hash(adminPassword, 10);

      const user = await tx.user.create({
        data: {
          organizationId: orgId,
          branchId: branch.id,
          name: String(adminName).trim(),
          email: String(adminEmail).trim().toLowerCase(),
          passwordHash,
          roleId: branchRole.id,
          status: "ACTIVE",
        },
      });

      return { branch, user };
    });

    await tenantPrisma.$disconnect();

    return Response.json({ branch: branchCreation.branch, user: branchCreation.user }, { status: 201 });
  } catch (err) {
    console.error("Error creating branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
