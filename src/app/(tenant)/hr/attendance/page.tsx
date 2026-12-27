"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Employee = { id: string; user: { name: string }; departmentLookup: { name: string } | null };
type Attendance = {
  id: string; employeeId: string; employee: Employee; date: string; checkIn: string | null;
  checkOut: string | null; hoursWorked: number | null; notes: string | null; updatedAt: string;
};
type AttendanceData = { attendances: Attendance[]; employees: Employee[]; canManage: boolean; timezone: string; date: string; day: { working: boolean; holidays: string[] } };
const endpoint = "/api/tenant/hr/attendance";
const emptyForm = { employeeId: "", date: "", checkIn: "", checkOut: "", overnight: false, notes: "", expectedUpdatedAt: null as string | null };

export default function AttendancePage() {
  const [data, setData] = useState<AttendanceData | null>(null);
  const [date, setDate] = useState("");
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (day: string, signal?: AbortSignal) => {
    const response = await fetch(day ? endpoint + "?date=" + encodeURIComponent(day) : endpoint, { signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Unable to load attendance");
    setData(result);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      void load(date, controller.signal).catch(e => { if (!controller.signal.aborted) { setData(null); setError(e.message); } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [date, load]);

  const formatter = data ? new Intl.DateTimeFormat("en-GB", { timeZone: data.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : null;
  function edit(record: Attendance) {
    const checkoutDay = record.checkOut && data ? new Intl.DateTimeFormat("en-CA", { timeZone: data.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(record.checkOut)) : "";
    setError("");
    setNotice("");
    setForm({
      employeeId: record.employeeId, date: record.date.slice(0, 10),
      checkIn: record.checkIn && formatter ? formatter.format(new Date(record.checkIn)) : "",
      checkOut: record.checkOut && formatter ? formatter.format(new Date(record.checkOut)) : "",
      overnight: Boolean(checkoutDay && checkoutDay !== record.date.slice(0, 10)),
      notes: record.notes ?? "", expectedUpdatedAt: record.updatedAt,
    });
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to save attendance");
      setForm(null);
      setNotice("Attendance saved.");
      if (form.date !== (date || data?.date)) setDate(form.date);
      else await load(form.date);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save attendance");
    } finally { setSaving(false); }
  }

  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="grid gap-1 text-sm font-medium">Attendance date
        <Input type="date" value={date || data?.date || ""} onChange={e => { setForm(null); setNotice(""); setDate(e.target.value); }} disabled={saving} />
      </label>
      {data?.canManage && <Button disabled={loading || saving} onClick={() => { setError(""); setNotice(""); setForm({ ...emptyForm, date: data.date }); }}>Log attendance</Button>}
    </div>
    {data && <p className="text-sm text-[var(--foreground-muted)]">Times shown in {data.timezone}. {data.canManage ? "Selected branch attendance." : "Your attendance records."}</p>}
    {data && !data.day.working && <p role="status" className="rounded-lg border p-3 text-sm">Non-working day{data.day.holidays.length > 0 && " · " + data.day.holidays.join(", ")}. Actual attendance can still be recorded.</p>}
    {error && <p className="erp-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {form && <form onSubmit={save} className="glass-card grid gap-4 rounded-2xl border p-5 sm:grid-cols-2">
      <h2 className="text-lg font-semibold sm:col-span-2">{form.expectedUpdatedAt ? "Correct attendance" : "Log attendance"}</h2>
      <label className="grid gap-1 text-sm">Employee
        <Select required value={form.employeeId} disabled={!!form.expectedUpdatedAt || saving} onChange={e => setForm({ ...form, employeeId: e.target.value })}>
          <option value="">Choose an employee</option>
          {data?.employees.map(employee => <option key={employee.id} value={employee.id}>{employee.user.name}</option>)}
        </Select>
      </label>
      <label className="grid gap-1 text-sm">Work date<Input type="date" required value={form.date} disabled={!!form.expectedUpdatedAt || saving} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Check-in time<Input type="time" value={form.checkIn} onChange={e => setForm({ ...form, checkIn: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Check-out time<Input type="time" value={form.checkOut} onChange={e => setForm({ ...form, checkOut: e.target.value })} /></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.overnight} onChange={e => setForm({ ...form, overnight: e.target.checked })} />Check-out is the following day</label>
      <label className="grid gap-1 text-sm sm:col-span-2">Notes<Input maxLength={500} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" disabled={saving} onClick={() => setForm(null)}>Cancel</Button><Button disabled={saving}>{saving ? "Saving…" : "Save attendance"}</Button></div>
    </form>}
    <div className="glass-card overflow-x-auto rounded-2xl border">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-[var(--surface-muted)]"><tr>{["Employee", "Check-in", "Check-out", "Hours", "Notes", ...(data?.canManage ? ["Actions"] : [])].map(label => <th key={label} scope="col" className="p-4">{label}</th>)}</tr></thead>
        <tbody>{loading || !data?.attendances.length ? <tr><td className="p-6 text-center" colSpan={data?.canManage ? 6 : 5}>{loading ? "Loading attendance…" : error ? "Attendance is unavailable." : "No attendance records for this date."}</td></tr>
          : data.attendances.map(record => <tr key={record.id} className="border-b last:border-0">
            <td className="p-4 font-medium">{record.employee.user.name}<div className="text-xs text-[var(--foreground-muted)]">{record.employee.departmentLookup?.name}</div></td>
            <td className="p-4">{record.checkIn ? formatter?.format(new Date(record.checkIn)) : "—"}</td>
            <td className="p-4">{record.checkOut ? formatter?.format(new Date(record.checkOut)) : "—"}</td>
            <td className="p-4">{record.hoursWorked ?? "—"}</td>
            <td className="p-4">{record.notes || "—"}</td>
            {data.canManage && <td className="p-4"><Button variant="outline" size="sm" disabled={saving || !data.employees.some(employee => employee.id === record.employeeId)} onClick={() => edit(record)}>Correct</Button></td>}
          </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
