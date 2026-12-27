"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDecimalString } from "@/lib/format-decimal";
import type { FxQuote, FxRateKind } from "@/modules/accounting/fx";

type Account = { id: string; code: string; name: string; type: string };
type Policy = {
  realizedGainAccountId: string;
  realizedLossAccountId: string;
  unrealizedGainAccountId: string;
  unrealizedLossAccountId: string;
  assetAdjustmentAccountId: string;
  liabilityAdjustmentAccountId: string;
  monetaryAccountIds: string[];
};
type Rate = FxQuote & { id: string; kind: FxRateKind; revision: number; reason: string };
type Snapshot = {
  functionalCurrency: string;
  accountingDate: string;
  journalId: string;
  valuation: { source: string; itemId?: string; currency: string; accountId: string; accountCode: string; accountName: string; amount: string; carrying: string; translated: string; delta: string; quote: FxQuote }[];
  lines: { accountId: string; label: string; debit: string; credit: string }[];
};
type Run = {
  id: string;
  status: "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED" | "POSTED" | "REVERSED";
  preparedById: string; accountingDate: string; decisionReason: string | null; postedEntryId: string | null;
  reversalEntryId: string | null; reversalDate: string | null; reversalReason: string | null; snapshot: Snapshot;
};
type Workspace = {
  company: { name: string; functionalCurrency: string; locale: string; timezone: string; status: string };
  book: { name: string };
  branch: { name: string } | null;
  accounts: Account[];
  journals: Omit<Account, "type">[];
  policy: Partial<Policy> | null;
  rates: Rate[];
  runs: Run[];
  capabilities: { configure: boolean; prepare: boolean; approve: boolean; post: boolean };
  currentUserId: string;
};
type Preview = { fingerprint: string; snapshot: Snapshot };
type Conversion = { quote: FxQuote; amount: string; functionalAmount: string };
type ReviewAction = "approve" | "reject" | "cancel" | "post" | "reverse";
const endpoint = "/api/tenant/accounting/fx";
const cardClass = "space-y-4 rounded-xl border p-5";
const fieldsClass = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
const currencies = Intl.supportedValuesOf("currency");
const accountFields = [
  { key: "realizedGainAccountId", title: "Realized gain", type: "INCOME", required: true },
  { key: "realizedLossAccountId", title: "Realized loss", type: "EXPENSE", required: true },
  { key: "unrealizedGainAccountId", title: "Unrealized gain", type: "INCOME", required: false },
  { key: "unrealizedLossAccountId", title: "Unrealized loss", type: "EXPENSE", required: false },
  { key: "assetAdjustmentAccountId", title: "Asset valuation adjustment", type: "ASSET", required: false },
  { key: "liabilityAdjustmentAccountId", title: "Liability valuation adjustment", type: "LIABILITY", required: false },
] as const;

