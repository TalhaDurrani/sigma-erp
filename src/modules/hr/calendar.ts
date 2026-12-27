import type { Prisma } from "../../../prisma/generated/tenant";
import type { TimeContext } from "./time-context";

export async function loadCalendar(db: Prisma.TransactionClient, context: TimeContext, start: Date, end: Date) {
  const { scope } = context;
  const [schedules, holidays] = await Promise.all([
    db.hrWorkSchedule.findMany({
      where: { ...scope, effectiveFrom: { lte: end } },
      select: { effectiveFrom: true, weekdays: true }, orderBy: { effectiveFrom: "asc" },
    }),
    db.holiday.findMany({
      where: { organizationId: scope.organizationId, archivedAt: null,
        AND: [
          { OR: [{ branchId: scope.branchId }, ...(context.isDefaultCompany ? [{ branchId: null }] : [])] },
          { OR: [{ date: { gte: start, lt: new Date(+end + 86_400_000) } }, { isRecurring: true, date: { lt: new Date(+end + 86_400_000) } }] },
        ],
      },
      select: { name: true, date: true, isRecurring: true }, orderBy: { date: "asc" },
    }),
  ]);
  return { schedules, holidays };
}
