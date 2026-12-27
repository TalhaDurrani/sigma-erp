function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(+date) && date.getUTCFullYear() >= 100 && date.toISOString().slice(0, 10) === value ? date : null;
}

function localTime(day, time, timeZone) {
  if (!parseDate(day) || typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const wall = Date.parse(`${day}T${time}:00Z`);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const localValue = instant => {
    const p = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  };
  const dayMs = 86_400_000;
  // Both sides of a civil day capture the offsets used during a daylight-saving transition.
  const offsets = new Set([wall - dayMs, wall, wall + dayMs].map(instant => localValue(instant) - instant));
  const matches = [...offsets].map(offset => wall - offset).filter(instant => localValue(instant) === wall);
  return matches.length === 1 ? new Date(matches[0]) : null;
}

function leaveDaysByYear(start, end, halfDay) {
  if (halfDay) return [[start.getUTCFullYear(), 0.5]];
  const days = [];
  let cursor = start;
  while (cursor <= end) {
    const year = cursor.getUTCFullYear();
    const nextYear = new Date(Date.UTC(year + 1, 0, 1));
    const segmentEnd = Math.min(+end, +nextYear - 86_400_000);
    days.push([year, (segmentEnd - +cursor) / 86_400_000 + 1]);
    cursor = nextYear;
  }
  return days;
}

function overlaps(isHalfDay, period, existing) {
  return !isHalfDay || !existing.isHalfDay || !existing.halfDayPeriod || period === existing.halfDayPeriod;
}

function canDecideLeave({ ownerId, approverId, actorId, canManage, isAdmin = false }) {
  return actorId !== ownerId && (isAdmin || (approverId ? actorId === approverId : canManage));
}

module.exports = { parseDate, localTime, leaveDaysByYear, overlaps, canDecideLeave };
