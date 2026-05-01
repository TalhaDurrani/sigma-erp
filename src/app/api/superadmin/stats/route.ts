import { masterPrisma } from "@/lib/prisma/master";

export async function GET() {
  try {
    const [total, active, suspended, expired] = await Promise.all([
      masterPrisma.organization.count(),
      masterPrisma.organization.count({ where: { status: "ACTIVE" } }),
      masterPrisma.organization.count({ where: { status: "SUSPENDED" } }),
      masterPrisma.organization.count({ where: { status: "EXPIRED" } }),
    ]);
    const recentOrgs = await masterPrisma.organization.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { subscription: true },
    });
    return Response.json({ total, active, suspended, expired, recentOrgs });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
