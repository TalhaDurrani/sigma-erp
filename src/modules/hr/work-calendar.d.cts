export type WorkSchedule = { effectiveFrom: Date; weekdays: number[] };
export type Holiday = { date: Date; name: string; isRecurring: boolean };
export function calendarDayInfo(date: Date, schedules: WorkSchedule[], holidays: Holiday[]): { scheduled: boolean; working: boolean; holidays: string[] };
export function workdayDates(start: Date, end: Date, schedules: WorkSchedule[], holidays: Holiday[]): string[];
export function chargeByYear(request: { startDate: Date; endDate: Date; isHalfDay: boolean; workDates?: unknown }): [year: number, days: number][];
