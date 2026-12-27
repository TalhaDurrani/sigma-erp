"use client";
import { Select } from "@/components/ui/select";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Plus, Receipt, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/theme-toggle";

type Account = { id: string; code: string; name: string; type: string };
type Category = { id: string; name: string; debitAccount: { code: string; name: string } | null };
type Journal = { id: string; code: string; name: string };
type Report = { id: string; title: string; totalAmount: string; currency: string; status: string; rejectionNote: string | null; expenses: Array<{ id: string; title: string; amount: string; expenseCategory: { name: string } | null }> };

export default function ExpensesPage() {
  const router = useRouter();
  const [view, setView] = useState<"mine" | "approve" | "all">("mine");
  const [reports, setReports] = useState<Report[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [journals, setJournals] = useState<Journal[]>([]);
  const [capabilities, setCapabilities] = useState<Record<string, boolean>>({});
  const [approvers, setApprovers] = useState<{ id: string; name: string }[]>([]);
  const [responsibleId, setResponsible] = useState("");
  const [postingJournal, setPostingJournal] = useState("");
  const [paymentJournal, setPaymentJournal] = useState("");
  const [paymentAccount, setPaymentAccount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", expenseDate: new Date().toISOString().slice(0,10), merchant: "", categoryId: "", amount: "", currency: "USD", expenseType: "REIMBURSEMENT", creditAccountId: "" });
  const [categoryForm, setCategoryForm] = useState({ name: "", code: "", debitAccountId: "" });

  const load = useCallback(async () => {
    const [reportsResponse, categoriesResponse, workspaceResponse] = await Promise.all([
      fetch(`/api/tenant/expenses/reports?view=${view}&limit=100`), fetch("/api/tenant/expenses/categories"),
      fetch("/api/tenant/expenses/workspace"),
    ]);
    if ([reportsResponse,categoriesResponse,workspaceResponse].some((r) => !r.ok)) throw new Error("Unable to load the expense workspace. Configure Accounting first.");
    const [reportData, categoryData, workspace] = await Promise.all([reportsResponse.json(),categoriesResponse.json(),workspaceResponse.json()]);
    setReports(reportData.data); setCategories(categoryData); setAccounts(workspace.accounts); setJournals(workspace.journals); setCapabilities(workspace.capabilities); setApprovers(workspace.approvers); setForm(old => old.title ? old : { ...old, currency: workspace.company.functionalCurrency });
  }, [view]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load().catch((reason) => setError(reason.message)), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function createReport(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const response = await fetch("/api/tenant/expenses/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      title: form.title, responsibleId: responsibleId || undefined, currency: form.currency, lines: [{ ...form, creditAccountId: form.creditAccountId || null }],
    }) });
    const body = await response.json();
    if (!response.ok) setError(body.error ?? "Expense could not be created"); else { setForm({ ...form, title: "", merchant: "", amount: "" }); await load(); }
    setBusy(false);
  }

  async function createCategory(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const response = await fetch("/api/tenant/expenses/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...categoryForm, isReimbursable: true }) });
    const body = await response.json();
    if (!response.ok) setError(body.error ?? "Category could not be created"); else { setCategoryForm({ name: "", code: "", debitAccountId: "" }); await load(); }
    setBusy(false);
  }

  async function action(report: Report, name: "submit" | "approve" | "refuse" | "post" | "pay") {
    const journalId = name === "pay" ? paymentJournal : postingJournal;
    const accountId = name === "pay" ? paymentAccount : undefined;
    if ((name === "post" || name === "pay") && !journalId) return setError("Configure the required accounting journal first");
    if (name === "pay" && !accountId) return setError("Configure a cash or bank account first");
    const reason = name === "refuse" ? window.prompt("Why is this report refused?") : undefined;
    if (name === "refuse" && !reason) return;
    setBusy(true); setError("");
    const response = await fetch(`/api/tenant/expenses/reports/${report.id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: name, reason, journalId, accountId, idempotencyKey: `${name}:${report.id}` }) });
    const body = await response.json();
    if (!response.ok) setError(body.error ?? "Action failed"); else await load();
    setBusy(false);
  }

  const expenseAccounts = accounts.filter((account) => account.type === "EXPENSE");
  const cashAccounts = accounts.filter((account) => account.type === "ASSET");

  return <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]"><header className="glass-card sticky top-0 z-10 border-b"><div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6"><div className="flex items-center gap-4"><Button variant="ghost" size="icon" onClick={() => router.push("/dashboard")}><ArrowLeft/></Button><div><h1 className="text-xl font-bold">Expenses</h1><p className="text-sm text-[var(--foreground-muted)]">Submit, approve, post, and reimburse</p></div></div><ThemeToggle/></div></header>
    <main className="mx-auto max-w-7xl space-y-6 p-6">{error && <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</div>}
      <div className="flex flex-wrap gap-2">{(["mine","approve","all"] as const).map((item) => <Button key={item} variant={view === item ? "default" : "outline"} onClick={() => setView(item)} className="capitalize">{item === "approve" ? "To approve" : item}</Button>)}</div>
      <div className="flex flex-wrap gap-4">{capabilities.post && <label>Posting journal<Select className="h-11 w-full rounded-xl border bg-transparent px-3" value={postingJournal} onChange={e => setPostingJournal(e.target.value)}><option value="">Select journal</option>{journals.map(j => <option key={j.id} value={j.id}>{j.code} — {j.name}</option>)}</Select></label>}{capabilities.pay && <><label>Payment journal<Select className="h-11 w-full rounded-xl border bg-transparent px-3" value={paymentJournal} onChange={e => setPaymentJournal(e.target.value)}><option value="">Select journal</option>{journals.map(j => <option key={j.id} value={j.id}>{j.code} — {j.name}</option>)}</Select></label><label>Payment account<Select className="h-11 w-full rounded-xl border bg-transparent px-3" value={paymentAccount} onChange={e => setPaymentAccount(e.target.value)}><option value="">Select account</option>{cashAccounts.map(a => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}</Select></label></>}</div><div className="grid gap-6 xl:grid-cols-[380px_1fr]"><div className="space-y-6">{capabilities.create && <form onSubmit={createReport} className="glass-card space-y-3 rounded-2xl p-5"><h2 className="flex items-center gap-2 font-bold"><Receipt className="h-5 w-5"/>New expense</h2><Input required placeholder="Report title" value={form.title} onChange={(e) => setForm({...form,title:e.target.value})}/><Input required type="date" value={form.expenseDate} onChange={(e) => setForm({...form,expenseDate:e.target.value})}/><Input placeholder="Merchant" value={form.merchant} onChange={(e) => setForm({...form,merchant:e.target.value})}/><Select required className="h-11 w-full rounded-xl border bg-transparent px-3" value={form.categoryId} onChange={(e) => setForm({...form,categoryId:e.target.value})}><option value="">Category</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</Select><div className="grid grid-cols-2 gap-2"><Input required type="number" min="0.0001" step="0.0001" placeholder="Amount" value={form.amount} onChange={(e) => setForm({...form,amount:e.target.value})}/><Input required maxLength={3} value={form.currency} onChange={(e) => setForm({...form,currency:e.target.value.toUpperCase()})}/></div><Select className="h-11 w-full rounded-xl border bg-transparent px-3" value={form.expenseType} onChange={(e) => setForm({...form,expenseType:e.target.value})}><option value="REIMBURSEMENT">Employee paid</option><option value="COMPANY_EXPENSE">Company paid</option></Select>{form.expenseType === "COMPANY_EXPENSE" && <Select required className="h-11 w-full rounded-xl border bg-transparent px-3" value={form.creditAccountId} onChange={(e) => setForm({...form,creditAccountId:e.target.value})}><option value="">Cash / bank account</option>{cashAccounts.map((a) => <option value={a.id} key={a.id}>{a.code} — {a.name}</option>)}</Select>}<label>Approver<Select className="h-11 w-full rounded-xl border bg-transparent px-3" value={responsibleId} onChange={e => setResponsible(e.target.value)}><option value="">Use assigned manager</option>{approvers.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></label><Button disabled={busy || !categories.length}><Plus className="mr-2 h-4 w-4"/>Save draft</Button></form>}
        {capabilities.configure && <form onSubmit={createCategory} className="glass-card space-y-3 rounded-2xl p-5"><h2 className="font-bold">New category</h2><Input required placeholder="Name" value={categoryForm.name} onChange={(e) => setCategoryForm({...categoryForm,name:e.target.value})}/><Input placeholder="Code" value={categoryForm.code} onChange={(e) => setCategoryForm({...categoryForm,code:e.target.value})}/><Select required className="h-11 w-full rounded-xl border bg-transparent px-3" value={categoryForm.debitAccountId} onChange={(e) => setCategoryForm({...categoryForm,debitAccountId:e.target.value})}><option value="">Expense account</option>{expenseAccounts.map((a) => <option value={a.id} key={a.id}>{a.code} — {a.name}</option>)}</Select><Button disabled={busy} variant="outline">Create category</Button></form>}</div>
        <section className="space-y-4">{reports.length ? reports.map((report) => <article key={report.id} className="glass-card rounded-2xl p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-black uppercase tracking-wider text-amber-600">{report.status}</p><h2 className="text-lg font-bold">{report.title}</h2><p className="text-sm text-[var(--foreground-muted)]">{report.expenses.map((line) => line.expenseCategory?.name).filter(Boolean).join(", ")}</p>{report.rejectionNote && <p className="mt-2 text-sm text-red-600">{report.rejectionNote}</p>}</div><p className="text-xl font-black tabular-nums">{report.currency} {report.totalAmount}</p></div><div className="mt-4 flex flex-wrap gap-2">{capabilities.create && report.status === "DRAFT" && <Button disabled={busy} onClick={() => action(report,"submit")}><Send className="mr-2 h-4 w-4"/>Submit</Button>}{capabilities.approve && report.status === "SUBMITTED" && <><Button disabled={busy} onClick={() => action(report,"approve")}><Check className="mr-2 h-4 w-4"/>Approve</Button><Button disabled={busy} variant="outline" onClick={() => action(report,"refuse")}><X className="mr-2 h-4 w-4"/>Refuse</Button></>}{capabilities.post && report.status === "APPROVED" && <Button disabled={busy} onClick={() => action(report,"post")}>Post to accounting</Button>}{capabilities.pay && report.status === "POSTED" && <Button disabled={busy} onClick={() => action(report,"pay")}>Reimburse</Button>}</div></article>) : <div className="glass-card rounded-2xl p-12 text-center text-[var(--foreground-muted)]">No expense reports in this view</div>}</section></div>
    </main></div>;
}
