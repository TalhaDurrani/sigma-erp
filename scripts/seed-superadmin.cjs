require("dotenv/config");

const bcrypt = require("bcryptjs");
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../prisma/generated/master");

async function main() {
  const connectionString = process.env.MASTER_DATABASE_URL;
  if (!connectionString) {
    throw new Error("MASTER_DATABASE_URL is required");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const passwordHash = await bcrypt.hash("Durrani1234", 10);
    const admin = await prisma.superAdmin.upsert({
      where: { email: "talha@sigmasquare.ai" },
      update: {
        name: "Talha",
        passwordHash,
      },
      create: {
        name: "Talha",
        email: "talha@sigmasquare.ai",
        passwordHash,
      },
    });

    console.log(`Seeded superadmin: ${admin.email}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
