import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";
import bcrypt from "bcryptjs";

export async function GET() {
  try {
    const context = await getOrgContext();
    if (!context) return Response.json({ error: "No context" }, { status: 400 });

    const { orgId, org } = context;
    const tenantPrisma = createTenantClient(org.dbUrl);

    const employees = await tenantPrisma.employeeProfile.findMany({
      where: { organizationId: orgId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
        departmentLookup: true,
        designationLookup: true,
        branch: true,
      },
      orderBy: { createdAt: "desc" },
    });

    await tenantPrisma.$disconnect();
    return Response.json({ employees });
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
    const body = await request.json();
    const { 
      name, email, password, branchId, departmentId, designationId, 
      salary, joiningDate, employeeType 
    } = body;

    if (!name || !email || !password || !branchId || !salary || !joiningDate) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    const tenantPrisma = createTenantClient(org.dbUrl);

    // Get default employee role
    let role = await tenantPrisma.role.findFirst({
      where: { organizationId: orgId, name: "Employee" }
    });

    if (!role) {
      // Create it if it doesn't exist
      role = await tenantPrisma.role.create({
        data: {
          organizationId: orgId,
          name: "Employee",
          permissions: {},
          isSystem: true
        }
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const employee = await tenantPrisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId: orgId,
          branchId,
          name,
          email: email.toLowerCase(),
          passwordHash,
          roleId: role.id,
          status: "ACTIVE",
        }
      });

      return await tx.employeeProfile.create({
        data: {
          organizationId: orgId,
          branchId,
          userId: user.id,
          departmentId: departmentId || null,
          designationId: designationId || null,
          salary: parseFloat(salary),
          joiningDate: new Date(joiningDate),
          employeeType: employeeType || "FULL_TIME",
          status: "ACTIVE",
        },
        include: {
          user: true
        }
      });
    });

    await tenantPrisma.$disconnect();
    return Response.json({ employee }, { status: 201 });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
