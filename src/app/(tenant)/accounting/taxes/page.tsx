"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode, type SelectHTMLAttributes } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDecimalString } from "@/lib/format-decimal";
import type { TaxCalculation, TaxDirection, TaxLeg, TaxTiming } from "@/modules/accounting/tax-calculation";

const baseUrl = "/api/tenant/accounting/taxes";
const box = "space-y-4 rounded-xl border p-5";
const fields = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
function today(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).formatToParts(new Date());
  return ["year", "month", "day"].map(part => parts.find(value => value.type === part)?.value).join("-");
}
type Rule = {
  id: string; code: string; name: string; direction: TaxDirection; timing: TaxTiming;
  effectiveFrom: string; effectiveThrough: string | null; legs: TaxLeg[];
};
type Account = { id: string; code: string; name: string; type: string; branchId: string | null };
type Overview = {
  actorUserId: string;
  company: { name: string; functionalCurrency: string; locale: string; timezone: string };
  book: { name: string };
  journals: { id: string; name: string; type: string; branchId: string | null }[];
  capabilities: { configure: boolean; prepare: boolean; approve: boolean; post: boolean; reports: boolean };
};
type TaxPreview = {
  calculation: TaxCalculation;
  quote: { rate: string; currency: string; functionalCurrency: string; source: string };
  presentation: { id: string; name: string; lines: { account: string; label: string; debit: string; credit: string }[] }[];
};
type Document = {
  id: string; status: string; preparedById: string; accountingDate: string; reversalDate: string | null; rejectionReason: string | null;
  payload: TaxPreview & { input: { reference: string; description: string; direction: TaxDirection } };
};
type TaxSummary = {
  ruleCode: string; legCode: string; direction: string; taxKind: string; currency: string; functionalCurrency: string;
  taxableBase: string; tax: string; recoverable: string; functionalBase: string; functionalTax: string; functionalRecovery: string;
};
type Register = {
  totals: TaxSummary[];
  rows: (TaxSummary & { id: string; accountingDate: string; sourceType: string; entryNumber: string | null; entryId: string; reversal: boolean; postedAccountCode: string | null; postedAccountId: string | null; postedFunctionalAmount: string })[];
  nextOffset: number | null;
};

