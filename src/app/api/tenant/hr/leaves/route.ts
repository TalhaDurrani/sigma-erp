import { NextRequest, NextResponse } from "next/server";
import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";

export async function GET(request: NextRequest) {
  try {
    const context = await getOrgContext();
    if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const tenantPrisma = createTenantClient(context.org.dbUrl);

    // Fetch leaves with the associated employee and user details
    const leaves = await tenantPrisma.leaveRequest.findMany({
      where: { organizationId: context.orgId },
      include: {
        employee: {
          include: {
            user: { select: { name: true, email: true } },
            departmentLookup: { select: { name: true } }
          }
        },
        approvedBy: { select: { name: true } }
      },
      orderBy: { createdAt: "desc" },
    });

    await tenantPrisma.$disconnect();
    return NextResponse.json({ leaves });
  } catch (error: any) {
    console.error("Error fetching leaves:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const context = await getOrgContext();
    if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { employeeId, type, startDate, endDate, reason } = body;

    if (!employeeId || !type || !startDate || !endDate) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    
    // Calculate total days
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const totalDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1; 

    const tenantPrisma = createTenantClient(context.org.dbUrl);

    const leave = await tenantPrisma.leaveRequest.create({
      data: {
        organizationId: context.orgId,
        branchId: context.branchId || null,
        employeeId,
        type,
        startDate: start,
        endDate: end,
        totalDays,
        reason,
        status: "PENDING",
      },
      include: {
        employee: { include: { user: { select: { name: true } } } }
      }
    });

    await tenantPrisma.$disconnect();
    return NextResponse.json({ leave }, { status: 201 });
  } catch (error: any) {
    console.error("Error creating leave:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}