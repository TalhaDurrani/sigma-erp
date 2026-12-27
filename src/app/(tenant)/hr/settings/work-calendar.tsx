"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const endpoint = "/api/tenant/hr/work-calendar";
const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type Calendar = {
  today: string; year: number;
  schedules: { id: string; effectiveFrom: string; weekdays: number[] }[];
  holidays: { id: string; name: string; date: string; isRecurring: boolean; editable: boolean }[];
  observed: { date: string; names: string[] }[];
};

async function readCalendar(year: string, signal?: AbortSignal): Promise<Calendar> {
  const response = await fetch(endpoint + (year ? "?year=" + encodeURIComponent(year) : ""), { signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Unable to load the branch calendar");
  return result;
}

export function WorkCalendar() {
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [year, setYear] = useState("");
  const [scheduleDate, setScheduleDate] = useState("");
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]);
  const [holiday, setHoliday] = useState({ name: "", date: "", isRecurring: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void readCalendar("", controller.signal).then(data => {
      setCalendar(data);
      setYear(String(data.year));
      setScheduleDate(data.today);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);

  async function submit(payload?: unknown, success?: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (payload) {
        const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (!response.ok) throw new Error((await response.json()).error ?? "Unable to save");
        setNotice(success ?? "Calendar saved.");
      }
      setCalendar(await readCalendar(year));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Calendar request failed");
    } finally { setBusy(false); }
  }

  return <section aria-labelledby="hr-calendar-title" className="glass-card mt-6 space-y-6 rounded-2xl border p-6">
    <h2 id="hr-calendar-title" className="text-lg font-bold">Working days and holidays</h2>
    {error && <p role="alert" className="erp-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <form onSubmit={e => { e.preventDefault(); void submit({ action: "schedule", effectiveFrom: scheduleDate, weekdays }, "Working schedule saved."); }} className="space-y-3">
      <h3 className="font-semibold">Branch working schedule</h3>
      <label className="grid max-w-xs gap-1 text-sm">Schedule effective from<Input type="date" required value={scheduleDate} onChange={e => setScheduleDate(e.target.value)} /></label>
      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-2 text-sm">Working days</legend>
        {names.map((name, index) => <label key={name} className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={weekdays.includes(index)} onChange={e => setWeekdays(current => e.target.checked ? [...current, index] : current.filter(day => day !== index))} />{name}</label>)}
      </fieldset>
      <Button disabled={!calendar || !weekdays.length || busy}>Save working schedule</Button>
      {calendar && (calendar.schedules.length ? <ul className="space-y-1 text-sm">{calendar.schedules.map(item => <li key={item.id}>{item.effectiveFrom.slice(0, 10)} · {item.weekdays.map(day => names[day]).join(", ")}</li>)}</ul>
        : <p className="text-sm">All days count until the first working schedule takes effect.</p>)}
    </form>
    <form onSubmit={e => { e.preventDefault(); void submit({ action: "holiday", ...holiday }, "Holiday added."); }} className="grid gap-3 border-t pt-5 sm:grid-cols-2">
      <h3 className="font-semibold sm:col-span-2">Add a holiday</h3>
      <label className="grid gap-1 text-sm">Holiday name<Input required maxLength={100} value={holiday.name} onChange={e => setHoliday({ ...holiday, name: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Holiday date<Input type="date" required value={holiday.date} onChange={e => setHoliday({ ...holiday, date: e.target.value })} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={holiday.isRecurring} onChange={e => setHoliday({ ...holiday, isRecurring: e.target.checked })} />Repeat every year on this date</label>
      <div><Button disabled={!calendar || busy}>Add holiday</Button></div>
    </form>
    {calendar && <div className="space-y-3 border-t pt-5">
      <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <label className="grid gap-1 text-sm">Calendar year<Input type="number" min={1900} max={9998} required value={year} onChange={e => setYear(e.target.value)} /></label>
        <Button variant="outline" disabled={busy}>View holidays</Button>
      </form>
      <h3 className="font-semibold">Holidays in {calendar.year}</h3>
      {calendar.observed.length ? <ul className="space-y-1 text-sm">{calendar.observed.map(item => <li key={item.date}>{item.date} · {item.names.join(", ")}</li>)}</ul> : <p className="text-sm">No holidays in this year.</p>}
      {calendar.holidays.length > 0 && <details><summary className="cursor-pointer text-sm font-medium">Holiday rules</summary><ul className="mt-2 space-y-2 text-sm">
        {calendar.holidays.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2"><span>{item.name} · {item.date.slice(0, 10)}{item.isRecurring ? " · repeats yearly" : ""}{!item.editable ? " · inherited" : ""}</span>
          {item.editable && <Button size="sm" variant="outline" disabled={busy} aria-label={"Archive " + item.name} onClick={() => void submit({ action: "archive-holiday", id: item.id }, "Holiday archived.")}>Archive</Button>}</li>)}
      </ul></details>}
    </div>}
  </section>;
}