async function api<T>(url: string, body?: unknown, method = "POST"): Promise<T> {
  const response = await fetch(url, body === undefined
    ? { cache: "no-store" }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Unable to complete the request");
  return result as T;
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm font-medium">{name}{children}</label>;
}
function Choice(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="h-11 w-full rounded-lg border bg-[var(--surface)] px-3 text-sm" {...props} />;
}
function directionOptions() {
  return <><option value="PURCHASE">Purchase</option><option value="SALE">Sale</option></>;
}
function timingOptions() {
  return <><option value="DOCUMENT">At document posting</option><option value="PAYMENT">At payment</option></>;
}
function accountOptions(accounts: Account[]) {
  return <><option value="">Select account</option>{accounts.map(account =>
    <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</>;
}
const money = (amount: string, currency: string, locale: string) => `${formatDecimalString(amount, locale)} ${currency}`;

function TaxResult({ result, locale }: { result: TaxCalculation; locale: string }) {
  const amounts = [
    ["Net before consumption tax", result.net], ["Tax charged", result.tax], ["Gross", result.gross],
    ["Recoverable", result.recovery], ["Withheld", result.withheld], ["Due after withholding", result.due],
  ];
  return <div className="space-y-3 rounded-lg border p-4" aria-live="polite">
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {amounts.map(([title, amount]) => <div key={title}><dt className="text-sm">{title}</dt><dd className="font-semibold tabular-nums">{money(amount, result.currency, locale)}</dd></div>)}
    </dl>
    <ul className="space-y-1 text-sm">
      {result.legs.map(leg => <li key={leg.code}>{leg.code} · {leg.ratePercent}% × {money(leg.taxableBase, result.currency, locale)} → {money(leg.tax, result.currency, locale)}</li>)}
    </ul>
  </div>;
}
function PostingPreview({ preview, locale }: { preview: TaxPreview; locale: string }) {
  const { quote, presentation, calculation } = preview;
  return <div className="space-y-3">
    <TaxResult result={calculation} locale={locale} />
    <p className="text-sm">{quote.currency === quote.functionalCurrency
      ? `Functional currency ${quote.functionalCurrency}`
      : `1 ${quote.currency} = ${formatDecimalString(quote.rate, locale)} ${quote.functionalCurrency} · ${quote.source}`}</p>
    {presentation.map(book => <div key={book.id} className="overflow-x-auto">
      <h4 className="font-semibold">{book.name}</h4>
      <table className="w-full min-w-[30rem] text-start text-sm">
        <thead><tr>{["Posting account", "Line", "Debit", "Credit"].map(h => <th key={h} scope="col" className="p-2 text-start">{h}</th>)}</tr></thead>
        <tbody>{book.lines.map((line, i) => <tr className="border-t" key={i}><td className="p-2">{line.account}</td><td>{line.label}</td><td>{money(line.debit, quote.functionalCurrency, locale)}</td><td>{money(line.credit, quote.functionalCurrency, locale)}</td></tr>)}</tbody>
      </table>
    </div>)}
  </div>;
}

function emptyLeg(code = ""): TaxLeg {
  return { kind: "VAT", code, ratePercent: "", recoverablePercent: "0", inclusive: false, compound: false, accountId: null };
}

function RuleSetup({ rules, accounts, canManage, busy, run, reload, moreAccounts, currentDay }: {
  rules: Rule[]; accounts: Account[]; canManage: boolean; busy: boolean; currentDay: string;
  run: (work: () => Promise<void>) => void; reload: () => Promise<void>; moreAccounts: (() => void) | null;
}) {
  const [form, setForm] = useState({ code: "", name: "", direction: "PURCHASE" as TaxDirection, timing: "DOCUMENT" as TaxTiming, effectiveFrom: currentDay, effectiveThrough: "" });
  const [legs, setLegs] = useState<TaxLeg[]>([emptyLeg()]);
  const [ending, setEnding] = useState<{ id: string; effectiveThrough: string; reason: string } | null>(null);
  function editLeg(index: number, values: Partial<TaxLeg>) {
    setLegs(current => current.map((leg, i) => i === index ? { ...leg, ...values } : leg));
  }
  function create(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      await api(baseUrl, { ...form, effectiveThrough: form.effectiveThrough || null, legs });
      await reload();
      setForm(old => ({ ...old, code: "", name: "", effectiveThrough: "" }));
      setLegs([emptyLeg()]);
    });
  }
  return <section className="space-y-5" aria-label="Tax rules">
    {canManage && <form className={box} onSubmit={create}>
      <h2 className="font-semibold">Create rule version</h2>
      <div className={fields}>
        <Field name="Rule code"><Input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} maxLength={40} /></Field>
        <Field name="Rule name"><Input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={120} /></Field>
        <Field name="Direction"><Choice value={form.direction} onChange={e => {
          setForm({ ...form, direction: e.target.value as TaxDirection });
          setLegs(old => old.map(leg => ({ ...leg, accountId: null, recoverablePercent: "0" })));
        }}>{directionOptions()}</Choice></Field>
        <Field name="Apply tax"><Choice value={form.timing} onChange={e => {
          const timing = e.target.value as TaxTiming;
          setForm({ ...form, timing });
          setLegs(old => old.map(leg => ({ ...leg, kind: timing === "PAYMENT" ? "WITHHOLDING" : leg.kind, accountId: null, inclusive: timing === "PAYMENT" ? false : leg.inclusive, recoverablePercent: timing === "PAYMENT" ? "0" : leg.recoverablePercent })));
        }}>{timingOptions()}</Choice></Field>
        <Field name="Effective from"><Input required type="date" value={form.effectiveFrom} onChange={e => setForm({ ...form, effectiveFrom: e.target.value })} /></Field>
        <Field name="Effective through"><Input type="date" min={form.effectiveFrom} value={form.effectiveThrough} onChange={e => setForm({ ...form, effectiveThrough: e.target.value })} /></Field>
      </div>
      <p className="text-sm text-[var(--foreground-muted)]">For a compounded leg, the base includes preceding consumption tax legs.</p>
      {legs.map((leg, i) => {
        const withholding = leg.kind === "WITHHOLDING";
        const canRecover = form.direction === "PURCHASE" && !withholding;
        const type = withholding === (form.direction === "PURCHASE") ? "LIABILITY" : "ASSET";
        const requiresAccount = +leg.ratePercent > 0 && (!canRecover || +leg.recoverablePercent > 0);
        return <fieldset className="space-y-3 rounded-lg border p-4" key={i}><legend className="px-2 font-medium">Tax leg {i + 1}</legend>
          <div className={fields}>
            <Field name="Leg code"><Input required maxLength={40} value={leg.code} onChange={e => editLeg(i, { code: e.target.value.toUpperCase() })} /></Field>
            <Field name="Tax type"><Choice value={leg.kind} onChange={e => editLeg(i, { kind: e.target.value as TaxLeg["kind"], accountId: null, recoverablePercent: "0", inclusive: false })}>
              {form.timing === "DOCUMENT" && <><option value="VAT">VAT</option><option value="GST">GST</option><option value="SALES_TAX">Sales tax</option></>}
              <option value="WITHHOLDING">Withholding</option>
            </Choice></Field>
            <Field name="Rate (%)"><Input required inputMode="decimal" value={leg.ratePercent} onChange={e => editLeg(i, { ratePercent: e.target.value })} /></Field>
            {canRecover && <Field name="Recoverable (%)"><Input required inputMode="decimal" value={leg.recoverablePercent} onChange={e => editLeg(i, { recoverablePercent: e.target.value, ...(+e.target.value === 0 ? { accountId: null } : {}) })} /></Field>}
            {(requiresAccount || leg.accountId) && <Field name="Tax posting account"><Choice required={requiresAccount} value={leg.accountId ?? ""} onChange={e => editLeg(i, { accountId: e.target.value || null })}>
              {accountOptions(accounts.filter(account => account.branchId === null && account.type === type))}
            </Choice></Field>}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            {!withholding && <label className="flex items-center gap-2"><input type="checkbox" checked={leg.inclusive} onChange={e => editLeg(i, { inclusive: e.target.checked })} />Included in entered amount</label>}
            {i > 0 && form.timing === "DOCUMENT" && <label className="flex items-center gap-2"><input type="checkbox" checked={leg.compound} onChange={e => editLeg(i, { compound: e.target.checked })} />Compound on preceding taxes</label>}
            {legs.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setLegs(old => old.filter((_, index) => index !== i))}>Remove leg {i + 1}</Button>}
          </div>
        </fieldset>;
      })}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={legs.length >= 20} onClick={() => setLegs(old => [...old, { ...emptyLeg(), kind: form.timing === "PAYMENT" ? "WITHHOLDING" : "VAT" }])}>Add tax leg</Button>
        {moreAccounts && <Button type="button" variant="outline" disabled={busy} onClick={moreAccounts}>Load more accounts</Button>}
        <Button disabled={busy}>Create rule</Button>
      </div>
    </form>}
    <div className="space-y-3">
      <h2 className="font-semibold">Configured rules</h2>
      {rules.length === 0 && <p>No tax rules configured for this company.</p>}
      {rules.map(rule => <article className={box} key={rule.id}>
        <h3 className="font-semibold">{rule.code} · {rule.name}</h3>
        <p className="text-sm">{rule.direction === "PURCHASE" ? "Purchase" : "Sale"} · {rule.timing === "PAYMENT" ? "Payment" : "Document"} · {rule.effectiveFrom} to {rule.effectiveThrough ?? "open-ended"}</p>
        <ul className="text-sm">{rule.legs.map(leg => <li key={leg.code}>{leg.code} · {leg.kind} · {leg.ratePercent}%{leg.inclusive ? " included" : ""}{leg.compound ? " compounded" : ""}{leg.recoverablePercent !== "0" ? ` · ${leg.recoverablePercent}% recoverable` : ""}</li>)}</ul>
        {canManage && ending?.id !== rule.id && <Button variant="outline" size="sm" onClick={() => setEnding({ id: rule.id, effectiveThrough: rule.effectiveThrough ?? currentDay, reason: "" })}>Set effective end</Button>}
        {ending?.id === rule.id && <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault();
          run(async () => { await api(baseUrl, ending, "PATCH"); await reload(); setEnding(null); });
        }}>
          <Field name="New effective end"><Input required type="date" min={rule.effectiveFrom} max={rule.effectiveThrough ?? undefined} value={ending.effectiveThrough} onChange={e => setEnding({ ...ending, effectiveThrough: e.target.value })} /></Field>
          <Field name="Reason for end date"><Input required minLength={3} value={ending.reason} onChange={e => setEnding({ ...ending, reason: e.target.value })} /></Field>
          <Button disabled={busy}>Save effective end</Button><Button type="button" variant="ghost" onClick={() => setEnding(null)}>Cancel</Button>
        </form>}
      </article>)}
    </div>
  </section>;
}

