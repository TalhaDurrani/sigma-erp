"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
type Period = { id: string; name: string; startsAt: string; endsAt: string; status: string };
export default function PeriodsPage() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [canClose, setCanClose] = useState(false);
  const [form, setForm] = useState({ name: "", from: "", to: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const [response, overview] = await Promise.all([fetch("/api/tenant/accounting/periods"), fetch("/api/tenant/accounting/overview")]);
    if (!response.ok || !overview.ok) throw new Error("Unable to load periods");
    setPeriods(await response.json()); const capabilities = (await overview.json()).capabilities; setCanManage(capabilities.configure); setCanClose(capabilities.close);
  }
  useEffect(() => { const timer = setTimeout(() => void load().catch(e => setError(e.message)), 0); return () => clearTimeout(timer); }, []);
  async function command(body: unknown) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/tenant/accounting/periods", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Command failed");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Command failed"); } finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-5xl space-y-6 p-6"><Link href="/accounting" className="underline">Accounting & Finance</Link><h1 className="text-2xl font-bold">Fiscal periods</h1><p>Closed periods reject new postings and reversals dated within the period. Reopening is audited.</p>
    {error && <p role="alert" className="text-red-600">{error}</p>}
    {canManage && <form className="grid gap-4 rounded-xl border p-5 sm:grid-cols-4" onSubmit={e => { e.preventDefault(); void command({ action: "create", ...form }); }}><label>Name<Input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>From<Input required type="date" value={form.from} onChange={e => setForm({ ...form, from: e.target.value })}/></label><label>Through<Input required type="date" value={form.to} onChange={e => setForm({ ...form, to: e.target.value })}/></label><Button disabled={busy}>Create period</Button></form>}
    <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{["Period", "From", "Through", "Status", "Action"].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{periods.map(p => <tr key={p.id} className="border-t"><td className="p-3">{p.name}</td><td>{p.startsAt.slice(0, 10)}</td><td>{p.endsAt.slice(0, 10)}</td><td>{p.status}</td><td>{canClose && <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm(`${p.status === "OPEN" ? "Close" : "Reopen"} ${p.name}?`)) void command({ action: p.status === "OPEN" ? "close" : "reopen", id: p.id }); }}>{p.status === "OPEN" ? "Close" : "Reopen"}</Button>}</td></tr>)}</tbody></table>{!periods.length && <p className="p-5">No fiscal periods configured.</p>}</div>
  </main>;
}

