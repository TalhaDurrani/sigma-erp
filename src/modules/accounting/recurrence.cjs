function calendarDay(value) {
  const day = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) throw Error("Invalid accounting calendar day");
  return day;
}
function nextOccurrence(current, frequency, anchor) {
  const date = new Date(calendarDay(current)), original = new Date(calendarDay(anchor));
  if (frequency === "DAILY" || frequency === "WEEKLY") date.setUTCDate(date.getUTCDate() + (frequency === "DAILY" ? 1 : 7));
  else {
    const months = { MONTHLY: 1, QUARTERLY: 3, ANNUAL: 12 }[frequency]; if (!months) throw Error("Invalid recurrence frequency");
    const month = date.getUTCMonth() + months, year = date.getUTCFullYear();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    date.setUTCDate(1); date.setUTCMonth(month); date.setUTCDate(Math.min(original.getUTCDate(), lastDay));
  }
  return calendarDay(date);
}
function zonedStart(day, timezone) {
  day = calendarDay(day);
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const target = Date.parse(day + "T00:00:00Z"), candidates = [];
  let guess = target;
  for (let i = 0; i < 6; i++) {
    const p = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(x => [x.type, x.value]));
    const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    if (`${p.year}-${p.month}-${p.day}` === day) candidates.push(guess);
    if (local === target) return new Date(guess);
    guess += target - local;
  }
  if (candidates.length) return new Date(Math.min(...candidates));
  throw Error("The accounting calendar day does not exist in the company timezone");
}
module.exports = { calendarDay, nextOccurrence, zonedStart };