function Calculator({ rules, currency, locale, busy, run, currentDay }: { rules: Rule[]; currency: string; locale: string; busy: boolean; run: (work: () => Promise<void>) => void; currentDay: string }) {
  const [form, setForm] = useState({ direction: "PURCHASE" as TaxDirection, timing: "DOCUMENT" as TaxTiming, code: "", date: currentDay, currency, amount: "" });
  const [result, setResult] = useState<TaxCalculation | null>(null);
  function update(values: Partial<typeof form>) { setForm(old => ({ ...old, ...values })); setResult(null); }
  const codes = [...new Set(rules.filter(rule => rule.direction === form.direction && rule.timing === form.timing).map(rule => rule.code))];
  return <section className={box} aria-label="Tax calculator">
    <h2 className="font-semibold">Tax calculator</h2>
    <form className={fields} onSubmit={e => {
      e.preventDefault();
      run(async () => setResult(await api<TaxCalculation>(`${baseUrl}/preview`, form)));
    }}>
      <Field name="Calculation direction"><Choice value={form.direction} onChange={e => update({ direction: e.target.value as TaxDirection, code: "" })}>{directionOptions()}</Choice></Field>
      <Field name="Calculation timing"><Choice value={form.timing} onChange={e => update({ timing: e.target.value as TaxTiming, code: "" })}>{timingOptions()}</Choice></Field>
      <Field name="Calculation rule"><Choice required value={form.code} onChange={e => update({ code: e.target.value })}><option value="">Select rule code</option>{codes.map(code => <option key={code}>{code}</option>)}</Choice></Field>
      <Field name="Calculation date"><Input required type="date" value={form.date} onChange={e => update({ date: e.target.value })} /></Field>
      <Field name="Calculation currency"><Input required maxLength={3} value={form.currency} onChange={e => update({ currency: e.target.value.toUpperCase() })} /></Field>
      <Field name="Calculation amount"><Input required inputMode="decimal" value={form.amount} onChange={e => update({ amount: e.target.value })} /></Field>
      <div><Button disabled={busy}>Calculate tax</Button></div>
    </form>
    {result && <TaxResult result={result} locale={locale} />}
  </section>;
}

