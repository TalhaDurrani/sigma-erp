"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const endpoint = "/api/tenant/hr/leave-accrual";
const types = ["ANNUAL", "SICK", "CASUAL", "COMPENSATORY", "MATERNITY", "PATERNITY"];
const frequencies: Record<string, string> = { ANNUAL: "Yearly", BIANNUAL: "Twice yearly", MONTHLY: "Monthly" };
type AccrualData = {
  year: number;
  policies: { id: string; leaveType: string; effectiveYear: number; frequency: string; annualDays: string; carryForwardMax: string; isActive: boolean }[];
  grants: { id: string; employee: string; leaveType: string; periodStart: string; days: string; carryForward: string }[];
};
const initial = { type: "ANNUAL", frequency: "MONTHLY", annualDays: "12", carryForwardMax: "0", effectiveYear: "", isActive: true };

async function readAccrual(signal?: AbortSignal): Promise<AccrualData> {
  const response = await fetch(endpoint, { signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Unable to load accrual policies");
  return result;
}

export function LeaveAccrual() {
  const [data, setData] = useState<AccrualData | null>(null);
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void readAccrual(controller.signal).then(result => {
      setData(result);
      setForm(current => ({ ...current, effectiveYear: String(result.year) }));
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);

  async function send(action: "policy" | "run") {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "run" ? { action } : { ...form, action, effectiveYear: Number(form.effectiveYear) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to process leave accrual");
      setNotice(action === "policy" ? "Accrual policy saved."
        : "Accrual finished. " + result.grants + " periods granted, " + result.reconciledGrants + " already covered by existing allocations, " + result.waitingForPriorYear + " waiting for prior-year requests.");
      setData(await readAccrual());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Accrual request failed");
    } finally { setBusy(false); }
  }

  return <section aria-labelledby="leave-accrual-title" className="glass-card mt-6 space-y-5 rounded-2xl border p-6">
    <div><h2 id="leave-accrual-title" className="text-lg font-bold">Automatic leave accrual</h2>
      <p className="text-sm text-[var(--foreground-muted)]">Policies apply to active employees in this branch. Grants start when an employee becomes eligible and existing allocations count toward the policy total.</p></div>
    {error && <p role="alert" className="erp-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void send("policy"); }}>
      <label className="grid gap-1 text-sm">Accrual leave type<Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{types.map(type => <option value={type} key={type}>{type.toLowerCase()}</option>)}</Select></label>
      <label className="grid gap-1 text-sm">Accrual frequency<Select value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })}>{Object.entries(frequencies).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</Select></label>
      <label className="grid gap-1 text-sm">Effective year<Input type="number" required min={data?.year ?? 1900} max={9998} value={form.effectiveYear} onChange={e => setForm({ ...form, effectiveYear: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Annual accrual days<Input type="number" required min={0.01} max={366} step="0.01" disabled={!form.isActive} value={form.annualDays} onChange={e => setForm({ ...form, annualDays: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Maximum carry-forward days<Input type="number" required min={0} max={366} step="0.01" disabled={!form.isActive} value={form.carryForwardMax} onChange={e => setForm({ ...form, carryForwardMax: e.target.value })} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} />Accrue this leave type from the effective year</label>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button disabled={!data || busy}>Save accrual policy</Button><Button variant="outline" type="button" disabled={busy || !data?.policies.length} onClick={() => void send("run")}>Run due accrual now</Button></div>
    </form>
    {!!data?.policies.length && <ul className="space-y-2 text-sm">{data.policies.map(policy => <li className="rounded-lg border px-3 py-2" key={policy.id}>
      {policy.effectiveYear} · {policy.leaveType.toLowerCase()} · {policy.isActive ? frequencies[policy.frequency] + ", " + policy.annualDays + " days a year, carry up to " + policy.carryForwardMax : "disabled"}
    </li>)}</ul>}
    <details open className="border-t pt-4">
      <summary className="cursor-pointer font-medium">Recent accrual grants</summary>
      {data?.grants.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{["Employee", "Period start", "Leave type", "Granted", "Carried forward"].map(title => <th scope="col" className="p-2" key={title}>{title}</th>)}</tr></thead>
        <tbody>{data.grants.map(grant => <tr className="border-t" key={grant.id}><td className="p-2">{grant.employee}</td><td className="p-2">{grant.periodStart.slice(0, 10)}</td><td className="p-2">{grant.leaveType.toLowerCase()}</td><td className="p-2">{grant.days}</td><td className="p-2">{grant.carryForward}</td></tr>)}</tbody>
      </table></div> : <p className="mt-2 text-sm">No accrual grants recorded yet.</p>}
    </details>
  </section>;
}
