"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Balance = { type: string; allocated: number; carryForward: number; used: number };
type Employee = { id: string; user: { name: string } };
const endpoint = "/api/tenant/hr/leaves/entitlements";
const types = ["ANNUAL", "SICK", "CASUAL", "COMPENSATORY", "MATERNITY", "PATERNITY"];

export function LeaveEntitlements() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [year, setYear] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState("ANNUAL");
  const [draftDays, setDraftDays] = useState<{ allocated: string; carryForward: string } | null>(null);
  const current = balances.find(item => item.type === type);
  const days = draftDays ?? { allocated: String(current?.allocated ?? 0), carryForward: String(current?.carryForward ?? 0) };
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (employeeId) query.set("employeeId", employeeId);
    if (/^\d{4}$/.test(year)) query.set("year", year);
    void fetch(endpoint + "?" + query, { signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to load leave entitlements");
      setEmployees(result.employees);
      setBalances(result.balances);
      if (!year) setYear(String(result.year));
      setLoaded(true);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [employeeId, year]);

  function selectBalance(balance: Balance) {
    setType(balance.type);
    setDraftDays(null);
    setError("");
    setNotice("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !loaded) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId, year: Number(year), type, allocated: Number(days.allocated), carryForward: Number(days.carryForward) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to save entitlement");
      setBalances(current => [...current.filter(item => item.type !== type), result.balance]);
      setNotice("Entitlement saved.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save entitlement");
    } finally { setSaving(false); }
  }

  return <section className="glass-card mt-6 space-y-5 rounded-2xl border p-6">
    <div><h2 className="text-lg font-bold">Leave entitlements</h2><p className="text-sm text-[var(--foreground-muted)]">Set a selected branch employee’s allocation and carry-forward days for a calendar year.</p></div>
    {error && <p className="erp-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Employee<Select required disabled={saving} value={employeeId} onChange={e => { setLoaded(false); setBalances([]); setError(""); setNotice(""); setEmployeeId(e.target.value); setDraftDays(null); }}>
        <option value="">Choose an employee</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.user.name}</option>)}
      </Select></label>
      <label className="grid gap-1 text-sm">Entitlement year<Input required type="number" min={1900} max={9998} disabled={saving} value={year} onChange={e => { setLoaded(false); setBalances([]); setError(""); setNotice(""); setYear(e.target.value); setDraftDays(null); }} /></label>
      <label className="grid gap-1 text-sm">Tracked leave type<Select value={type} disabled={saving} onChange={e => {
        const next = balances.find(item => item.type === e.target.value);
        selectBalance(next ?? { type: e.target.value, allocated: 0, carryForward: 0, used: 0 });
      }}>{types.map(type => <option key={type} value={type}>{type.toLowerCase()}</option>)}</Select></label>
      <span className="self-end text-sm">Approved days used · {balances.find(item => item.type === type)?.used ?? 0}</span>
      <label className="grid gap-1 text-sm">Allocated days<Input required type="number" min={0} max={366} step="0.5" value={days.allocated} disabled={saving || !loaded} onChange={e => setDraftDays({ ...days, allocated: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Carry-forward days<Input required type="number" min={0} max={366} step="0.5" value={days.carryForward} disabled={saving || !loaded} onChange={e => setDraftDays({ ...days, carryForward: e.target.value })} /></label>
      <div className="sm:col-span-2"><Button disabled={saving || !employeeId || !loaded}>Save entitlement</Button></div>
    </form>
    {balances.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Existing entitlements">{balances.map(balance => <Button key={balance.type} variant="outline" type="button" disabled={saving} onClick={() => selectBalance(balance)}>{balance.type.toLowerCase()} · {balance.allocated + balance.carryForward - balance.used} days before pending requests</Button>)}</div>}
  </section>;
}
