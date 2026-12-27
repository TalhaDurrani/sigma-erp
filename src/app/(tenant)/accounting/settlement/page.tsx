"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDecimalString } from "@/lib/format-decimal";

type Side = "RECEIVABLE" | "PAYABLE";
type Kind = "OPENING" | "PAYMENT" | "REFUND" | "OFFSET";
type Item = { itemId: string; installmentId: string; number: number; reference: string; partyRef: string; partyName: string; side: Side; currency: string; isCredit: boolean; dueDate: string; agingStatus: string; amount: string; remaining: string; carrying: string | null };
type Operation = { id: string; date: string; reference: string; kind: Kind; side: Side; partyName: string; currency: string; amount: string; status: "DRAFT" | "SUBMITTED" | "APPROVED" | "POSTED" | "REVERSED" | "CANCELLED"; createdById: string; entries: { bookId: string; entryId: string; reversal: boolean }[]; result?: { rate: string; net: string; functionalCurrency: string } };
type Preview = { kind: Kind; amount: string; gross: string; net: string; excess: string; quote: { currency: string; functionalCurrency: string; rate: string; source: string }; books: { bookId: string; bookCode: string; lines: { accountId: string; accountCode: string; accountName: string; label: string; debit: string; credit: string }[]; installments: { number: number; dueDate: string; amount: string; carrying: string }[] }[] };
type Workspace = {
  company: { name: string; functionalCurrency: string; locale: string }; branchId: string | null; bookId: string; actorUserId: string; asOf: string;
  capabilities: { prepare: boolean; approve: boolean; post: boolean; pay: boolean; configure: boolean };
  terms: { id: string; code: string; name: string; schedule: { days: number; weight: number }[] }[];
  journals: { id: string; code: string; name: string; type: string }[];
  accounts: { id: string; code: string; name: string; type: string }[];
  operations: Operation[];
  openItems: Item[];
  counterparties: Pick<Item, "itemId" | "currency" | "side" | "partyName" | "partyRef">[];
  aging: { side: Side; currency: string; current: string; overdue: string; credits: string }[];
  reconciliation: { id: string; code: string; name: string; ledger: string; subledger: string; difference: string }[];
};
const endpoint = "/api/tenant/accounting/settlement";
const today = () => new Date().toISOString().slice(0, 10);
const kindName = { OPENING: "Opening item", PAYMENT: "Payment or receipt", REFUND: "Refund", OFFSET: "Apply credit" };
const sideName = { RECEIVABLE: "Receivable", PAYABLE: "Payable" };
const defaults = () => ({ kind: "OPENING" as Kind, side: "RECEIVABLE" as Side, currency: "", amount: "", date: today(), journalId: "", reference: "", partyRef: "", partyName: "", termId: "", dueDate: today(), equityAccountId: "", isCredit: false, counterpartyItemId: "", cashAccountId: "", withholdingCode: "" });

async function request(path: string, method = "GET", payload?: unknown) {
  const response = await fetch(path, { method, cache: "no-store", ...(payload === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }) });
  const body = await response.json();
  if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "Settlement request failed");
  return body;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm font-medium">{label}{children}</label>;
}

function LedgerPreview({ preview, currencyAmount }: { preview: Preview; currencyAmount: (value: string) => string }) {
  return <section className="space-y-3 rounded-xl border p-4" aria-label="Settlement preview">
    <h3 className="font-semibold">Posting preview</h3>
    <p>Gross {currencyAmount(preview.amount)} {preview.quote.currency} · Functional {currencyAmount(preview.gross)} {preview.quote.functionalCurrency}{preview.kind === "PAYMENT" || preview.kind === "REFUND" ? ` · Cash ${currencyAmount(preview.net)} ${preview.quote.currency}` : ""}</p>
    <p>Exchange rate {currencyAmount(preview.quote.rate)} · {preview.quote.source}{preview.excess !== "0" ? ` · Unapplied credit ${currencyAmount(preview.excess)} ${preview.quote.currency}` : ""}</p>
    {preview.books.map(book => <article key={book.bookId} className="space-y-2">
      <h4 className="font-medium">{book.bookCode}</h4>
      {book.lines.length > 0 ? <table className="w-full text-start text-sm"><thead><tr><th className="text-start">Posting</th><th className="text-start">Account</th><th className="text-end">Debit</th><th className="text-end">Credit</th></tr></thead>
        <tbody>{book.lines.map((line, index) => <tr key={index}><td>{line.label}</td><td>{line.accountCode} · {line.accountName}</td><td className="text-end">{currencyAmount(line.debit)}</td><td className="text-end">{currencyAmount(line.credit)}</td></tr>)}</tbody></table> : <p>No ledger movement in this book.</p>}
      {book.installments.map(row => <p key={row.number}>Due {row.dueDate} · {currencyAmount(row.amount)} {preview.quote.currency} · Carrying {currencyAmount(row.carrying)} {preview.quote.functionalCurrency}</p>)}
    </article>)}
  </section>;
}

