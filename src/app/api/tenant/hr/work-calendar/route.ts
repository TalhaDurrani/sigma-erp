import { PERMISSIONS } from "@/lib/permissions";
import { loadCalendar } from "@/modules/hr/calendar";
import { calendarDayInfo } from "@/modules/hr/work-calendar.cjs";
import { parseDate } from "@/modules/hr/time-and-leave.cjs";
import { auditTime, lockLeave, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";

export async function GET(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope } = context;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: context.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const year = Number(new URL(request.url).searchParams.get("year") ?? today.slice(0, 4));
    if (!Number.isInteger(year) || year < 1900 || year > 9998) throw new TimeError("Enter a valid calendar year");
    const start = new Date(Date.UTC(year, 0, 1)), end = new Date(Date.UTC(year, 11, 31));
    const [calendar, schedules, holidays] = await Promise.all([
      loadCalendar(tenantPrisma, context, start, end),
      tenantPrisma.hrWorkSchedule.findMany({ where: scope, orderBy: { effectiveFrom: "desc" } }),
      tenantPrisma.holiday.findMany({ where: { organizationId: scope.organizationId, archivedAt: null,
        OR: [{ branchId: scope.branchId }, ...(context.isDefaultCompany ? [{ branchId: null }] : [])],
      }, select: { id: true, name: true, date: true, branchId: true, isRecurring: true }, orderBy: { date: "asc" } }),
    ]);
    const observed = [];
    for (let date = +start; date <= +end; date += 86_400_000) {
      const day = new Date(date);
      const info = calendarDayInfo(day, calendar.schedules, calendar.holidays);
      if (info.holidays.length) observed.push({ date: day.toISOString().slice(0, 10), names: info.holidays });
    }
    return Response.json({ today, year, schedules, holidays: holidays.map(item => ({ ...item, editable: item.branchId === scope.branchId })), observed });
  });
}

export async function POST(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope } = context;
    const body = await readTimeBody(request);
    return tenantPrisma.$transaction(async tx => {
      await lockLeave(tx, scope.organizationId);
      if (body.action === "schedule") {
        const effectiveFrom = parseDate(body.effectiveFrom);
        const weekdays: unknown[] = Array.isArray(body.weekdays) ? body.weekdays : [];
        if (!effectiveFrom || effectiveFrom.getUTCFullYear() < 1900 || effectiveFrom.getUTCFullYear() > 9998 ||
          !weekdays.length || weekdays.length > 7 || new Set(weekdays).size !== weekdays.length ||
          !weekdays.every((day): day is number => typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6)) {
          throw new TimeError("Enter an effective date and at least one working day");
        }
        const existing = await tx.hrWorkSchedule.findUnique({ where: { branchId_effectiveFrom: { branchId: scope.branchId, effectiveFrom } } });
        if (existing) {
          if (existing.weekdays.join() !== [...weekdays].sort().join()) throw new TimeError("A schedule already starts on this date. Choose a new effective date.", 409);
          return Response.json({ schedule: existing });
        }
        const schedule = await tx.hrWorkSchedule.create({ data: { ...scope, effectiveFrom, weekdays: [...weekdays].sort() } });
        await auditTime(tx, context, "CONFIGURE", "HrWorkSchedule", schedule.id, { effectiveFrom: body.effectiveFrom as string, weekdays });
        return Response.json({ schedule }, { status: 201 });
      }
      if (body.action === "archive-holiday") {
        const existing = typeof body.id === "string" && await tx.holiday.findFirst({ where: { ...scope, id: body.id } });
        if (!existing) throw new TimeError("Holiday not found in this branch", 404);
        if (!existing.archivedAt) {
          await tx.holiday.update({ where: { id: existing.id }, data: { archivedAt: new Date() } });
          await auditTime(tx, context, "ARCHIVE", "Holiday", existing.id);
        }
        return Response.json({ id: existing.id });
      }
      if (body.action !== "holiday") throw new TimeError("Choose a working schedule or holiday action");
      const date = parseDate(body.date);
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!date || date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 9998 || !name || name.length > 100) throw new TimeError("Enter a date and a holiday name of 1 to 100 characters");
      const duplicate = await tx.holiday.findFirst({ where: { ...scope, archivedAt: null, date, name: { equals: name, mode: "insensitive" } } });
      if (duplicate) throw new TimeError("This holiday already exists on that date", 409);
      const holiday = await tx.holiday.create({ data: { ...scope, name, date, isRecurring: body.isRecurring === true } });
      await auditTime(tx, context, "CREATE", "Holiday", holiday.id, { name, date: date.toISOString().slice(0, 10), isRecurring: holiday.isRecurring });
      return Response.json({ holiday }, { status: 201 });
    });
  });
}
