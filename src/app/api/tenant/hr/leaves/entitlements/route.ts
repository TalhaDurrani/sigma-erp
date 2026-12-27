import type { LeaveType } from "../../../../../../../prisma/generated/tenant";
import { PERMISSIONS } from "@/lib/permissions";
import { leaveTypes, untrackedLeave } from "@/modules/hr/leave";
import { activeEmployees, auditTime, employeeSummary, lockLeave, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";

export async function GET(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope } = context;
    const query = new URL(request.url).searchParams;
    const employeeId = query.get("employeeId");
    const year = validYear(Number(query.get("year") ?? new Intl.DateTimeFormat("en", { year: "numeric", timeZone: context.timezone }).format(new Date())));
    if (employeeId && !await tenantPrisma.employeeProfile.findFirst({ where: { ...activeEmployees(context), id: employeeId }, select: { id: true } })) {
      throw new TimeError("Employee not found in this branch", 404);
    }
    const [employees, balances] = await Promise.all([
      tenantPrisma.employeeProfile.findMany({ where: activeEmployees(context), select: employeeSummary, orderBy: { user: { name: "asc" } } }),
      employeeId ? tenantPrisma.leaveBalance.findMany({
        where: { ...scope, employeeId, year, policy: { organizationId: scope.organizationId,
          OR: [{ branchId: scope.branchId }, ...(context.isDefaultCompany ? [{ branchId: null }] : [])] } },
        select: { id: true, allocated: true, used: true, carryForward: true, policy: { select: { leaveType: true, branchId: true } } },
        orderBy: [{ policy: { branchId: { sort: "asc", nulls: "last" } } }, { createdAt: "asc" }, { id: "asc" }],
      }) : [],
    ]);
    const byType = new Map<string, { type: string; allocated: number; used: number; carryForward: number }>();
    for (const { policy, allocated, used, carryForward } of balances) {
      if (!byType.has(policy.leaveType)) byType.set(policy.leaveType, { type: policy.leaveType, allocated, used, carryForward });
    }
    return Response.json({ employees, balances: [...byType.values()], year });
  });
}

function validYear(year: unknown) {
  if (typeof year !== "number" || !Number.isInteger(year) || year < 1900 || year > 9998) throw new TimeError("Enter a valid year");
  return year;
}

function days(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 366 || !Number.isInteger(value * 2)) {
    throw new TimeError("Enter days from 0 to 366 in half-day increments");
  }
  return value;
}

export async function POST(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope } = context;
    const body = await readTimeBody(request);
    const year = validYear(body.year);
    const allocated = days(body.allocated);
    const carryForward = days(body.carryForward);
    const { employeeId, type } = body;
    if (typeof employeeId !== "string" || !employeeId || typeof type !== "string" || !leaveTypes.has(type) || untrackedLeave(type)) {
      throw new TimeError("Select an employee and a tracked leave type");
    }
    const balance = await tenantPrisma.$transaction(async tx => {
      await lockLeave(tx, scope.organizationId);
      if (!await tx.employeeProfile.findFirst({ where: { ...activeEmployees(context), id: employeeId }, select: { id: true } })) {
        throw new TimeError("Employee not found in this branch", 404);
      }
      const existing = await tx.leaveBalance.findFirst({ where: { ...scope, employeeId, year, policy: {
        organizationId: scope.organizationId, leaveType: type, OR: [{ branchId: scope.branchId }, ...(context.isDefaultCompany ? [{ branchId: null }] : [])],
      } }, orderBy: [{ policy: { branchId: { sort: "asc", nulls: "last" } } }, { createdAt: "asc" }, { id: "asc" }] });
      if (existing && allocated + carryForward < existing.used) throw new TimeError("Entitlement cannot be below the number of days already approved", 409);
      if (existing) {
        const grants = await tx.hrLeaveAccrualGrant.aggregate({ where: { ...scope, balanceId: existing.id }, _sum: { days: true } });
        if (allocated < Number(grants._sum.days ?? 0)) throw new TimeError("Allocation cannot be below the days already granted by accrual", 409);
      }
      if (existing && allocated + carryForward < existing.allocated + existing.carryForward) {
        const start = new Date(Date.UTC(year, 0, 1)), end = new Date(Date.UTC(year + 1, 0, 1));
        const reserved = await tx.leaveRequest.count({ where: { ...scope, employeeId, type: type as LeaveType,
          status: "PENDING", startDate: { lt: end }, endDate: { gte: start } } });
        if (reserved) throw new TimeError("Resolve pending requests before reducing this entitlement", 409);
      }
      let saved;
      if (existing) {
        saved = await tx.leaveBalance.update({ where: { id: existing.id }, data: { allocated, carryForward } });
      } else {
        const policy = await tx.leavePolicy.findFirst({ where: { ...scope, leaveType: type, applicableTo: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })
          ?? await tx.leavePolicy.create({ data: { ...scope, leaveType: type, daysPerYear: 0 } });
        saved = await tx.leaveBalance.create({ data: { ...scope, employeeId, policyId: policy.id, year, allocated, carryForward } });
      }
      await auditTime(tx, context, "SET_ENTITLEMENT", "LeaveBalance", saved.id, { year, type, allocated, carryForward, previousAllocated: existing?.allocated ?? null, previousCarryForward: existing?.carryForward ?? null });
      return { id: saved.id, year, type, allocated, carryForward, used: saved.used };
    });
    return Response.json({ balance });
  });
}