function DocumentEditor({ rules, accounts, overview, locale, busy, run, reload, moreAccounts, currentDay }: {
  rules: Rule[]; accounts: Account[]; overview: Overview; locale: string; busy: boolean;
  run: (work: () => Promise<void>) => void; reload: () => Promise<void>; moreAccounts: (() => void) | null; currentDay: string;
}) {
  const [form, setForm] = useState({
    direction: "PURCHASE" as TaxDirection, code: "", date: currentDay, currency: overview.company.functionalCurrency, amount: "",
    journalId: "", economicAccountId: "", settlementAccountId: "", reference: "", description: "",
  });
  const [preview, setPreview] = useState<TaxPreview | null>(null);
  const requestKey = useRef("");
  function update(values: Partial<typeof form>) { setForm(old => ({ ...old, ...values })); setPreview(null); requestKey.current = ""; }
  const codes = [...new Set(rules.filter(rule => rule.direction === form.direction && rule.timing === "DOCUMENT").map(rule => rule.code))];
  const purchase = form.direction === "PURCHASE";
  return <form className={box} onSubmit={e => {
    e.preventDefault();
    run(async () => setPreview(await api<TaxPreview>(`${baseUrl}/documents`, { action: "preview", document: form })));
  }}>
    <h2 className="font-semibold">Prepare a cash tax journal</h2>
    <p className="text-sm text-[var(--foreground-muted)]">Use for cash transactions and approved clearing adjustments. Trade balances belong in the receivables or payables workflow.</p>
    <div className={fields}>
      <Field name="Journal direction"><Choice value={form.direction} onChange={e => update({ direction: e.target.value as TaxDirection, code: "", journalId: "", economicAccountId: "" })}>{directionOptions()}</Choice></Field>
      <Field name="Journal tax rule"><Choice required value={form.code} onChange={e => update({ code: e.target.value })}><option value="">Select rule code</option>{codes.map(code => <option key={code}>{code}</option>)}</Choice></Field>
      <Field name="Accounting date"><Input required type="date" value={form.date} onChange={e => update({ date: e.target.value })} /></Field>
      <Field name="Document currency"><Input required maxLength={3} value={form.currency} onChange={e => update({ currency: e.target.value.toUpperCase() })} /></Field>
      <Field name="Document amount"><Input required inputMode="decimal" value={form.amount} onChange={e => update({ amount: e.target.value })} /></Field>
      <Field name="Posting journal"><Choice required value={form.journalId} onChange={e => update({ journalId: e.target.value })}><option value="">Select journal</option>
        {overview.journals.filter(journal => journal.type === (purchase ? "PURCHASE" : "SALES")).map(journal => <option key={journal.id} value={journal.id}>{journal.name}</option>)}
      </Choice></Field>
      <Field name={purchase ? "Cost account" : "Revenue account"}><Choice required value={form.economicAccountId} onChange={e => update({ economicAccountId: e.target.value })}>
        {accountOptions(accounts.filter(account => purchase ? ["EXPENSE", "ASSET"].includes(account.type) : account.type === "INCOME"))}
      </Choice></Field>
      <Field name="Cash or clearing account"><Choice required value={form.settlementAccountId} onChange={e => update({ settlementAccountId: e.target.value })}>
        {accountOptions(accounts.filter(account => account.type === "ASSET"))}
      </Choice></Field>
      <Field name="Document reference"><Input required minLength={2} maxLength={100} value={form.reference} onChange={e => update({ reference: e.target.value })} /></Field>
      <Field name="Description"><Input required minLength={2} maxLength={250} value={form.description} onChange={e => update({ description: e.target.value })} /></Field>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy}>Preview tax journal</Button>
      {moreAccounts && <Button type="button" variant="outline" disabled={busy} onClick={moreAccounts}>Load more accounts</Button>}
      {preview && <Button type="button" disabled={busy} onClick={() => {
        run(async () => {
          requestKey.current ||= crypto.randomUUID();
          await api(`${baseUrl}/documents`, { action: "prepare", document: form, requestKey: requestKey.current });
          await reload();
          update({ reference: "", description: "", amount: "" });
        });
      }}>Prepare journal</Button>}
    </div>
    {preview && <PostingPreview preview={preview} locale={locale} />}
  </form>;
}