export default function SettlementPage() {
  const [asOf, setAsOf] = useState(today);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [form, setForm] = useState(defaults);
  const [allocation, setAllocation] = useState<Record<string, string>>({});
  const [draftKey, setDraftKey] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [operationPreview, setOperationPreview] = useState<{ id: string; data: Preview } | null>(null);
  const [reversal, setReversal] = useState({ id: "", date: today(), reason: "" });
  const [term, setTerm] = useState({ code: "", name: "", schedule: [{ days: "0", weight: "100" }] });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const currencyAmount = (value: string) => formatDecimalString(value, workspace?.company.locale);

  const load = useCallback(async () => {
    const loaded: Workspace = await request(`${endpoint}?asOf=${encodeURIComponent(asOf)}`);
    setWorkspace(loaded);
    setForm(old => ({ ...old, currency: old.currency || loaded.company.functionalCurrency }));
  }, [asOf]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => void load().catch(err => { if (active) setError(err.message); }), 0);
    return () => { active = false; clearTimeout(timer); };
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(""); setMsg("");
    try { await action(); } catch (err) { setError(err instanceof Error ? err.message : "Request failed"); }
    finally { setBusy(false); }
  }
  function change<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm(old => ({ ...old, [key]: value })); setPreview(null); setDraftKey("");
  }

  const cashAction = form.kind === "PAYMENT" || form.kind === "REFUND";
  const availableParties = workspace?.counterparties.filter(item => item.side === form.side && item.currency === form.currency) ?? [];
  const selected = availableParties.find(item => item.itemId === form.counterpartyItemId);
  const candidates = workspace?.openItems.filter(item => selected && item.partyRef === selected.partyRef && item.side === form.side && item.currency === form.currency
    && (form.kind === "OFFSET" || item.isCredit === (form.kind === "REFUND"))) ?? [];

  function readForm() {
    const { kind, side, currency, amount, date, journalId, reference } = form;
    const base = { kind, side, currency, amount, date, journalId, reference };
    if (kind === "OPENING") return { ...base, partyRef: form.partyRef, partyName: form.partyName,
      ...(form.termId ? { termId: form.termId } : { dueDate: form.dueDate }), equityAccountId: form.equityAccountId, isCredit: form.isCredit };
    return { ...base, counterpartyItemId: form.counterpartyItemId, ...(cashAction ? { cashAccountId: form.cashAccountId } : {}),
      ...(kind === "PAYMENT" && form.withholdingCode ? { withholdingCode: form.withholdingCode } : {}),
      allocations: candidates.filter(item => allocation[item.installmentId]).map(item => ({ installmentId: item.installmentId, amount: allocation[item.installmentId] })) };
  }
  function saveDraft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    void run(async () => {
      if (submitter?.value === "preview") {
        setPreview(await request(endpoint, "POST", { ...readForm(), action: "preview" }));
        return;
      }
      const key = draftKey || crypto.randomUUID();
      setDraftKey(key);
      await request(endpoint, "POST", { ...readForm(), requestKey: key });
      setDraftKey(""); setPreview(null); setAllocation({}); setForm({ ...defaults(), currency: workspace?.company.functionalCurrency ?? "" });
      await load(); setMsg("Settlement draft saved.");
    });
  }

  async function doCommand(id: string, action: string, fields?: { date: string; reason: string }) {
    const result = await request(endpoint, "PATCH", { id, action, ...fields });
    if (action === "preview") { setOperationPreview({ id, data: result }); return; }
    setOperationPreview(null);
    setReversal({ id: "", date: today(), reason: "" });
    await load(); setMsg(`Settlement status ${result.status.toLowerCase()}.`);
  }

  return <div className="mx-auto max-w-7xl space-y-6 p-6">
    <Link href="/accounting" className="underline">Accounting & Finance</Link>
    <div><h2 className="text-2xl font-bold">Payment terms and settlement</h2><p>{workspace?.company.name}{workspace ? ` · ${workspace.company.functionalCurrency}` : ""}</p></div>
    {error && <p role="alert" className="rounded-lg border border-red-400 p-3 text-red-600">{error}</p>}
    {msg && <p role="status" className="rounded-lg border p-3">{msg}</p>}
    {!workspace ? <p>Loading settlement workspace…</p> : <>
      {!workspace.branchId && <p>Select a company branch before preparing or posting settlement.</p>}
      {workspace.capabilities.prepare && workspace.branchId && <form onSubmit={saveDraft} className="space-y-4 rounded-xl border p-5">
        <h2 className="text-lg font-semibold">Prepare settlement</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Transaction"><Select value={form.kind} onChange={e => { change("kind", e.target.value as Kind); change("journalId", ""); setAllocation({}); }}>{Object.entries(kindName).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
          <Field label="Control account side"><Select value={form.side} onChange={e => { change("side", e.target.value as Side); change("counterpartyItemId", ""); setAllocation({}); }}>{Object.entries(sideName).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
          <Field label="Accounting date"><Input required type="date" value={form.date} onChange={e => change("date", e.target.value)} /></Field>
          <Field label="Currency"><Input aria-label="Currency" required list="settlement-currencies" maxLength={3} value={form.currency} onChange={e => { change("currency", e.target.value.toUpperCase()); change("counterpartyItemId", ""); setAllocation({}); }} /></Field>
          <datalist id="settlement-currencies">{Intl.supportedValuesOf("currency").map(code => <option key={code} value={code} />)}</datalist>
          <Field label="Gross document amount"><Input required inputMode="decimal" value={form.amount} onChange={e => change("amount", e.target.value)} /></Field>
          <Field label="Reference"><Input required maxLength={150} value={form.reference} onChange={e => change("reference", e.target.value)} /></Field>
          <Field label="Journal"><Select required value={form.journalId} onChange={e => change("journalId", e.target.value)}><option value="">Choose journal</option>{workspace.journals.filter(journal => cashAction ? journal.type !== "MISCELLANEOUS" : journal.type === "MISCELLANEOUS").map(journal => <option key={journal.id} value={journal.id}>{journal.code} · {journal.name}</option>)}</Select></Field>
          {form.kind === "OPENING" ? <>
            <Field label="Legacy party code"><Input required value={form.partyRef} onChange={e => change("partyRef", e.target.value)} /></Field>
            <Field label="Legacy party name"><Input required value={form.partyName} onChange={e => change("partyName", e.target.value)} /></Field>
            <Field label="Migration clearing account"><Select required value={form.equityAccountId} onChange={e => change("equityAccountId", e.target.value)}><option value="">Choose equity account</option>{workspace.accounts.filter(account => account.type === "EQUITY").map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</Select></Field>
            <Field label="Payment term"><Select value={form.termId} onChange={e => change("termId", e.target.value)}><option value="">Enter a due date</option>{workspace.terms.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</Select></Field>
            {!form.termId && <Field label="Due date"><Input required type="date" value={form.dueDate} onChange={e => change("dueDate", e.target.value)} /></Field>}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isCredit} onChange={e => change("isCredit", e.target.checked)} /> Opening credit</label>
          </> : <>
            <Field label="Counterparty"><Select required value={form.counterpartyItemId} onChange={e => { change("counterpartyItemId", e.target.value); setAllocation({}); }}><option value="">Choose party</option>{availableParties.map(item => <option key={item.partyRef} value={item.itemId}>{item.partyRef} · {item.partyName}</option>)}</Select></Field>
            {cashAction && <Field label="Cash or bank account"><Select required value={form.cashAccountId} onChange={e => change("cashAccountId", e.target.value)}><option value="">Choose cash or bank ledger</option>{workspace.accounts.filter(account => account.type === "ASSET").map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</Select></Field>}
            {form.kind === "PAYMENT" && <Field label="Withholding rule code (optional)"><Input value={form.withholdingCode} onChange={e => change("withholdingCode", e.target.value.toUpperCase())} /></Field>}
          </>}
        </div>
        {form.kind !== "OPENING" && <fieldset className="space-y-2">
          <legend className="font-medium">Allocation amounts</legend>
          {!candidates.length && <p>{selected && form.kind === "PAYMENT" ? "With no allocations, the full payment becomes an unapplied credit." : "Choose a counterparty with an eligible open item."}</p>}
          {candidates.map(item => <div key={item.installmentId} className="grid items-center gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto]">
            <p>{item.reference} #{item.number} · {item.isCredit ? "Credit" : "Due"} · {currencyAmount(item.remaining)} {item.currency} · {item.dueDate}</p>
            <Field label={`Allocate ${item.reference} #${item.number}`}><Input inputMode="decimal" value={allocation[item.installmentId] ?? ""} onChange={e => { setAllocation(old => ({ ...old, [item.installmentId]: e.target.value })); setPreview(null); setDraftKey(""); }} /></Field>
          </div>)}
        </fieldset>}
        <div className="flex gap-2"><Button disabled={busy} type="submit" variant="outline" value="preview">Preview</Button><Button disabled={busy} type="submit" value="save">Save draft</Button></div>
        {preview && <LedgerPreview preview={preview} currencyAmount={currencyAmount} />}
      </form>}
      <section className="space-y-3 rounded-xl border p-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><h2 className="text-lg font-semibold">Open items and control-account reconciliation</h2>
          <Field label="Balances as of"><Input type="date" required value={asOf} onChange={e => { if (e.target.value) setAsOf(e.target.value); }} /></Field>
        </div>
        {workspace.aging.length > 0 && <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr><th className="text-start">Aging summary</th><th className="text-end">Current</th><th className="text-end">Overdue</th><th className="text-end">Unapplied credits</th></tr></thead>
          <tbody>{workspace.aging.map(row => <tr key={`${row.side}-${row.currency}`} className="border-t"><td>{sideName[row.side]} · {row.currency}</td><td className="text-end">{currencyAmount(row.current)}</td><td className="text-end">{currencyAmount(row.overdue)}</td><td className="text-end">{currencyAmount(row.credits)}</td></tr>)}</tbody>
        </table></div>}
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr><th className="text-start">Reference</th><th className="text-start">Counterparty</th><th className="text-start">Side</th><th className="text-start">Due</th><th className="text-end">Document balance</th><th className="text-end">Carrying {workspace.company.functionalCurrency}</th></tr></thead>
          <tbody>{workspace.openItems.map(item => <tr key={item.installmentId} className="border-t"><td>{item.reference} #{item.number}</td><td>{item.partyName}</td><td>{sideName[item.side]}{item.isCredit ? " credit" : ""}</td><td>{item.dueDate} · {item.agingStatus}</td><td className="text-end">{currencyAmount(item.remaining)} {item.currency}</td><td className="text-end">{item.carrying === null ? "Unassigned" : currencyAmount(item.carrying)}</td></tr>)}</tbody>
        </table></div>
        {!workspace.openItems.length && <p>No open items as of {workspace.asOf}.</p>}
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr><th className="text-start">Ledger account</th><th className="text-end">Subledger</th><th className="text-end">General ledger</th><th className="text-end">Difference</th></tr></thead>
          <tbody>{workspace.reconciliation.map(row => <tr key={row.id} className="border-t"><td>{row.code} · {row.name}</td><td className="text-end">{currencyAmount(row.subledger)}</td><td className="text-end">{currencyAmount(row.ledger)}</td><td className={row.difference === "0" ? "text-end" : "text-end font-bold text-red-600"}>{currencyAmount(row.difference)}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-lg font-semibold">Settlement queue and history</h2>
        {!workspace.operations.length && <p>No settlement activity.</p>}
        {workspace.operations.map(operation => {
          const pending = ["DRAFT", "SUBMITTED", "APPROVED"].includes(operation.status);
          const own = operation.createdById === workspace.actorUserId;
          const canPost = operation.kind === "PAYMENT" || operation.kind === "REFUND" ? workspace.capabilities.pay : workspace.capabilities.post;
          return <article key={operation.id} className="space-y-3 rounded-lg border p-4">
            <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{operation.reference} · {operation.partyName}</h3><span>{operation.status}</span></div>
            <p>{kindName[operation.kind]} · {operation.date} · {currencyAmount(operation.amount)} {operation.currency}{operation.result ? ` · Net ${currencyAmount(operation.result.net)} ${operation.currency} · Rate ${currencyAmount(operation.result.rate)}` : ""}</p>
            <div className="flex flex-wrap gap-2">
              {pending && <Button disabled={busy} variant="outline" onClick={() => void run(() => doCommand(operation.id, "preview"))}>Preview</Button>}
              {operation.status === "DRAFT" && own && workspace.capabilities.prepare && <Button disabled={busy} onClick={() => void run(() => doCommand(operation.id, "submit"))}>Submit</Button>}
              {operation.status === "SUBMITTED" && !own && workspace.capabilities.approve && <Button disabled={busy} onClick={() => void run(() => doCommand(operation.id, "approve"))}>Approve</Button>}
              {operation.status === "SUBMITTED" && own && <span>Awaiting independent approval.</span>}
              {operation.status === "APPROVED" && canPost && <Button disabled={busy} onClick={() => void run(() => doCommand(operation.id, "post"))}>{operation.kind === "PAYMENT" ? "Post payment" : "Post"}</Button>}
              {pending && own && workspace.capabilities.prepare && <Button disabled={busy} variant="outline" onClick={() => void run(() => doCommand(operation.id, "cancel"))}>Cancel draft</Button>}
              {operation.status === "POSTED" && canPost && <Button disabled={busy} variant="outline" onClick={() => setReversal({ id: operation.id, date: today(), reason: "" })}>Reverse</Button>}
            </div>
            {operationPreview?.id === operation.id && <LedgerPreview preview={operationPreview.data} currencyAmount={currencyAmount} />}
            {operation.entries.length > 0 && <details><summary>Linked ledger entries</summary><ul>{operation.entries.map(entry => <li key={entry.entryId}>{entry.reversal ? "Reversal" : "Posting"} · {entry.entryId}</li>)}</ul></details>}
            {reversal.id === operation.id && <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void run(() => doCommand(operation.id, "reverse", { date: reversal.date, reason: reversal.reason })); }}>
              <Field label="Reversal date"><Input required type="date" value={reversal.date} onChange={e => setReversal(old => ({ ...old, date: e.target.value }))} /></Field>
              <Field label="Reversal reason"><Input required minLength={10} maxLength={500} value={reversal.reason} onChange={e => setReversal(old => ({ ...old, reason: e.target.value }))} /></Field>
              <Button disabled={busy}>Confirm reversal</Button><Button type="button" variant="outline" onClick={() => setReversal({ id: "", date: today(), reason: "" })}>Keep posting</Button>
            </form>}
          </article>;
        })}
      </section>
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-lg font-semibold">Payment terms</h2>
        {workspace.capabilities.configure && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run(async () => {
          await request(`${endpoint}/terms`, "POST", { code: term.code, name: term.name,
            schedule: term.schedule.map(row => ({ days: Number(row.days), weight: Math.round(Number(row.weight) * 100) })) });
          setTerm({ code: "", name: "", schedule: [{ days: "0", weight: "100" }] }); await load(); setMsg("Payment term saved.");
        }); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Term code"><Input required value={term.code} onChange={e => setTerm(old => ({ ...old, code: e.target.value }))} /></Field>
            <Field label="Term name"><Input required value={term.name} onChange={e => setTerm(old => ({ ...old, name: e.target.value }))} /></Field>
          </div>
          {term.schedule.map((row, index) => <div key={index} className="grid items-end gap-3 sm:grid-cols-3">
            <Field label={`Due after days ${index + 1}`}><Input type="number" required min={0} max={3660} value={row.days} onChange={e => setTerm(old => ({ ...old, schedule: old.schedule.map((entry, i) => i === index ? { ...entry, days: e.target.value } : entry) }))} /></Field>
            <Field label={`Share % ${index + 1}`}><Input type="number" required step="0.01" min="0.01" max={100} value={row.weight} onChange={e => setTerm(old => ({ ...old, schedule: old.schedule.map((entry, i) => i === index ? { ...entry, weight: e.target.value } : entry) }))} /></Field>
            {term.schedule.length > 1 && <Button type="button" variant="outline" onClick={() => setTerm(old => ({ ...old, schedule: old.schedule.filter((_entry, i) => i !== index) }))}>Remove installment {index + 1}</Button>}
          </div>)}
          <div className="flex gap-2"><Button type="button" variant="outline" disabled={term.schedule.length >= 24} onClick={() => setTerm(old => ({ ...old, schedule: [...old.schedule, { days: "", weight: "" }] }))}>Add installment</Button><Button disabled={busy}>Save term</Button></div>
        </form>}
        {workspace.terms.map(item => <div key={item.id} className="rounded-lg border p-3"><h3 className="font-medium">{item.code} · {item.name}</h3><p>{item.schedule.map(row => `${row.weight / 100}% after ${row.days} days`).join(" · ")}</p></div>)}
      </section>
    </>}
  </div>;
}
