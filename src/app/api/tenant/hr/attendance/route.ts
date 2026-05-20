import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";

export async function GET(request: Request) {
  try {
    const context = await getOrgContext();
    if (!context) return Response.json({ error: "No context" }, { status: 400 });

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date"); // Expected Format: YYYY-MM-DD

    const tenantPrisma = createTenantClient(context.org.dbUrl);

    let whereClause: any = { organizationId: context.orgId };

    // Filter by specific date if provided by the frontend
    if (dateParam) {
      const targetDate = new Date(dateParam);
      const nextDate = new Date(targetDate);
      nextDate.setDate(nextDate.getDate() + 1);
      
      whereClause.date = {
        gte: targetDate,
        lt: nextDate,
      };
    }

    const attendances = await tenantPrisma.attendance.findMany({
      where: whereClause,
      include: {
        employee: {
          include: {
            user: { select: { name: true, email: true } },
            departmentLookup: { select: { name: true } }
          }
        }
      },
      orderBy: { date: "desc" },
    });

    await tenantPrisma.$disconnect();
    return Response.json({ attendances });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const context = await getOrgContext();
    if (!context) return Response.json({ error: "No context" }, { status: 400 });

    const { employeeId, date, checkIn, checkOut, notes } = await request.json();

    if (!employeeId || !date) {
      return Response.json({ error: "Employee and Date are required" }, { status: 400 });
    }

    const tenantPrisma = createTenantClient(context.org.dbUrl);
    
    // Normalize the date to midnight for the Prisma unique constraint logic
    const attendanceDate = new Date(date);
    attendanceDate.setUTCHours(0, 0, 0, 0);

    // Calculate hours worked safely
    let hoursWorked = null;
    if (checkIn && checkOut) {
      const inTime = new Date(checkIn).getTime();
      const outTime = new Date(checkOut).getTime();
      if (outTime > inTime) {
        hoursWorked = Number(((outTime - inTime) / (1000 * 60 * 60)).toFixed(2));
      }
    }

    // Using UPSERT: If they already checked in today, this updates their checkout time. 
    // If they haven't, it creates a new log.
    const attendance = await tenantPrisma.attendance.upsert({
      where: {
        organizationId_employeeId_date: {
          organizationId: context.orgId,
          employeeId: employeeId,
          date: attendanceDate,
        }
      },
      update: {
        checkIn: checkIn ? new Date(checkIn) : null,
        checkOut: checkOut ? new Date(checkOut) : null,
        hoursWorked,
        notes,
      },
      create: {
        organizationId: context.orgId,
        branchId: context.branchId || null,
        employeeId,
        date: attendanceDate,
        checkIn: checkIn ? new Date(checkIn) : null,
        checkOut: checkOut ? new Date(checkOut) : null,
        hoursWorked,
        notes,
        source: "MANUAL",
      }
    });

    await tenantPrisma.$disconnect();
    return Response.json({ attendance }, { status: 201 });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}