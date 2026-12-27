import type { Prisma } from "../../../../../../prisma/generated/tenant";
import { PERMISSIONS } from "@/lib/permissions";
import { activeEmployees, auditTime, employeeSummary, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";
import { localTime, parseDate } from "@/modules/hr/time-and-leave.cjs";
import { calendarDayInfo } from "@/modules/hr/work-calendar.cjs";
import { loadCalendar } from "@/modules/hr/calendar";

const attendanceSelect = {
  id: true, employeeId: true, date: true, checkIn: true, checkOut: true, notes: true,
  hoursWorked: true, source: true, updatedAt: true, employee: { select: employeeSummary },
} satisfies Prisma.AttendanceSelect;

export async function GET(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_ATTENDANCE_VIEW, async context => {
    const { tenantPrisma, scope, timezone } = context;
    const canManage = context.can(PERMISSIONS.HR_ATTENDANCE_MANAGE);
    const rawDate = new URL(request.url).searchParams.get("date");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const date = parseDate(rawDate ?? today);
    if (!date) throw new TimeError("Enter a valid attendance date");
    const nextDay = new Date(+date + 86_400_000);
    const [attendances, employees, calendar] = await Promise.all([
      tenantPrisma.attendance.findMany({
        where: { ...scope, date: { gte: date, lt: nextDay }, employee: { organizationId: scope.organizationId, ...(!canManage ? { userId: context.currentUser.id } : {}) } },
        select: attendanceSelect, orderBy: [{ checkIn: "asc" }, { id: "asc" }],
      }),
      canManage ? tenantPrisma.employeeProfile.findMany({ where: activeEmployees(context), select: employeeSummary, orderBy: { user: { name: "asc" } } }) : [],
      loadCalendar(tenantPrisma, context, date, date),
    ]);
    return Response.json({ attendances, employees, canManage, timezone, date: date.toISOString().slice(0, 10),
      day: calendarDayInfo(date, calendar.schedules, calendar.holidays) });
  });
}

export async function POST(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_ATTENDANCE_MANAGE, async context => {
    const body = await readTimeBody(request);
    const { tenantPrisma, scope, timezone } = context;
    const employeeId = body.employeeId;
    const date = parseDate(body.date);
    if (typeof employeeId !== "string" || !employeeId || !date) throw new TimeError("Employee and a valid date are required");
    const day = date.toISOString().slice(0, 10);
    const nextDay = new Date(+date + 86_400_000).toISOString().slice(0, 10);
    const checkoutDay = body.overnight === true ? nextDay : day;
    const getTime = (value: unknown, dateOnly: string) => {
      if (value === undefined || value === null || value === "") return null;
      if (typeof value !== "string") return null;
      if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
        const instant = new Date(value);
        if (!Number.isFinite(+instant) || !parseDate(value.slice(0, 10))) return null;
        const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
        return localDate === dateOnly ? instant : null;
      }
      return localTime(dateOnly, value, timezone);
    };
    const checkIn = getTime(body.checkIn, day);
    const checkOut = getTime(body.checkOut, checkoutDay);
    const supplied = (value: unknown) => value !== undefined && value !== null && value !== "";
    if ((supplied(body.checkIn) && !checkIn) || (supplied(body.checkOut) && !checkOut)) throw new TimeError("Use a valid, unambiguous time on the selected date in " + timezone);
    if (checkOut && (!checkIn || checkOut <= checkIn)) throw new TimeError("Check-out must follow check-in");
    const duration = checkOut && checkIn ? +checkOut - +checkIn : null;
    if (duration !== null && duration > 86_400_000) throw new TimeError("An attendance entry cannot exceed 24 hours");
    const hoursWorked = duration === null ? null : Math.round(duration / 36_000) / 100;
    const notes = typeof body.notes === "string" ? body.notes.trim() || null : null;
    if (notes && notes.length > 500) throw new TimeError("Notes cannot exceed 500 characters");
    if (!checkIn && !notes) throw new TimeError("Enter a check-in time or a note explaining the missing times");

    const attendance = await tenantPrisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"hr:attendance:" + employeeId}, 0))::text`;
      const employee = await tx.employeeProfile.findFirst({ where: { id: employeeId, ...activeEmployees(context) }, select: { id: true } });
      if (!employee) throw new TimeError("Employee not found in this branch", 404);
      const where = { organizationId_employeeId_date: { organizationId: scope.organizationId, employeeId, date } };
      const existing = await tx.attendance.findUnique({ where, select: { id: true, branchId: true, updatedAt: true, checkIn: true, checkOut: true } });
      if (existing && existing.branchId !== scope.branchId) throw new TimeError("Attendance already exists for this employee and date in another branch", 409);
      if (body.expectedUpdatedAt === null && existing) throw new TimeError("Attendance already exists. Use Correct to edit it.", 409);
      if (typeof body.expectedUpdatedAt === "string" && existing?.updatedAt.toISOString() !== body.expectedUpdatedAt) throw new TimeError("Attendance changed. Refresh before correcting it.", 409);
      const data = { checkIn, checkOut, hoursWorked, notes };
      const saved = await tx.attendance.upsert({ where, update: data, create: { ...scope, employeeId, date, source: "MANUAL", ...data }, select: attendanceSelect });
      await auditTime(tx, context, existing ? "CORRECT" : "CREATE", "Attendance", saved.id, {
        previousCheckIn: existing?.checkIn?.toISOString() ?? null, previousCheckOut: existing?.checkOut?.toISOString() ?? null,
        checkIn: checkIn?.toISOString() ?? null, checkOut: checkOut?.toISOString() ?? null,
      });
      return saved;
    });
    return Response.json({ attendance }, { status: 201 });
  });
}
