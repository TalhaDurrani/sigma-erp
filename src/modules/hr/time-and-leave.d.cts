export function parseDate(value: unknown): Date | null;
export function localTime(day: string, time: unknown, timeZone: string): Date | null;
export function leaveDaysByYear(start: Date, end: Date, halfDay: boolean): [year: number, days: number][];
export function overlaps(isHalfDay: boolean, period: string | null, existing: { isHalfDay: boolean; halfDayPeriod: string | null }): boolean;
export function canDecideLeave(input: { ownerId: string; approverId: string | null; actorId: string; canManage: boolean; isAdmin?: boolean }): boolean;
