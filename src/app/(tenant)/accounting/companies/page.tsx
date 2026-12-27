"use client";
import { Select } from "@/components/ui/select";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Company = { id: string; name: string; code: string; status: string; countryCode: string | null; functionalCurrency: string; reportingCurrency: string; locale: string; timezone: string; primaryBasis: string; fiscalYearStartMonth: number; fiscalYearStartDay: number; books: { id: string; name: string; basis: string; isPrimary: boolean }[]; branches: { id: string; name: string }[] };
const initial = { code: "", name: "", countryCode: "", functionalCurrency: "", reportingCurrency: "", locale: "en", timezone: "UTC", primaryBasis: "IFRS", fiscalYearStartMonth: 1, fiscalYearStartDay: 1 };
async function api(url: string, body?: unknown, method = "POST") {
  const response = await fetch(url, body === undefined ? undefined : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const value = await response.json(); if (!response.ok) throw new Error(value.error ?? "Request failed"); return value;
}
export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [selected, setSelected] = useState("");
  const [bookId, setBook] = useState("");
  const [branchId, setBranch] = useState("");
  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [users, setUsers] = useState<{ id: string; name: string; email: string }[]>([]);
  const [membership, setMembership] = useState({ userId: "", isActive: true });
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    const data = await api("/api/tenant/accounting/companies"); setCompanies(data.companies); setCanManage(data.canManage);
    const company: Company | undefined = data.companies.find((c: Company) => c.id === data.selectedCompanyId) ?? data.companies[0];
    if (company) { setSelected(company.id); setBook(data.selectedBookId ?? company.books.find(b => b.isPrimary)?.id ?? ""); setBranch(company.branches[0]?.id ?? ""); }
    if (data.canManage) { const r = await fetch("/api/tenant/users"); if (r.ok) setUsers((await r.json()).users); }
  }, []);
  useEffect(() => { const timer = setTimeout(() => void load().catch(e => setError(e.message)), 0); return () => clearTimeout(timer); }, [load]);
  const company = companies.find(c => c.id === selected);
  const selectStyle = "h-11 w-full rounded-xl border bg-[var(--background)] px-3";
  async function run(work: () => Promise<void>) { if (busy) return; setBusy(true); setError(""); setNotice(""); try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed"); } finally { setBusy(false); } }
  return <main className="mx-auto max-w-6xl space-y-6 p-6"><Link href="/accounting" className="underline">Accounting & Finance</Link><h1 className="text-2xl font-bold">Companies & accounting books</h1>
    <p>Select the legal company, branch and accounting book before entering finance transactions. New companies remain draft until their accounting setup is completed.</p>
    {error && <p role="alert" className="rounded-xl border border-red-400 p-4 text-red-600">{error}</p>}{notice && <p role="status" className="rounded-xl border p-4">{notice}</p>}
    <form className="grid gap-4 rounded-xl border p-5 sm:grid-cols-4" onSubmit={e => { e.preventDefault(); void run(async () => { await api("/api/tenant/accounting/context", { companyId: selected, bookId, branchId }); window.location.assign("/accounting"); }); }}>
      <label>Company<Select required className={selectStyle} value={selected} onChange={e => { const c = companies.find(c => c.id === e.target.value); setSelected(e.target.value); setEditing(false); setForm(initial); setBook(c?.books.find(b => b.isPrimary)?.id ?? ""); setBranch(c?.branches[0]?.id ?? ""); }}>{companies.map(c => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}</Select></label>
      <label>Accounting book<Select required className={selectStyle} value={bookId} onChange={e => setBook(e.target.value)}>{company?.books.map(b => <option key={b.id} value={b.id}>{b.name}{b.isPrimary ? " (primary)" : ""}</option>)}</Select></label>
      <label>Branch<Select required className={selectStyle} value={branchId} onChange={e => setBranch(e.target.value)}><option value="">Select branch</option>{company?.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></label><Button disabled={busy || !branchId}>Use this company & book</Button>
    </form>
    {company && <p>{company.status} · {company.countryCode ?? "Country not configured"} · Functional {company.functionalCurrency} · Reporting {company.reportingCurrency} · {company.locale} · {company.timezone}</p>}
    {canManage && <><div className="flex gap-3"><Button variant="outline" disabled={busy || !company} onClick={() => { if (company) { setEditing(true); setForm({ code: company.code, name: company.name, countryCode: company.countryCode ?? "", functionalCurrency: company.functionalCurrency, reportingCurrency: company.reportingCurrency, locale: company.locale, timezone: company.timezone, primaryBasis: company.primaryBasis, fiscalYearStartMonth: company.fiscalYearStartMonth, fiscalYearStartDay: company.fiscalYearStartDay }); } }}>Edit selected company</Button><Button variant="outline" disabled={busy} onClick={() => { setEditing(false); setForm(initial); }}>New company</Button></div><form className="grid gap-4 rounded-xl border p-5 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); void run(async () => { await api("/api/tenant/accounting/companies", editing ? { ...form, companyId: selected } : form, editing ? "PUT" : "POST"); setEditing(false); setForm(initial); await load(); setNotice("Company saved. Select the company and book to configure or review its accounting."); }); }}>
      <h2 className="font-bold sm:col-span-3">{editing ? "Configure selected company" : "Create a legal company"}</h2>
      {([['code','Company code'],['name','Legal name'],['countryCode','Country code'],['functionalCurrency','Functional currency'],['reportingCurrency','Reporting currency'],['locale','Locale'],['timezone','Timezone']] as const).map(([key,label]) => <label key={key}>{label}<Input required value={form[key]} onChange={e => setForm({ ...form, [key]: ['code','countryCode','functionalCurrency','reportingCurrency'].includes(key) ? e.target.value.toUpperCase() : e.target.value })}/></label>)}
      <label>Primary accounting basis<Select className={selectStyle} value={form.primaryBasis} onChange={e => setForm({ ...form, primaryBasis: e.target.value })}><option value="IFRS">IFRS</option><option value="US_GAAP">US GAAP</option></Select></label>
      <label>Fiscal year start month<Input required type="number" min={1} max={12} value={form.fiscalYearStartMonth} onChange={e => setForm({ ...form, fiscalYearStartMonth: Number(e.target.value) })}/></label><label>Fiscal year start day<Input required type="number" min={1} max={28} value={form.fiscalYearStartDay} onChange={e => setForm({ ...form, fiscalYearStartDay: Number(e.target.value) })}/></label>
      <Button disabled={busy}>{editing ? "Save company" : "Create company"}</Button><p className="text-sm sm:col-span-3">Both books are created. Manual journals use the selected book. Integrated operational postings use all enabled books. Revenue recognition and lease policy modules are still under implementation.</p>
    </form>
    <form className="grid gap-4 rounded-xl border p-5 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); void run(async () => { await api("/api/tenant/accounting/companies", { companyId: selected, ...membership }, "PATCH"); setNotice("Company membership updated and audited"); }); }}><h2 className="font-bold sm:col-span-3">Company access: {company?.name}</h2><label>User<Select required className={selectStyle} value={membership.userId} onChange={e => setMembership({ ...membership, userId: e.target.value })}><option value="">Select user</option>{users.map(u => <option key={u.id} value={u.id}>{u.name} — {u.email}</option>)}</Select></label><label>Membership<Select className={selectStyle} value={String(membership.isActive)} onChange={e => setMembership({ ...membership, isActive: e.target.value === "true" })}><option value="true">Active</option><option value="false">Revoked</option></Select></label><Button disabled={busy || !selected}>Save membership</Button><p className="text-sm sm:col-span-3">Membership does not grant permissions beyond the user&apos;s role. Branch-restricted users can access their assigned branch only.</p></form></>}
  </main>;
}
