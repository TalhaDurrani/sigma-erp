"use client";
import { Select } from "@/components/ui/select";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Account = { id: string; code: string; name: string; type: string };
type Entry = { id: string; entryNumber: string | null; date: string; description: string; status: string; journalItems: { id: string; debit: string; credit: string; account: { code: string; name: string } }[] };
type Overview = { company: { name: string; functionalCurrency: string; countryCode: string | null; fiscalYearStartMonth: number; fiscalYearStartDay: number }; book: { name: string; basis: string }; settings: { baseCurrency: string; countryCode: string; requireJournalApproval: boolean } | null; journals: { id: string; code: string; name: string }[]; capabilities: Record<string, boolean>; metrics: Record<string, number> };
type Reports = { trialBalance: { id: string; code: string; name: string; openingBalance: string; debit: string; credit: string; movement: string; balance: string }[]; profitAndLoss: { netProfit: string }; balanceSheet: { assets: string; liabilities: string; equity: string; difference: string } };
type Line = { key: string; accountId: string; debit: string; credit: string; label: string };
const newLine = (): Line => ({ key: crypto.randomUUID(), accountId: "", debit: "", credit: "", label: "" });
async function api(url: string, body?: unknown) {
  const response = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed");
  return result;
}
export default function AccountingPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [reports, setReports] = useState<Reports | null>(null);
  const [tab, setTab] = useState("overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [setup, setSetup] = useState({ packId: "generic-v1", countryCode: "", currency: "", fiscalYearStartMonth: 1, fiscalYearStartDay: 1 });
  const [account, setAccount] = useState({ code: "", name: "", type: "EXPENSE" });
  const [entry, setEntry] = useState({ journalId: "", date: new Date().toISOString().slice(0, 10), description: "", reference: "" });
  const [lines, setLines] = useState<Line[]>([]);
  const retry = useRef<{ payload: string; key: string } | null>(null);
  const load = useCallback(async () => {
    const o: Overview = await api("/api/tenant/accounting/overview");
    setOverview(o);
    if (!o.settings && o.company) setSetup(old => old.currency ? old : { ...old, currency: o.company.functionalCurrency, countryCode: o.company.countryCode ?? "", fiscalYearStartMonth: o.company.fiscalYearStartMonth, fiscalYearStartDay: o.company.fiscalYearStartDay });
    const [a, e, r] = await Promise.all([
      api("/api/tenant/accounting/accounts?limit=100"),
      api("/api/tenant/accounting/entries?limit=25"),
      o.capabilities.reports ? api(`/api/tenant/accounting/reports?from=${from}&to=${to}`) : null,
    ]);
    setAccounts(a.data); setEntries(e.data); setReports(r); if (r) setFrom(old => old || r.from.slice(0, 10));
  }, [from, to]);
  useEffect(() => {
    const timer = setTimeout(() => { setLines(old => old.length ? old : [newLine(), newLine()]); void load().catch(e => setError(e.message)); }, 0);
    return () => clearTimeout(timer);
  }, [load]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await work(); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed"); } finally { setBusy(false); }
  }
  function updateLine(key: string, field: keyof Line, value: string) { setLines(old => old.map(l => l.key === key ? { ...l, [field]: value } : l)); }
  async function post() {
    const payload = { ...entry, lines: lines.map(({ accountId, debit, credit, label }) => ({ accountId, debit: debit || "0", credit: credit || "0", label })) };
    const fingerprint = JSON.stringify(payload);
    if (!retry.current || retry.current.payload !== fingerprint) retry.current = { payload: fingerprint, key: crypto.randomUUID() };
    const saved = await api("/api/tenant/accounting/entries", { ...payload, idempotencyKey: retry.current.key });
    retry.current = null;
    setLines([newLine(), newLine()]); setEntry(old => ({ ...old, description: "", reference: "" })); setNotice(`Posted ${saved.entryNumber}`);
  }
  async function reverse(item: Entry) {
    const reason = window.prompt(`Reason for reversing ${item.entryNumber}?`);
    if (!reason?.trim()) return;
    const date = window.prompt("Reversal accounting date (YYYY-MM-DD)", new Date().toISOString().slice(0, 10));
    if (!date) return;
    await run(async () => { await api(`/api/tenant/accounting/entries/${item.id}/reverse`, { reason, date }); setNotice("Reversal posted. Original accounting history is retained."); });
  }
  const capability = overview?.capabilities ?? {};
  const inputStyle = "h-11 w-full rounded-xl border bg-[var(--background)] px-3";
  return <div className="min-h-screen bg-[var(--background)] p-6 text-[var(--foreground)]">
    <main className="mx-auto max-w-7xl space-y-6">
      <nav className="flex flex-wrap gap-4"><Link href="/accounting/companies" className="underline">Companies & accounting books</Link><Link href="/accounting/journals" className="underline">Journal preparation & approvals</Link><Link href="/accounting/tools" className="underline">Opening, allocations & recurring</Link><Link href="/accounting/mappings" className="underline">Book account determination</Link><Link href="/accounting/jobs" className="underline">Jobs & integration events</Link></nav>
      <header className="flex flex-wrap items-center justify-between gap-4"><div><Link href="/dashboard" className="text-sm underline">ERP dashboard</Link><h1 className="text-2xl font-bold">Accounting & Finance</h1><p>{overview?.company?.name} · {overview?.book?.name}</p><p>{overview?.settings ? `${overview.settings.countryCode} · ${overview.settings.baseCurrency}` : "Configure your accounting before posting"}</p></div><div className="flex gap-3"><Link href="/expenses" className="underline">Expenses</Link><Link href="/accounting/periods" className="underline">Fiscal periods</Link><Button disabled={busy} onClick={() => run(async () => {})}>Refresh</Button></div></header>
      {error && <div role="alert" className="rounded-xl border border-red-400 p-4 text-red-600">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-500 p-4">{notice}</div>}
      {!overview?.settings && capability.configure && <form onSubmit={e => { e.preventDefault(); void run(async () => { await api("/api/tenant/accounting/setup", setup); setNotice("Accounting configured"); }); }} className="glass-card grid gap-4 rounded-2xl p-6 sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">Global accounting setup</h2>
        <label>Starting chart<Select className={inputStyle} value={setup.packId} onChange={e => setSetup({ ...setup, packId: e.target.value })}><option value="generic-v1">Generic chart (all countries)</option><option value="pk-v1">Pakistan chart additions</option></Select></label>
        <label>Country code<Input required minLength={2} maxLength={2} placeholder="GB, US, PK, AE..." value={setup.countryCode} onChange={e => setSetup({ ...setup, countryCode: e.target.value.toUpperCase() })}/></label>
        <label>Functional currency<Input required minLength={3} maxLength={3} placeholder="GBP, USD, PKR, AED..." value={setup.currency} onChange={e => setSetup({ ...setup, currency: e.target.value.toUpperCase() })}/></label>
        <label>Fiscal year start month<Input type="number" required min={1} max={12} value={setup.fiscalYearStartMonth} onChange={e => setSetup({ ...setup, fiscalYearStartMonth: Number(e.target.value) })}/></label>
        <label>Fiscal year start day<Input type="number" required min={1} max={28} value={setup.fiscalYearStartDay} onChange={e => setSetup({ ...setup, fiscalYearStartDay: Number(e.target.value) })}/></label>
        <p className="text-sm">Currency, country and calendar are protected after posting. A starting chart does not enable statutory filing.</p><Button disabled={busy}>Configure accounting</Button>
      </form>}
      {!overview?.settings && !capability.configure && overview && <p>Your finance administrator must configure accounting before posting.</p>}
      <nav className="flex flex-wrap gap-2">{["overview", "accounts", "entries", ...(capability.reports ? ["reports"] : [])].map(t => <Button key={t} variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)} className="capitalize">{t}</Button>)}</nav>
      {tab === "overview" && <div className="grid gap-4 sm:grid-cols-4">{Object.entries(overview?.metrics ?? {}).map(([label, value]) => <div key={label} className="glass-card rounded-2xl p-5"><p>{label.replace(/([A-Z])/g, " $1")}</p><strong className="text-3xl">{value}</strong></div>)}</div>}
      {tab === "overview" && <section className="space-y-4"><h2 className="text-lg font-bold">Finance areas</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[
        { name: "General Ledger", detail: "Journals, approvals, opening imports, account allocations and recurring drafts", href: "/accounting/journals" },
          { name: "Accounts Payable", detail: "Opening payables, terms and supplier settlements. Purchasing and bill matching are pending.", href: "/accounting/settlement", action: "Open supplier settlements" },
          { name: "Accounts Receivable", detail: "Opening receivables, terms and receipt allocations. Sales invoicing and collections are pending.", href: "/accounting/settlement", action: "Open customer settlements" },
        { name: "Payments & Banking", detail: "Payment runs, statements and reconciliation" },
          { name: "Taxes", detail: "Effective-dated tax rules, adjustments and posted tax detail", href: "/accounting/taxes", action: "Open tax workspace" },
          { name: "Foreign Exchange", detail: "Exchange rates, settlement gains and losses, and book revaluation", href: "/accounting/fx", action: "Open FX workspace" },
        { name: "Planning", detail: "Budgets, forecasts and dimensions" },
        { name: "Financial Reporting", detail: "Trial balance, balance sheet and P&L are available; report builder and cash flow remain pending", report: true },
        { name: "Period Close", detail: "Fiscal-period close/reopen is available; year-end workbench remains pending", href: "/accounting/periods" },
        { name: "Revenue Recognition", detail: "Obligations, deferrals and book-specific schedules" },
        { name: "Lease Accounting", detail: "IFRS/US GAAP lease books and remeasurement" },
        { name: "Consolidation", detail: "Intercompany, translation and eliminations" },
        ].map(area => <article key={area.name} className="glass-card space-y-3 rounded-xl border p-5"><h3 className="font-bold">{area.name}</h3><p className="text-sm">{area.detail}</p>{area.href ? <Link href={area.href} className="underline">{area.action ?? "Open workspace"}</Link> : area.report ? <Button variant="outline" disabled={!capability.reports} onClick={() => setTab("reports")}>View financial reports</Button> : <Button variant="outline" disabled>Unavailable</Button>}</article>)}</div></section>}
      {tab === "accounts" && <section className="space-y-4">{capability.accounts && <form className="flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); void run(async () => { await api("/api/tenant/accounting/accounts", account); setAccount({ code: "", name: "", type: "EXPENSE" }); }); }}><Input aria-label="Account code" required placeholder="Code" value={account.code} onChange={e => setAccount({ ...account, code: e.target.value })}/><Input aria-label="Account name" required placeholder="Name" value={account.name} onChange={e => setAccount({ ...account, name: e.target.value })}/><Select aria-label="Account type" className={inputStyle} value={account.type} onChange={e => setAccount({ ...account, type: e.target.value })}>{["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"].map(t => <option key={t}>{t}</option>)}</Select><Button disabled={busy}>Create account</Button></form>}<Table headers={["Code", "Account", "Type"]} rows={accounts.map(a => [a.code, a.name, a.type])}/></section>}
      {tab === "entries" && <section className="space-y-6">{capability.post && !overview?.settings?.requireJournalApproval && <form onSubmit={e => { e.preventDefault(); void run(post); }} className="glass-card space-y-4 rounded-2xl p-5">
        <h2 className="font-bold">Post a balanced journal</h2><div className="grid gap-3 sm:grid-cols-2"><label>Journal<Select required className={inputStyle} value={entry.journalId} onChange={e => setEntry({ ...entry, journalId: e.target.value })}><option value="">Select journal</option>{overview?.journals.map(j => <option key={j.id} value={j.id}>{j.code} — {j.name}</option>)}</Select></label><label>Date<Input required type="date" value={entry.date} onChange={e => setEntry({ ...entry, date: e.target.value })}/></label><label>Description<Input required minLength={2} value={entry.description} onChange={e => setEntry({ ...entry, description: e.target.value })}/></label><label>Reference<Input value={entry.reference} onChange={e => setEntry({ ...entry, reference: e.target.value })}/></label></div>
        {lines.map((line, index) => <div key={line.key} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-5"><label>Account {index + 1}<Select required className={inputStyle} value={line.accountId} onChange={e => updateLine(line.key, "accountId", e.target.value)}><option value="">Select account</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}</Select></label><label>Debit<Input type="number" min="0" step="0.000001" value={line.debit} onChange={e => updateLine(line.key, "debit", e.target.value)}/></label><label>Credit<Input type="number" min="0" step="0.0001" value={line.credit} onChange={e => updateLine(line.key, "credit", e.target.value)}/></label><label>Label<Input value={line.label} onChange={e => updateLine(line.key, "label", e.target.value)}/></label><Button type="button" variant="outline" disabled={lines.length <= 2} onClick={() => setLines(old => old.filter(l => l.key !== line.key))}>Remove</Button></div>)}
        <div className="flex gap-3"><Button type="button" variant="outline" disabled={lines.length >= 100} onClick={() => setLines(old => [...old, newLine()])}>Add line</Button><Button disabled={busy || !overview?.settings}>Post journal</Button></div><p className="text-sm">Every line must have one debit or credit. The server checks balancing and the fiscal period. Retrying an unchanged request uses the same posting key.</p>
      </form>}
      {entries.map(item => <details key={item.id} className="glass-card rounded-xl p-4"><summary>{item.entryNumber ?? "Draft"} · {item.date.slice(0, 10)} · {item.description} · {item.status}</summary><Table headers={["Code", "Account", "Debit", "Credit"]} rows={item.journalItems.map(l => [l.account.code, l.account.name, l.debit, l.credit])}/>{capability.post && item.status === "POSTED" && <Button disabled={busy} variant="outline" onClick={() => void reverse(item)}>Reverse entry</Button>}</details>)}{!entries.length && <p>No journal entries yet.</p>}</section>}
      {tab === "reports" && reports && <section className="space-y-4"><div className="flex flex-wrap gap-3"><label>From<Input type="date" value={from} onChange={e => setFrom(e.target.value)}/></label><label>Through<Input type="date" value={to} onChange={e => setTo(e.target.value)}/></label></div><p>P&L covers the selected period. Balance sheet includes all effective history through the end date.</p><div className="grid gap-3 sm:grid-cols-5">{[["Net profit", reports.profitAndLoss.netProfit], ["Assets", reports.balanceSheet.assets], ["Liabilities", reports.balanceSheet.liabilities], ["Equity", reports.balanceSheet.equity], ["Balance difference", reports.balanceSheet.difference]].map(([label, value]) => <div key={label} className="glass-card rounded-xl p-4"><p>{label}</p><strong>{value}</strong></div>)}</div><Table headers={["Code", "Account", "Opening", "Debit", "Credit", "Movement", "Closing"]} rows={reports.trialBalance.map(r => [r.code, r.name, r.openingBalance, r.debit, r.credit, r.movement, r.balance])}/></section>}
    </main>
  </div>;
}
function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{headers.map(h => <th key={h} className="border-b p-3 text-left">{h}</th>)}</tr></thead><tbody>{rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b p-3">{c}</td>)}</tr>) : <tr><td colSpan={headers.length} className="p-6">No records</td></tr>}</tbody></table></div>;
}