function DocumentQueue({ documents, overview, locale, busy, run, reload, currentDay }: { documents: Document[]; overview: Overview; locale: string; busy: boolean; run: (work: () => Promise<void>) => void; reload: () => Promise<void>; currentDay: string }) {
  const [correction, setCorrection] = useState<{ id: string; action: "reverse" | "reject"; date: string; reason: string } | null>(null);
  const caps = overview.capabilities;
  function execute(id: string, action: string, extra = {}) {
    run(async () => {
      await api(`${baseUrl}/documents`, { id, action, ...extra }, "PATCH");
      await reload();
      setCorrection(null);
    });
  }
  return <section className="space-y-3" aria-label="Tax journal queue">
    <h2 className="font-semibold">Tax journal queue</h2>
    {!documents.length && <p>No tax journals in the selected branch.</p>}
    {documents.map(document => {
      const own = document.preparedById === overview.actorUserId;
      return <article key={document.id} className={box}>
        <h3 className="font-semibold">{document.payload.input.reference} · {document.payload.input.description}</h3>
        <p className="text-sm">{document.accountingDate} · {document.status}{document.reversalDate ? ` · ${document.reversalDate}` : ""}</p>
        {document.rejectionReason && <p className="text-sm">Rejection reason: {document.rejectionReason}</p>}
        <details><summary className="cursor-pointer text-sm font-medium">Review journal amounts</summary><div className="pt-3"><PostingPreview preview={document.payload} locale={locale} /></div></details>
        <div className="flex flex-wrap gap-2">
          {caps.prepare && own && document.status === "DRAFT" && <Button size="sm" disabled={busy} onClick={() => execute(document.id, "submit")}>Submit</Button>}
          {caps.prepare && own && ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"].includes(document.status) && <Button size="sm" variant="outline" disabled={busy} onClick={() => execute(document.id, "cancel")}>Cancel draft</Button>}
          {caps.approve && !own && document.status === "SUBMITTED" && <>
            <Button size="sm" disabled={busy} onClick={() => execute(document.id, "approve")}>Approve</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setCorrection({ id: document.id, action: "reject", date: "", reason: "" })}>Reject</Button>
          </>}
          {caps.post && document.status === "APPROVED" && <Button size="sm" disabled={busy} onClick={() => execute(document.id, "post")}>Post to all books</Button>}
          {caps.post && document.status === "POSTED" && <Button size="sm" variant="outline" disabled={busy} onClick={() => setCorrection({ id: document.id, action: "reverse", date: currentDay < document.accountingDate ? document.accountingDate : currentDay, reason: "" })}>Reverse journal</Button>}
        </div>
        {correction?.id === document.id && <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
          e.preventDefault();
          execute(document.id, correction.action, { reason: correction.reason, date: correction.date || undefined });
        }}>
          {correction.action === "reverse" && <Field name="Reversal accounting date"><Input required min={document.accountingDate} type="date" value={correction.date} onChange={e => setCorrection({ ...correction, date: e.target.value })} /></Field>}
          <Field name="Reason"><Input required minLength={3} value={correction.reason} onChange={e => setCorrection({ ...correction, reason: e.target.value })} /></Field>
          <Button disabled={busy}>Confirm {correction.action === "reverse" ? "reversal" : "rejection"}</Button>
          <Button type="button" variant="ghost" onClick={() => setCorrection(null)}>Cancel</Button>
        </form>}
      </article>;
    })}
  </section>;
}

