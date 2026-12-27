import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";
import { invalidateTenantHrReferenceCache } from "@/lib/tenant-data";
import { getTenantSessionContext } from "@/lib/api-utils";

async function getOrgContext() {
  const signed = await getTenantSessionContext();
  if (!signed) return null;
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const roleName = headersList.get("x-role-name");
  const branchId = headersList.get("x-branch-id");
  if (!orgId) return null;
  
  const org = await masterPrisma.organization.findUnique({
    where: { id: orgId },
  });
  
  if (!org) return null;
  return { orgId, org, roleName, branchId, companyId: signed.session.companyId, userId: signed.session.userId };
}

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

    // Fetch branches from tenant DB
    const tenantPrisma = createTenantClient(org.dbUrl);
    const company = await tenantPrisma.company.findFirst({ where: { organizationId: orgId, ...(context.companyId ? { id: context.companyId } : { isDefault: true }), memberships: { some: { userId: context.userId, isActive: true } } } });
    if (!company) { await tenantPrisma.$disconnect(); return Response.json({ error: "Company access denied" }, { status: 403 }); }
    const branches = await tenantPrisma.branch.findMany({
      where: {
        organizationId: orgId,
        companyId: company.id,
        status: "ACTIVE",
        ...(roleName === "Admin" ? {} : { id: branchId! }),
      },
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
    const company = await tenantPrisma.company.findFirst({ where: { organizationId: orgId, ...(context.companyId ? { id: context.companyId } : { isDefault: true }), memberships: { some: { userId: context.userId, isActive: true } } } });
    if (!company) { await tenantPrisma.$disconnect(); return Response.json({ error: "Company access denied" }, { status: 403 }); }
    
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
        where: { organizationId: orgId, companyId: company.id, status: "ACTIVE", isHeadOffice: true },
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
          companyId: company.id,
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
          companyMemberships: { create: { organizationId: orgId, companyId: company.id } },
        },
      });

      return { branch, user };
    });

    await tenantPrisma.$disconnect();

    invalidateTenantHrReferenceCache(context.orgId);
    return Response.json({ branch: branchCreation.branch, user: branchCreation.user ? { id: branchCreation.user.id, name: branchCreation.user.name, email: branchCreation.user.email } : null }, { status: 201 });
  } catch (err) {
    console.error("Error creating branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
