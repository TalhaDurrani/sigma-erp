"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import Link from "next/link";

type Employee = { id: string; user: { name: string }; departmentLookup: { name: string } | null };
type Leave = {
  id: string; type: string; startDate: string; endDate: string; totalDays: number | null; status: string;
  canAct: boolean; canCancel: boolean; employee: Employee; currentStep: number; totalSteps: number;
  reason: string | null; rejectionNote: string | null; isHalfDay: boolean; halfDayPeriod: string | null;
};
type Balance = { id: string; type: string; available: number; used: number; reserved: number };
type LeaveData = { leaves: Leave[]; employees: Employee[]; balances: Balance[]; year: number; canManage: boolean; ownEmployeeId: string | null };
const types: Record<string, string> = {
  ANNUAL: "Annual", SICK: "Sick", CASUAL: "Casual", COMPENSATORY: "Compensatory",
  MATERNITY: "Maternity", PATERNITY: "Paternity", WFH: "Work from home", UNPAID: "Unpaid",
};
const emptyForm = { employeeId: "", type: "ANNUAL", startDate: "", endDate: "", reason: "", isHalfDay: false, halfDayPeriod: "MORNING" };
const api = "/api/tenant/hr/leaves";
const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });

export default function LeavesPage() {
  const [data, setData] = useState<LeaveData | null>(null);
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ leave: Leave; action: "REJECT" | "CANCEL" } | null>(null);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(api, { signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Unable to load leave requests");
    setData(result);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void load(controller.signal).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load]);

  async function save(path: string, method: string, payload: unknown, onResult: (data: { status: string }) => string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to update leave");
      setNotice(onResult(result));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update leave");
    } finally { setBusy(false); }
  }

  function decide(leave: Leave, action: "APPROVE" | "REJECT" | "CANCEL") {
    void save(api + "/" + leave.id, "PATCH", { action, expectedStep: leave.currentStep, rejectionNote: action === "REJECT" ? note : undefined }, result => {
      setReview(null);
      return result.status === "PENDING" ? "Approval recorded. The request moved to the next reviewer."
        : result.status === "APPROVED" ? "Leave approved." : result.status === "REJECTED" ? "Leave rejected." : "Leave request cancelled.";
    });
  }

  const visible = data?.leaves.filter(leave => filter === "MINE_TO_REVIEW" ? leave.canAct : !filter || leave.status === filter) ?? [];
  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="grid gap-1 text-sm font-medium">Requests
        <Select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All requests</option><option value="MINE_TO_REVIEW">Awaiting my review</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="CANCELLED">Cancelled</option></Select>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        {data?.canManage && <Link className="underline" href="/hr/settings">Leave settings</Link>}
        {data && (data.canManage ? data.employees.length > 0 : Boolean(data.ownEmployeeId)) && <Button disabled={busy} onClick={() => { setReview(null); setError(""); setNotice(""); setForm({ ...emptyForm, employeeId: data.ownEmployeeId ?? "" }); }}>Request leave</Button>}
      </div>
    </div>
    {error && <p className="erp-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {data?.ownEmployeeId && <div className="glass-card rounded-2xl border p-4">
      <h2 className="font-semibold">My leave balances · {data.year}</h2>
      {data.balances.length ? <ul className="mt-3 flex flex-wrap gap-3">{data.balances.map(balance => <li key={balance.id} className="rounded-lg border px-3 py-2 text-sm"><strong>{types[balance.type] ?? balance.type}</strong> · {balance.available} days available · {balance.reserved} pending · {balance.used} used</li>)}</ul>
        : <p className="mt-2 text-sm text-[var(--foreground-muted)]">No tracked leave entitlement is set for this year.</p>}
    </div>}
    {form && <form className="glass-card grid gap-4 rounded-2xl border p-5 sm:grid-cols-2" onSubmit={e => {
      e.preventDefault();
      void save(api, "POST", form, () => { setForm(null); setFilter(""); return "Leave request submitted."; });
    }}>
      <h2 className="sm:col-span-2 text-lg font-semibold">Request time off</h2>
      {data?.canManage && <label className="grid gap-1 text-sm">Employee<Select required value={form.employeeId} onChange={e => setForm({ ...form, employeeId: e.target.value })}>
        <option value="">Choose an employee</option>{data.employees.map(employee => <option key={employee.id} value={employee.id}>{employee.user.name}</option>)}
      </Select></label>}
      <label className="grid gap-1 text-sm">Leave type<Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{Object.entries(types).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</Select></label>
      <label className="grid gap-1 text-sm">Start date<Input required type="date" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value, endDate: !form.endDate || form.endDate < e.target.value ? e.target.value : form.endDate })} /></label>
      {!form.isHalfDay && <label className="grid gap-1 text-sm">End date<Input required type="date" min={form.startDate || undefined} value={form.endDate} onChange={e => setForm({ ...form, endDate: e.target.value })} /></label>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isHalfDay} onChange={e => setForm({ ...form, isHalfDay: e.target.checked })} />Half day</label>
      {form.isHalfDay && <label className="grid gap-1 text-sm">Half-day period<Select value={form.halfDayPeriod} onChange={e => setForm({ ...form, halfDayPeriod: e.target.value })}><option value="MORNING">Morning</option><option value="AFTERNOON">Afternoon</option></Select></label>}
      <label className="grid gap-1 text-sm sm:col-span-2">Reason<Input required maxLength={1000} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} /></label>
      <p className="text-sm text-[var(--foreground-muted)] sm:col-span-2">Leave uses your branch’s working days and excludes holidays.</p>
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" disabled={busy} onClick={() => setForm(null)}>Cancel</Button><Button disabled={busy}>Submit request</Button></div>
    </form>}
    {review && <form onSubmit={e => { e.preventDefault(); decide(review.leave, review.action); }} className="glass-card grid gap-3 rounded-2xl border p-5">
      <h2 className="font-semibold">{review.action === "REJECT" ? "Reject leave request" : "Cancel leave request"}</h2>
      <p>{review.leave.employee.user.name} · {dateLabel.format(new Date(review.leave.startDate))}</p>
      {review.action === "REJECT" && <label className="grid gap-1 text-sm">Rejection note<Input value={note} maxLength={1000} onChange={e => setNote(e.target.value)} /></label>}
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={busy} onClick={() => setReview(null)}>Back</Button><Button variant="destructive" disabled={busy}>{review.action === "REJECT" ? "Reject request" : "Cancel request"}</Button></div>
    </form>}
    <div className="glass-card overflow-x-auto rounded-2xl border">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-[var(--surface-muted)]"><tr>{["Employee", "Type and reason", "Dates", "Days", "Status", "Actions"].map(label => <th key={label} className="p-4" scope="col">{label}</th>)}</tr></thead>
        <tbody>{visible.length ? visible.map(leave => <tr key={leave.id} className="border-b last:border-0 align-top">
          <td className="p-4 font-medium">{leave.employee.user.name}<div className="text-xs text-[var(--foreground-muted)]">{leave.employee.departmentLookup?.name}</div></td>
          <td className="p-4">{types[leave.type] ?? leave.type}<div className="max-w-56 break-words text-xs text-[var(--foreground-muted)]">{leave.reason}</div></td>
          <td className="p-4">{dateLabel.format(new Date(leave.startDate))}{leave.startDate !== leave.endDate && " – " + dateLabel.format(new Date(leave.endDate))}{leave.isHalfDay && <div className="text-xs capitalize">{leave.halfDayPeriod?.toLowerCase()}</div>}</td>
          <td className="p-4">{leave.totalDays ?? "—"}</td>
          <td className="p-4"><span className="capitalize">{leave.status.toLowerCase()}</span>
            {leave.status === "PENDING" && leave.totalSteps > 1 && <div className="text-xs">Sequential review</div>}
            {leave.rejectionNote && <div className="max-w-56 break-words text-xs text-[var(--foreground-muted)]">{leave.rejectionNote}</div>}
          </td>
          <td className="p-4"><div className="flex flex-wrap gap-2">
            {leave.canAct && <><Button size="sm" disabled={busy} onClick={() => decide(leave, "APPROVE")}>Approve</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => { setForm(null); setNote(""); setReview({ leave, action: "REJECT" }); }}>Reject</Button></>}
            {leave.canCancel && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setForm(null); setReview({ leave, action: "CANCEL" }); }}>Cancel request</Button>}
          </div></td>
        </tr>) : <tr><td colSpan={6} className="p-6 text-center">{data ? "No matching leave requests." : error ? "Leave requests are unavailable." : "Loading leave requests…"}</td></tr>}</tbody>
      </table>
    </div>
  </section>;
}