function TaxRegister({ locale, busy, run, currentDay }: { locale: string; busy: boolean; run: (work: () => Promise<void>) => void; currentDay: string }) {
  const [range, setRange] = useState({ from: currentDay.slice(0, 7) + "-01", through: currentDay });
  const [report, setReport] = useState<Register | null>(null);
  function fetchReport(offset: number) {
    run(async () => {
      const result = await api<Register>(`${baseUrl}/register?${new URLSearchParams({ ...range, offset: String(offset) })}`);
      setReport(old => offset && old ? { ...result, rows: [...old.rows, ...result.rows] } : result);
    });
  }
  return <section className={box} aria-label="Tax register">
    <h2 className="font-semibold">Posted tax register</h2>
    <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); fetchReport(0); }}>
      <Field name="From"><Input required type="date" value={range.from} onChange={e => { setRange({ ...range, from: e.target.value }); setReport(null); }} /></Field>
      <Field name="Through"><Input required type="date" min={range.from} value={range.through} onChange={e => { setRange({ ...range, through: e.target.value }); setReport(null); }} /></Field>
      <Button disabled={busy}>Run register</Button>
    </form>
    {report && (report.rows.length === 0 ? <p>No posted tax activity for this date range.</p> : <>
      <h3 className="font-semibold">Totals by tax leg and currency</h3>
      <div className="overflow-x-auto"><table className="w-full min-w-[44rem] text-sm">
        <thead><tr>{["Tax rule", "Type", "Direction", "Tax base", "Tax", "Recovery", "Functional tax", "Functional recovery"].map(h => <th key={h} scope="col" className="p-2 text-start">{h}</th>)}</tr></thead>
        <tbody>{report.totals.map((row, index) => <tr key={index} className="border-t">
          <td className="p-2">{row.ruleCode} / {row.legCode}</td><td>{row.taxKind.replace("_", " ")}</td><td>{row.direction}</td><td>{money(row.taxableBase, row.currency, locale)}</td>
          <td>{money(row.tax, row.currency, locale)}</td><td>{money(row.recoverable, row.currency, locale)}</td>
          <td>{money(row.functionalTax, row.functionalCurrency, locale)}</td><td>{money(row.functionalRecovery, row.functionalCurrency, locale)}</td>
        </tr>)}</tbody>
      </table></div>
      <h3 className="font-semibold">Activity</h3>
      <ul className="space-y-2 text-sm">{report.rows.map(row => <li className="border-t pt-2" key={`${row.id}:${row.entryId}`}>
        {row.accountingDate} · {row.entryNumber ?? row.entryId} · {row.ruleCode} / {row.legCode} · {money(row.tax, row.currency, locale)}{row.reversal ? " · Reversal" : ""}
        {row.postedAccountCode ? ` · GL ${row.postedAccountCode} / ${money(row.postedFunctionalAmount, row.functionalCurrency, locale)}` : ""}
      </li>)}</ul>
      {report.nextOffset !== null && <Button variant="outline" disabled={busy} onClick={() => fetchReport(report.nextOffset!)}>Load more activity</Button>}
    </>)}
  </section>;
}

