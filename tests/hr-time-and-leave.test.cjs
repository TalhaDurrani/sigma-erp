/* eslint-disable @typescript-eslint/no-require-imports -- Node's standalone test runner. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseDate, localTime, leaveDaysByYear, overlaps, canDecideLeave } = require("../src/modules/hr/time-and-leave.cjs");
const { workdayDates, chargeByYear, calendarDayInfo } = require("../src/modules/hr/work-calendar.cjs");
const { accrualPeriods } = require("../src/modules/hr/accrual.cjs");

test("calendar dates reject rollover", () => {
  assert.equal(parseDate("2026-02-29"), null);
  assert.equal(parseDate("2028-02-29").toISOString(), "2028-02-29T00:00:00.000Z");
});

test("attendance uses company wall time and rejects ambiguous or nonexistent times", () => {
  assert.equal(localTime("2026-12-10", "08:30", "Asia/Karachi").toISOString(), "2026-12-10T03:30:00.000Z");
  assert.equal(localTime("2026-03-08", "02:30", "America/New_York"), null);
  assert.equal(localTime("2026-11-01", "01:30", "America/New_York"), null);
  assert.equal(localTime("2026-12-11", "06:00", "Asia/Karachi").toISOString(), "2026-12-11T01:00:00.000Z");
});

test("leave days are allocated by year, including half-days", () => {
  assert.deepEqual(leaveDaysByYear(parseDate("2026-12-31"), parseDate("2027-01-02"), false), [[2026, 1], [2027, 2]]);
  assert.deepEqual(leaveDaysByYear(parseDate("2026-12-31"), parseDate("2026-12-31"), true), [[2026, 0.5]]);
});

test("only opposite half-days can coexist on the same date", () => {
  assert.equal(overlaps(true, "MORNING", { isHalfDay: true, halfDayPeriod: "AFTERNOON" }), false);
  assert.equal(overlaps(true, "MORNING", { isHalfDay: true, halfDayPeriod: "MORNING" }), true);
  assert.equal(overlaps(true, "MORNING", { isHalfDay: false }), true);
});

test("an assigned approver can act, and the employee cannot approve their own leave", () => {
  assert.equal(canDecideLeave({ ownerId: "employee", approverId: "reviewer", actorId: "reviewer", canManage: false }), true);
  assert.equal(canDecideLeave({ ownerId: "employee", approverId: "reviewer", actorId: "manager", canManage: true }), false);
  assert.equal(canDecideLeave({ ownerId: "employee", approverId: "employee", actorId: "employee", canManage: true }), false);
  assert.equal(canDecideLeave({ ownerId: "employee", approverId: null, actorId: "manager", canManage: true }), true);
});

test("workday calculation uses the effective schedule, recurring holidays and dates across years", () => {
  const schedules = [
    { effectiveFrom: new Date("2026-01-01"), weekdays: [1, 2, 3, 4, 5] },
    { effectiveFrom: new Date("2027-01-01"), weekdays: [0, 1, 2, 3, 4] },
  ];
  const holidays = [
    { name: "Recurring New Year", date: new Date("2026-01-01"), isRecurring: true },
    { name: "Year-end closure", date: new Date("2026-12-31"), isRecurring: false },
  ];
  assert.equal(calendarDayInfo(new Date("2026-12-26"), schedules, holidays).working, false);
  assert.deepEqual(workdayDates(new Date("2026-12-30"), new Date("2027-01-04"), schedules, holidays), ["2026-12-30", "2027-01-03", "2027-01-04"]);
  assert.deepEqual(chargeByYear({ startDate: new Date("2026-12-30"), endDate: new Date("2027-01-04"), isHalfDay: false, workDates: ["2026-12-30", "2027-01-03", "2027-01-04"] }), [[2026, 1], [2027, 2]]);
  assert.deepEqual(chargeByYear({ startDate: new Date("2026-12-26"), endDate: new Date("2026-12-26"), isHalfDay: true, workDates: null }), [[2026, 0.5]]);
});

test("accrual grants the expected eligible periods and distributes rounding across the year", () => {
  const periods = accrualPeriods(2026, "MONTHLY", 1000, "2026-12-10", "2026-01-01");
  assert.equal(periods.length, 12);
  assert.equal(periods.at(-1).target, 1000);
  assert.equal(periods[0].target, 83);
  assert.deepEqual(accrualPeriods(2026, "BIANNUAL", 1000, "2026-07-10", "2026-07-04"), [{ date: "2026-07-01", target: 500 }]);
  assert.deepEqual(accrualPeriods(2026, "ANNUAL", 1000, "2026-03-10", "2026-03-11"), []);
});