async function request<T>(body?: Record<string, unknown>): Promise<T> {
  const response = await fetch(endpoint, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed");
  return result;
}

function companyToday(timeZone?: string) {
  const parts = new Intl.DateTimeFormat("en", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts();
  const get = (key: string) => parts.find(part => part.type === key)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function SnapshotView({ snapshot, locale }: { snapshot: Snapshot; locale: string }) {
  const format = (value: string) => formatDecimalString(value, locale);
  return <div className="space-y-3">
    <p>Closing date {snapshot.accountingDate}. Functional currency {snapshot.functionalCurrency}.</p>
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <caption className="text-start font-semibold">Monetary positions</caption>
      <thead><tr className="border-b text-start"><th scope="col" className="p-2 text-start">Account</th><th scope="col" className="p-2 text-end">Foreign amount</th><th scope="col" className="p-2 text-end">Closing rate</th><th scope="col" className="p-2 text-end">Carrying</th><th scope="col" className="p-2 text-end">Restated</th><th scope="col" className="p-2 text-end">Adjustment</th></tr></thead>
      <tbody>{snapshot.valuation.map(position => <tr key={`${position.accountId}:${position.currency}:${position.itemId ?? "ledger"}`} className="border-b">
        <th scope="row" className="p-2 text-start font-medium">{position.accountCode} {position.accountName}{position.itemId && <small className="block">Open item {position.itemId.slice(0, 8)}</small>}</th>
        <td className="p-2 text-end">{format(position.amount)} {position.currency}</td><td className="p-2 text-end">{format(position.quote.rate)} <small className="block">{position.quote.source}</small></td>
        <td className="p-2 text-end">{format(position.carrying)}</td><td className="p-2 text-end">{format(position.translated)}</td><td className="p-2 text-end">{format(position.delta)} {snapshot.functionalCurrency}</td>
      </tr>)}</tbody>
    </table></div>
    {snapshot.lines.length ? <div className="overflow-x-auto"><table className="w-full text-sm">
      <caption className="text-start font-semibold">Journal lines</caption>
      <thead><tr className="border-b"><th scope="col" className="p-2 text-start">Account</th><th scope="col" className="p-2 text-end">Debit</th><th scope="col" className="p-2 text-end">Credit</th></tr></thead>
      <tbody>{snapshot.lines.map(line => <tr key={line.accountId} className="border-b"><th className="p-2 text-start font-medium" scope="row">{line.label}</th><td className="p-2 text-end">{format(line.debit)}</td><td className="p-2 text-end">{format(line.credit)}</td></tr>)}</tbody>
    </table></div> : <p>No adjustments for the recorded positions.</p>}
  </div>;
}

export default function ForeignExchangePage() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [rateKey, setRateKey] = useState("");
  const [runKey, setRunKey] = useState("");
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [decision, setDecision] = useState<{ id: string; action: Exclude<ReviewAction, "post"> } | null>(null);

  useEffect(() => {
    let active = true;
    void request<Workspace>().then(result => { if (active) setWorkspace(result); }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, []);

  async function perform(work: () => Promise<void>, reload = false) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
      if (reload) setWorkspace(await request<Workspace>());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  const values = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return Object.fromEntries(new FormData(event.currentTarget));
  };

  function rateForm(event: FormEvent<HTMLFormElement>) {
    const fields = values(event);
    const requestKey = rateKey || crypto.randomUUID();
    setRateKey(requestKey);
    void perform(async () => {
      const rate = await request<Rate>({ action: "rate", ...fields, requestKey });
      setRateKey("");
      setMessage(`${rate.currency} ${rate.kind.toLowerCase()} rate recorded. Revision ${rate.revision}.`);
    }, true);
  }

  function policyForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const accounts = Object.fromEntries(accountFields.map(field => [field.key, data.get(field.key) || null]));
    void perform(async () => {
      await request({ action: "policy", ...accounts, monetaryAccountIds: data.getAll("monetaryAccountIds"), reason: data.get("reason") });
      setMessage("Book FX policy saved.");
      setPreview(null);
    }, true);
  }

  function conversionForm(event: FormEvent<HTMLFormElement>) {
    const fields = values(event);
    setConversion(null);
    void perform(async () => setConversion(await request<Conversion>({ action: "convert", ...fields })));
  }

  function previewForm(event: FormEvent<HTMLFormElement>) {
    const fields = values(event);
    setPreview(null);
    setRunKey("");
    void perform(async () => setPreview(await request<Preview>({ action: "preview", ...fields })));
  }

  function submitPreview() {
    if (!preview) return;
    const requestKey = runKey || crypto.randomUUID();
    setRunKey(requestKey);
    void perform(async () => {
      await request({ action: "submit", requestKey, fingerprint: preview.fingerprint, date: preview.snapshot.accountingDate, journalId: preview.snapshot.journalId });
      setMessage("Revaluation submitted for independent approval.");
      setPreview(null);
      setRunKey("");
    }, true);
  }

  function runAction(id: string, action: ReviewAction, fields: Record<string, unknown> = {}) {
    void perform(async () => {
      const run = await request<Run>({ id, action, ...fields });
      setDecision(null);
      setMessage(`Revaluation ${run.status.toLowerCase()}.`);
    }, true);
  }

  const today = companyToday(workspace?.company.timezone);
  const locale = workspace?.company.locale ?? "en";
  return <div className="mx-auto max-w-6xl space-y-5">
    {error && <p role="alert" className="erp-error">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!workspace ? !error && <p role="status">Loading foreign exchange…</p> : <>
      <p>{workspace.company.name} · {workspace.book.name}{workspace.branch ? ` · ${workspace.branch.name}` : ""} · {workspace.company.functionalCurrency}</p>
      {workspace.company.status !== "ACTIVE" && <p>Complete company accounting setup to record rates and post revaluations.</p>}
      <section aria-labelledby="fx-conversion" className={cardClass}>
        <h2 id="fx-conversion" className="text-lg font-semibold">Convert to functional currency</h2>
        <form className={fieldsClass} onSubmit={conversionForm} onChange={() => setConversion(null)}>
          <label>Document currency<Select name="currency" required defaultValue={workspace.company.functionalCurrency}>{currencies.map(code => <option key={code}>{code}</option>)}</Select></label>
          <label>Document amount<Input name="amount" inputMode="decimal" required /></label>
          <label>Accounting date<Input name="date" type="date" required defaultValue={today} /></label>
          <label>Rate type<Select name="kind" defaultValue="SPOT"><option value="SPOT">Spot</option><option value="CLOSING">Closing</option></Select></label>
          <Button type="submit" className="self-end" disabled={busy}>Convert</Button>
        </form>
        {conversion && <output aria-live="polite" className="block">{formatDecimalString(conversion.amount, locale)} {conversion.quote.currency} = <strong>{formatDecimalString(conversion.functionalAmount, locale)} {conversion.quote.functionalCurrency}</strong> at {formatDecimalString(conversion.quote.rate, locale)} ({conversion.quote.effectiveDate}, {conversion.quote.source}).</output>}
      </section>
      <section aria-labelledby="fx-rates" className={cardClass}>
        <h2 id="fx-rates" className="text-lg font-semibold">Exchange rates</h2>
        {workspace.capabilities.configure && workspace.company.status === "ACTIVE" && <form onSubmit={rateForm} className={fieldsClass} onChange={() => setRateKey("")}>
          <label>Foreign currency<Select name="currency" required defaultValue=""><option value="">Choose currency</option>{currencies.filter(code => code !== workspace.company.functionalCurrency).map(code => <option key={code}>{code}</option>)}</Select></label>
          <label>Rate type<Select name="kind" defaultValue="SPOT"><option value="SPOT">Spot</option><option value="CLOSING">Closing</option></Select></label>
          <label>Effective date<Input name="date" type="date" required defaultValue={today} /></label>
          <label>Functional amount per unit<Input name="rate" inputMode="decimal" required placeholder={`1 foreign currency = rate × ${workspace.company.functionalCurrency}`} /></label>
          <label>Rate source<Input name="source" minLength={2} required placeholder="Source name or reference" /></label>
          <label>Reason<Input name="reason" required minLength={10} maxLength={500} /></label>
          <Button type="submit" disabled={busy}>Record rate</Button>
        </form>}
        {workspace.rates.length > 0 ? <div className="overflow-x-auto"><table className="w-full text-sm">
          <caption className="text-start font-semibold">Recent rate versions</caption>
          <thead><tr className="border-b">{["Currency pair", "Type", "Effective date", "Rate", "Revision", "Source"].map(column => <th key={column} scope="col" className="p-2 text-start">{column}</th>)}</tr></thead>
          <tbody>{workspace.rates.map(rate => <tr key={rate.id} className="border-b"><th scope="row" className="p-2 text-start font-medium">{rate.currency} → {rate.functionalCurrency}</th><td className="p-2">{rate.kind}</td><td className="p-2">{rate.effectiveDate}</td><td className="p-2">{formatDecimalString(rate.rate, locale)}</td><td className="p-2">{rate.revision}</td><td className="p-2">{rate.source}<small className="block">{rate.reason}</small></td></tr>)}</tbody>
        </table></div> : <p>No rates recorded.</p>}
      </section>
      <section aria-labelledby="fx-policy" className={cardClass}>
        <h2 id="fx-policy" className="text-lg font-semibold">Book FX policy</h2>
        {workspace.capabilities.configure && workspace.company.status === "ACTIVE" ? <>
          <p>Set separate asset and liability adjustment accounts to keep subledger control balances reconciled. For settlement only, set the realized gain and loss accounts.</p>
          <form className={fieldsClass} onSubmit={policyForm} key={JSON.stringify(workspace.policy)}>
            {accountFields.map(field => <label key={field.key}>{field.title}
              <Select name={field.key} required={field.required} defaultValue={workspace.policy?.[field.key] ?? ""}>
                <option value="">Choose account</option>{workspace.accounts.filter(account => account.type === field.type).map(account => <option key={account.id} value={account.id}>{account.code} {account.name}</option>)}
              </Select>
            </label>)}
            <fieldset className="max-h-48 space-y-1 overflow-y-auto rounded border p-2 sm:col-span-2 lg:col-span-3">
              <legend>Monetary GL accounts (cash and other monetary positions)</legend>
              <p className="text-sm">Open receivables and payables come from settlement records. Select additional accounts whose postings retain foreign-currency amounts.</p>
              {workspace.accounts.filter(account => ["ASSET", "LIABILITY"].includes(account.type)).map(account => <label key={account.id} className="block"><input type="checkbox" name="monetaryAccountIds" value={account.id} defaultChecked={workspace.policy?.monetaryAccountIds?.includes(account.id)} /> {account.code} {account.name}</label>)}
            </fieldset>
            <label>Reason<Input name="reason" required minLength={10} maxLength={500} /></label>
            <Button type="submit" className="self-end" disabled={busy}>Save FX policy</Button>
          </form>
        </> : <p>{workspace.policy ? "FX accounts configured for this book." : "FX accounts are unconfigured for this book."}</p>}
      </section>
      <section aria-labelledby="fx-revaluation" className={cardClass}>
        <h2 id="fx-revaluation" className="text-lg font-semibold">Closing revaluation</h2>
        {workspace.branch && workspace.policy?.unrealizedGainAccountId && workspace.journals.length ? <>
          <form className={fieldsClass} onSubmit={previewForm} onChange={() => setPreview(null)}>
            <label>Closing date<Input type="date" name="date" defaultValue={today} required /></label>
            <label>Posting journal<Select name="journalId" required>{workspace.journals.map(journal => <option key={journal.id} value={journal.id}>{journal.code} {journal.name}</option>)}</Select></label>
            <Button type="submit" className="self-end" disabled={busy}>Preview valuation</Button>
          </form>
          {preview && <><SnapshotView snapshot={preview.snapshot} locale={locale} />{workspace.capabilities.prepare && preview.snapshot.lines.length > 0 && <Button type="button" disabled={busy} onClick={submitPreview}>Submit valuation</Button>}</>}
        </> : <p>Select a branch with an active miscellaneous journal and configure all four revaluation accounts to open this workflow.</p>}
        {workspace.runs.length ? <div className="space-y-3">
          <h3 className="font-semibold">Revaluation history</h3>
          {workspace.runs.map(run => <article key={run.id} className="space-y-3 rounded-lg border p-3">
            <h4 className="font-medium">{run.accountingDate} · {run.status}</h4>
            {run.postedEntryId && <p>Posted journal {run.postedEntryId}</p>}
            {run.reversalEntryId && <p>Reversed on {run.reversalDate}. Journal {run.reversalEntryId}. {run.reversalReason}</p>}
            {run.decisionReason && <p>{run.decisionReason}</p>}
            <details><summary className="cursor-pointer">View valuation snapshot</summary><SnapshotView snapshot={run.snapshot} locale={locale} /></details>
            <div className="flex flex-wrap gap-2">
              {run.status === "SUBMITTED" && workspace.capabilities.approve && run.preparedById !== workspace.currentUserId && ["approve", "reject"].map(action =>
                <Button key={action} type="button" variant="outline" disabled={busy} onClick={() => setDecision({ id: run.id, action: action as "approve" | "reject" })}>{action === "approve" ? "Approve" : "Reject"}</Button>)}
              {["SUBMITTED", "APPROVED"].includes(run.status) && workspace.capabilities.prepare && run.preparedById === workspace.currentUserId &&
                <Button type="button" variant="outline" disabled={busy} onClick={() => setDecision({ id: run.id, action: "cancel" })}>Cancel valuation</Button>}
              {run.status === "APPROVED" && workspace.capabilities.post && <Button type="button" disabled={busy} onClick={() => runAction(run.id, "post")}>Post valuation</Button>}
              {run.status === "POSTED" && workspace.capabilities.post && <Button type="button" variant="outline" disabled={busy} onClick={() => setDecision({ id: run.id, action: "reverse" })}>Reverse valuation</Button>}
            </div>
            {decision?.id === run.id && <form className={fieldsClass} key={decision.action} onSubmit={event => runAction(run.id, decision.action, values(event))}>
              {decision.action === "reverse" && <label>Reversal date<Input name="date" type="date" required min={run.accountingDate} defaultValue={today < run.accountingDate ? run.accountingDate : today} /></label>}
              <label>Reason<Input name="reason" required minLength={10} maxLength={500} /></label>
              <Button className="self-end" type="submit" disabled={busy}>Confirm {decision.action}</Button>
              <Button className="self-end" type="button" variant="outline" disabled={busy} onClick={() => setDecision(null)}>Keep current status</Button>
            </form>}
          </article>)}
        </div> : <p>No revaluation runs for the selected branch and book.</p>}
      </section>
    </>}
  </div>;
}
