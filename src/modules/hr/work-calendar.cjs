/* eslint-disable @typescript-eslint/no-require-imports -- Shared with the Node accrual worker. */
const { leaveDaysByYear } = require("./time-and-leave.cjs");

function calendarDayInfo(date, schedules, holidays) {
  const day = date.toISOString().slice(0, 10);
  const schedule = schedules.filter(item => item.effectiveFrom <= date)
    .reduce((latest, item) => !latest || item.effectiveFrom > latest.effectiveFrom ? item : latest, null);
  const names = holidays.filter(holiday => {
    const holidayDay = holiday.date.toISOString().slice(0, 10);
    return day === holidayDay || (holiday.isRecurring && day >= holidayDay && day.slice(4) === holidayDay.slice(4));
  }).map(holiday => holiday.name);
  const scheduled = !schedule || schedule.weekdays.includes(date.getUTCDay());
  return { scheduled, working: scheduled && names.length === 0, holidays: [...new Set(names)] };
}

function workdayDates(start, end, schedules, holidays) {
  const result = [];
  for (let time = +start; time <= +end; time += 86_400_000) {
    const date = new Date(time);
    if (calendarDayInfo(date, schedules, holidays).working) result.push(date.toISOString().slice(0, 10));
  }
  return result;
}

function chargeByYear({ startDate, endDate, isHalfDay, workDates }) {
  if (!Array.isArray(workDates)) return leaveDaysByYear(startDate, endDate, isHalfDay);
  const counts = new Map();
  for (const day of workDates) {
    const year = Number(day.slice(0, 4));
    counts.set(year, (counts.get(year) ?? 0) + (isHalfDay ? 0.5 : 1));
  }
  return [...counts.entries()];
}

module.exports = { calendarDayInfo, workdayDates, chargeByYear };