export default function TaxWorkspacePage() {
  const [tab, setTab] = useState("Rules");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [documentOffset, setDocumentOffset] = useState<number | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountCursor, setAccountCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const loadRules = useCallback(async () => { setRules(await api<Rule[]>(baseUrl)); }, []);
  const loadDocuments = useCallback(async (offset = 0) => {
    const result = await api<{ documents: Document[]; nextOffset: number | null }>(`${baseUrl}/documents?offset=${offset}`);
    setDocuments(existing => offset ? [...existing, ...result.documents] : result.documents);
    setDocumentOffset(result.nextOffset);
  }, []);
  const loadAccounts = useCallback(async (cursor?: string) => {
    const result = await api<{ data: Account[]; pageInfo: { nextCursor: string | null } }>(`/api/tenant/accounting/accounts?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    setAccounts(existing => cursor ? [...existing, ...result.data] : result.data);
    setAccountCursor(result.pageInfo.nextCursor);
  }, []);
  const load = useCallback(async () => {
    const [context] = await Promise.all([api<Overview>("/api/tenant/accounting/overview"), loadRules(), loadDocuments(), loadAccounts()]);
    setOverview(context);
  }, [loadRules, loadDocuments, loadAccounts]);
  useEffect(() => {
    const timer = setTimeout(() => { void load().catch(error => setError(error.message)); }, 0);
    return () => clearTimeout(timer);
  }, [load]);
  function run(work: () => Promise<void>) {
    void (async () => {
      setBusy(true); setError("");
      try { await work(); }
      catch (error) { setError(error instanceof Error ? error.message : "Request failed"); }
      finally { setBusy(false); }
    })();
  }
  const moreAccounts = accountCursor ? () => run(() => loadAccounts(accountCursor)) : null;
  const tabs = ["Rules", "Calculator", "Cash journals", ...(overview?.capabilities.reports ? ["Tax register"] : [])];
  const locale = overview?.company.locale ?? "en";
  const currentDay = today(overview?.company.timezone ?? "UTC");
  return <div className="mx-auto max-w-6xl space-y-5 p-6">
    <Link href="/accounting" className="text-sm underline">Accounting &amp; Finance</Link>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 p-3 text-red-600 dark:text-red-400">{error}</p>}
    {!overview && (error ? <Button onClick={() => run(load)}>Retry</Button> : <p role="status">Loading tax workspace…</p>)}
    {overview && <>
      <p className="text-sm">{overview.company.name} · {overview.book.name}</p>
      <nav aria-label="Tax workspace sections" className="flex flex-wrap gap-2">
        {tabs.map(title => <Button key={title} variant={tab === title ? "default" : "outline"} aria-pressed={tab === title} disabled={busy} onClick={() => { setTab(title); setError(""); }}>{title}</Button>)}
      </nav>
      {tab === "Rules" && <RuleSetup rules={rules} accounts={accounts} canManage={overview.capabilities.configure} busy={busy} run={run} reload={loadRules} moreAccounts={moreAccounts} currentDay={currentDay} />}
      {tab === "Calculator" && <Calculator rules={rules} currency={overview.company.functionalCurrency} locale={locale} busy={busy} run={run} currentDay={currentDay} />}
      {tab === "Cash journals" && <div className="space-y-5">
        {overview.capabilities.prepare && <DocumentEditor rules={rules} accounts={accounts} overview={overview} locale={locale} busy={busy} run={run} reload={loadDocuments} moreAccounts={moreAccounts} currentDay={currentDay} />}
        <DocumentQueue documents={documents} overview={overview} locale={locale} busy={busy} run={run} reload={loadDocuments} currentDay={currentDay} />
        {documentOffset !== null && <Button variant="outline" disabled={busy} onClick={() => run(() => loadDocuments(documentOffset))}>Load older tax journals</Button>}
      </div>}
      {tab === "Tax register" && overview.capabilities.reports && <TaxRegister locale={locale} busy={busy} run={run} currentDay={currentDay} />}
    </>}
  </div>;
}
