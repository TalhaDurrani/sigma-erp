import bcrypt from "bcryptjs";
import { PrismaClient as MasterClient } from "./generated/master";
import { PrismaClient as TenantClient } from "./generated/tenant";
import { PrismaPg } from "@prisma/adapter-pg";

const masterDbUrl = process.env.MASTER_DATABASE_URL;
const tenantDbUrl = process.env.TENANT_DATABASE_URL;

if (!masterDbUrl || !tenantDbUrl) {
  console.error("Error: MASTER_DATABASE_URL and TENANT_DATABASE_URL must be set in .env");
  process.exit(1);
}

const masterAdapter = new PrismaPg({ connectionString: masterDbUrl! });
const masterPrisma = new MasterClient({ adapter: masterAdapter as never });

const tenantAdapter = new PrismaPg({ connectionString: tenantDbUrl! });
const tenantPrisma = new TenantClient({ adapter: tenantAdapter as never });

async function main() {
  // Create superadmin if doesn't exist
  const superAdminEmail = "admin@sigma.com";
  const superAdminPassword = "admin123";
  
  const existingSuperAdmin = await masterPrisma.superAdmin.findFirst({
    where: { email: superAdminEmail },
  });

  if (!existingSuperAdmin) {
    const passwordHash = await bcrypt.hash(superAdminPassword, 10);
    await masterPrisma.superAdmin.create({
      data: {
        name: "Super Admin",
        email: superAdminEmail,
        passwordHash,
      },
    });
    console.log("✅ SuperAdmin created: admin@sigma.com / admin123");
  }

  const organization = await masterPrisma.organization.upsert({
    where: { subdomain: "default" },
    update: {},
    create: {
      name: "Default Organization",
      subdomain: "default",
      dbUrl: tenantDbUrl!
    },
  });

  let adminRole = await tenantPrisma.role.findFirst({
    where: { organizationId: organization.id, name: "Admin" },
  });
  if (!adminRole) {
    adminRole = await tenantPrisma.role.create({
      data: { organizationId: organization.id, name: "Admin" },
    });
  }

  let department = await tenantPrisma.department.findFirst({
    where: { organizationId: organization.id, name: "Engineering" },
  });
  if (!department) {
    department = await tenantPrisma.department.create({
      data: { organizationId: organization.id, name: "Engineering" },
    });
  }

  let designation = await tenantPrisma.designation.findFirst({
    where: { organizationId: organization.id, name: "Software Engineer" },
  });
  if (!designation) {
    designation = await tenantPrisma.designation.create({
      data: { organizationId: organization.id, name: "Software Engineer" },
    });
  }

  let assetType = await tenantPrisma.assetType.findFirst({
    where: { organizationId: organization.id, name: "Laptop" },
  });
  if (!assetType) {
    assetType = await tenantPrisma.assetType.create({
      data: {
        organizationId: organization.id,
        name: "Laptop",
        requiredFields: ["RAM", "Processor"],
      },
    });
  }

  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@example.com";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "admin123";

  const existingAdmin = await tenantPrisma.user.findFirst({
    where: {
      organizationId: organization.id,
      email: adminEmail,
      deletedAt: null,
    },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);

    await tenantPrisma.user.create({
      data: {
        organizationId: organization.id,
        name: "Administrator",
        email: adminEmail,
        passwordHash,
        roleId: adminRole.id,
      },
    });
  }

  console.log("Seed complete. Admin role and user are ready.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await masterPrisma.$disconnect();
    await tenantPrisma.$disconnect();
  });
