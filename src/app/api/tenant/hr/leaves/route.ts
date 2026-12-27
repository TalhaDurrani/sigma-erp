import { LeaveType } from "../../../../../../prisma/generated/tenant";
import { PERMISSIONS } from "@/lib/permissions";
import { configuredWorkflow, leaveAccess, leaveActions, leaveEntitlements, leaveTypes, untrackedLeave } from "@/modules/hr/leave";
import { overlaps, parseDate } from "@/modules/hr/time-and-leave.cjs";
import { chargeByYear, workdayDates } from "@/modules/hr/work-calendar.cjs";
import { loadCalendar } from "@/modules/hr/calendar";
import { activeEmployees, auditTime, employeeSummary, lockLeave, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";

export async function GET(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_VIEW, async context => {
    const { tenantPrisma, scope, currentUser } = context;
    const canManage = context.can(PERMISSIONS.HR_LEAVE_MANAGE);
    const ownEmployee = await tenantPrisma.employeeProfile.findFirst({ where: { ...activeEmployees(context), userId: currentUser.id }, select: { id: true } });
    const year = Number(new URL(request.url).searchParams.get("year") ?? new Intl.DateTimeFormat("en", { year: "numeric", timeZone: context.timezone }).format(new Date()));
    if (!Number.isInteger(year) || year < 1900 || year > 9998) throw new TimeError("Enter a valid entitlement year");
    const [leaves, employees, balances] = await Promise.all([
      tenantPrisma.leaveRequest.findMany({
        where: { ...scope, employee: { organizationId: scope.organizationId }, ...(!canManage ? { OR: [
          { employee: { userId: currentUser.id } },
          { status: "PENDING", workflow: { organizationId: scope.organizationId, approverIds: { has: currentUser.id } } },
        ] } : {}) },
        include: leaveAccess, orderBy: { createdAt: "desc" },
      }),
      canManage ? tenantPrisma.employeeProfile.findMany({ where: activeEmployees(context), select: employeeSummary, orderBy: { user: { name: "asc" } } }) : [],
      ownEmployee ? tenantPrisma.leaveBalance.findMany({
        where: { ...scope, employeeId: ownEmployee.id, year, policy: { organizationId: scope.organizationId,
          OR: [{ branchId: scope.branchId }, ...(context.isDefaultCompany ? [{ branchId: null }] : [])] } },
        select: { id: true, allocated: true, used: true, carryForward: true, policy: { select: { leaveType: true, branchId: true } } },
        orderBy: { createdAt: "asc" },
      }) : [],
    ]);
    const effectiveBalances = balances.filter((balance, index) => !balances.some((other, otherIndex) => other.policy.leaveType === balance.policy.leaveType
      && (other.policy.branchId && !balance.policy.branchId || other.policy.branchId === balance.policy.branchId && otherIndex < index)));
    const reserved = new Map<string, number>();
    for (const leave of leaves) {
      if (leave.employee.userId !== currentUser.id || leave.status !== "PENDING") continue;
      const days = chargeByYear(leave).find(([y]) => y === year)?.[1] ?? 0;
      reserved.set(leave.type, (reserved.get(leave.type) ?? 0) + days);
    }
    return Response.json({
      leaves: leaves.flatMap(leave => {
        const actions = leaveActions(context, leave);
        if (!actions.canRead) return [];
        const { employee, workflow, ...record } = leave;
        return [{ ...record, employee: { user: employee.user, departmentLookup: employee.departmentLookup },
          totalSteps: workflow?.approverIds.filter(id => id !== employee.userId).length ?? 0,
          canAct: actions.canAct, canCancel: actions.canCancel }];
      }),
      canManage, ownEmployeeId: ownEmployee?.id ?? null, employees, year,
      balances: effectiveBalances.map(({ id, allocated, used, carryForward, policy }) => ({
        id, type: policy.leaveType, allocated, used, carryForward, reserved: reserved.get(policy.leaveType) ?? 0,
        available: Number((allocated + carryForward - used - (reserved.get(policy.leaveType) ?? 0)).toFixed(8)),
      })),
    });
  });
}

export async function POST(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_VIEW, async context => {
    const { tenantPrisma, scope, currentUser } = context;
    const body = await readTimeBody(request);
    const type = typeof body.type === "string" ? body.type as LeaveType : "";
    const startDate = parseDate(body.startDate);
    const isHalfDay = body.isHalfDay === true;
    const endDate = isHalfDay ? startDate : parseDate(body.endDate);
    const halfDayPeriod = isHalfDay && (body.halfDayPeriod === "MORNING" || body.halfDayPeriod === "AFTERNOON") ? body.halfDayPeriod : null;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!leaveTypes.has(type) || !startDate || !endDate || endDate < startDate || (isHalfDay && !halfDayPeriod)) throw new TimeError("Enter a leave type, valid dates and a half-day period when applicable");
    if (startDate.getUTCFullYear() < 1900 || endDate.getUTCFullYear() > 9998 || +endDate - +startDate >= 366 * 86_400_000) throw new TimeError("A leave request can span at most 366 calendar days");
    if (!reason || reason.length > 1000) throw new TimeError("Enter a reason of 1 to 1,000 characters");
    const canManage = context.can(PERMISSIONS.HR_LEAVE_MANAGE);
    const employeeId = typeof body.employeeId === "string" ? body.employeeId : null;
    if (canManage && !employeeId) throw new TimeError("Select an employee");
    const leave = await tenantPrisma.$transaction(async tx => {
      await lockLeave(tx, scope.organizationId);
      const employee = await tx.employeeProfile.findFirst({ where: { ...activeEmployees(context),
        ...(canManage ? { id: employeeId! } : { userId: currentUser.id }),
      }, select: { id: true, departmentId: true, userId: true } });
      if (!employee) throw new TimeError("Employee not found in your branch", 404);
      if (!canManage && employeeId && employeeId !== employee.id) throw new TimeError("You can only request leave for yourself", 403);
      const calendar = await loadCalendar(tx, context, startDate, endDate);
      const workDates = workdayDates(startDate, endDate, calendar.schedules, calendar.holidays);
      if (!workDates.length) throw new TimeError("The requested dates contain no scheduled working days", 422);
      const existing = await tx.leaveRequest.findMany({
        where: { ...scope, employeeId: employee.id, status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: endDate }, endDate: { gte: startDate } },
        select: { startDate: true, endDate: true, isHalfDay: true, halfDayPeriod: true, workDates: true },
      });
      if (existing.some(item => overlaps(isHalfDay, halfDayPeriod, item) && workDates.some(day =>
        Array.isArray(item.workDates) ? item.workDates.includes(day) : day >= item.startDate.toISOString().slice(0, 10) && day <= item.endDate.toISOString().slice(0, 10)
      ))) throw new TimeError("An overlapping leave request already exists", 409);
      const input = { employeeId: employee.id, type: type as LeaveType, startDate, endDate, isHalfDay, workDates };
      if (!untrackedLeave(type)) await leaveEntitlements(tx, context, input);
      const workflow = await configuredWorkflow(tx, context, employee.departmentId, employee.userId);
      const totalDays = isHalfDay ? 0.5 : workDates.length;
      const saved = await tx.leaveRequest.create({ data: { ...scope, ...input, halfDayPeriod, totalDays, reason,
        workflowId: workflow?.id ?? null, currentStep: workflow?.step ?? 0,
      } });
      await auditTime(tx, context, "SUBMIT", "LeaveRequest", saved.id, { type, totalDays });
      return saved;
    });
    return Response.json({ leave, convertedToUnpaid: false }, { status: 201 });
  });
}
