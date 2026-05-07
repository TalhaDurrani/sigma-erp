import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";

export async function GET() {
  try {
    const context = await getOrgContext();
    if (!context) return Response.json({ error: "No context" }, { status: 400 });

    const { orgId, org } = context;
    const tenantPrisma = createTenantClient(org.dbUrl);

    const departments = await tenantPrisma.department.findMany({
      where: { organizationId: orgId },
      include: {
        branch: true,
        head: true,
      },
      orderBy: { name: "asc" },
    });

    await tenantPrisma.$disconnect();
    return Response.json({ departments });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const context = await getOrgContext();
    if (!context) return Response.json({ error: "No context" }, { status: 400 });

    const { orgId, org } = context;
    const { name, branchId, headId } = await request.json();

    if (!name) return Response.json({ error: "Name is required" }, { status: 400 });

    const tenantPrisma = createTenantClient(org.dbUrl);

    const department = await tenantPrisma.department.create({
      data: {
        organizationId: orgId,
        branchId: branchId || null,
        name,
        headId: headId || null,
      },
    });

    await tenantPrisma.$disconnect();
    return Response.json({ department }, { status: 201 });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
