require("dotenv/config");

const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient: MasterClient } = require("../prisma/generated/master");
const { PrismaClient: TenantClient } = require("../prisma/generated/tenant");

async function main() {
  const master = new MasterClient({
    adapter: new PrismaPg({ connectionString: process.env.MASTER_DATABASE_URL }),
  });
  const tenant = new TenantClient({
    adapter: new PrismaPg({ connectionString: process.env.TENANT_DATABASE_URL }),
  });

  try {
    const [superAdmins, organizations, tenantOrganizations, branches, users] = await Promise.all([
      master.superAdmin.findMany({ select: { email: true, name: true } }),
      master.organization.count(),
      tenant.organization.count(),
      tenant.branch.count(),
      tenant.user.count(),
    ]);

    console.log(
      JSON.stringify(
        {
          superAdmins,
          masterOrganizations: organizations,
          tenantOrganizations,
          tenantBranches: branches,
          tenantUsers: users,
        },
        null,
        2
      )
    );
  } finally {
    await master.$disconnect();
    await tenant.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
