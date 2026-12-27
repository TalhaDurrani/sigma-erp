"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepPendingCheckout, PosResponseError } from "@/modules/pos/checkout-retry";
import "./pos.css";

type Option = { id: string; name: string; code?: string; type?: string };
type Product = Option & { sku: string; barcode: string | null; salePrice: string };
type Register = Option & { currency: string; config: { cardMode: string; fiscalMode: string } };
type Shift = { id: string; registerId: string; cashierId: string; status: string; openingCash: string; expectedCash: string; countedCash: string; variance: string; closeNote: string; reconcileNote: string };
type Line = { productId: string; name: string; quantity: string; unitPrice: string; discount: string; net?: string; tax?: string; total?: string };
type Receipt = { id: string; shiftId: string; originalId: string | null; kind: string; currency: string; total: string; net: string; tax: string; cash: string; card: string; change: string; lines: Line[]; entryId: string; createdAt: string; reason: string | null; fiscalReference: string | null; tenders: { method: string; amount: string; reference?: string }[] };
type Snapshot = { registers: Register[]; shifts: Shift[]; receipts: Receipt[]; products: Product[]; warehouses: Option[]; accounts: Option[]; journals: Option[]; currentUserId: string; scopeKey: string; capabilities: { cashier: boolean; manager: boolean } };
type Quote = { lines: Line[]; total: string; tax: string; net: string; currency: string };
const accountFields = [["cashAccountId", "Cash drawer"], ["cardAccountId", "Card clearing"], ["revenueAccountId", "Sales revenue"], ["taxAccountId", "Tax payable"], ["inventoryAccountId", "Inventory asset"], ["cogsAccountId", "Cost of sales"], ["varianceAccountId", "Cash discrepancy"]];
function Choice({ label, options, value, onChange, required = true }: { label: string; options: Option[]; value: string; onChange: (v: string) => void; required?: boolean }) {
  return <label>{label}<select required={required} value={value} onChange={e => onChange(e.target.value)}><option value="">Select {label.toLowerCase()}</option>{options.map(o => <option key={o.id} value={o.id}>{o.code ? `${o.code} · ` : ""}{o.name}</option>)}</select></label>;
}
export default function PosPage() {
  const [data, setData] = useState<Snapshot | null>(null), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("sell"), [query, setQuery] = useState(""), [registerId, setRegister] = useState(""), [opening, setOpening] = useState("0");
  const [cart, setCart] = useState<Line[]>([]), [quote, setQuote] = useState<Quote | null>(null), [reason, setReason] = useState("");
  const [method, setMethod] = useState("CASH"), [received, setReceived] = useState(""), [reference, setReference] = useState(""), [fiscal, setFiscal] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null), [correction, setCorrection] = useState<Receipt | null>(null), [correctionKind, setCorrectionKind] = useState("return"), [correctionReason, setCorrectionReason] = useState("");
  const [receiptLookup, setReceiptLookup] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>({}), [notes, setNotes] = useState<Record<string, string>>({});
  const [config, setConfig] = useState<Record<string, string>>({ name: "", warehouseId: "", journalId: "", cardMode: "DISABLED", fiscalMode: "DISABLED", ...Object.fromEntries(accountFields.map(([k]) => [k, ""])) });
  const [checkoutPending, setCheckoutPending] = useState(false);
  const requestKey = useRef<string | null>(null), retryPayload = useRef<unknown>(null), searchGeneration = useRef(0);
  const correctionKey = useRef<string | null>(null), pendingStorage = useRef(""), pendingLoaded = useRef(false);
  useEffect(() => {
    if (!receipt && !correction) return;
    const dialog = document.querySelector<HTMLElement>('.pos-dialog'), previous = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)') ?? []);
    focusable()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) { setReceipt(null); setCorrection(null); }
      if (event.key !== 'Tab') return;
      const items = focusable(), index = items.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && index <= 0) { event.preventDefault(); items.at(-1)?.focus(); }
      else if (!event.shiftKey && (index === items.length - 1 || index < 0)) { event.preventDefault(); items[0]?.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, [receipt, correction, busy]);
  const load = useCallback(async (search = "") => {
    const generation = ++searchGeneration.current;
    const response = await fetch(`/api/tenant/pos?q=${encodeURIComponent(search)}`), body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Unable to load POS");
    if (generation === searchGeneration.current) {
      setData(body);
      if (!pendingLoaded.current) {
        pendingLoaded.current = true;
        pendingStorage.current = `sigma-pos-checkout:${body.scopeKey}`;
        const saved = sessionStorage.getItem(pendingStorage.current);
        if (saved) {
          try { retryPayload.current = JSON.parse(saved); setCheckoutPending(true); setMessage('A previous checkout needs confirmation. Retry its original request before starting another sale.'); }
          catch { setError('The saved checkout request cannot be read. Contact a manager to verify receipts before clearing browser storage.'); setCheckoutPending(true); }
        }
      }
    }
  }, []);
  useEffect(() => { const timer = setTimeout(() => void load(query).catch(e => setError(e.message)), 200); return () => clearTimeout(timer); }, [load, query]);
  const active = data?.shifts.find(s => s.status === "OPEN" && s.cashierId === data.currentUserId);
  const reg = data?.registers.find(r => r.id === (active?.registerId ?? registerId));
  const changeCart = (lines: Line[]) => { setCart(lines); setQuote(null); requestKey.current = null; retryPayload.current = null; setCheckoutPending(false); };
  async function send(body: unknown) {
    const response = await fetch("/api/tenant/pos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await response.json();
    if (!response.ok) throw new PosResponseError(json.error ?? "POS operation failed", response.status, json.checkoutRejected === true);
    return json.result;
  }
  async function run(body: unknown, success: string, after?: (result: Receipt) => void) {
    if (checkoutPending) { setError('Confirm the pending checkout before making another POS change.'); return; }
    setBusy(true); setError(""); setMessage("");
    try { const result = await send(body); after?.(result); setMessage(success); await load(query); }
    catch (e) { setError(e instanceof Error ? e.message : "POS operation failed"); }
    finally { setBusy(false); }
  }
  async function calculate() {
    setBusy(true); setError("");
    try {
      const result = await send({ action: "quote", shiftId: active?.id, requestKey: crypto.randomUUID(), lines: cart.map(({ productId, quantity, unitPrice, discount }) => ({ productId, quantity, unitPrice, discount })), ...(reason ? { reason } : {}) });
      setQuote(result); setReceived(result.total);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to calculate"); } finally { setBusy(false); }
  }
  async function findReceipt() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/tenant/pos?receipt=${encodeURIComponent(receiptLookup.trim())}`), body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'Receipt lookup failed');
      setData(current => current ? { ...current, receipts: [body.receipt, ...current.receipts.filter(r => r.id !== body.receipt.id)] } : current);
      setReceipt(body.receipt);
    } catch (e) { setError(e instanceof Error ? e.message : 'Receipt lookup failed'); } finally { setBusy(false); }
  }
  async function checkout() {
    if (!retryPayload.current) {
      if (!quote || !active || checkoutPending) return;
      requestKey.current ??= crypto.randomUUID();
      retryPayload.current = { action: "checkout", shiftId: active.id, requestKey: requestKey.current, lines: cart.map(({ productId, quantity, unitPrice, discount }) => ({ productId, quantity, unitPrice, discount })), tenders: [{ method, amount: quote.total, ...(method === "CASH" ? { received: received || quote.total } : { reference }) }], ...(reason ? { reason } : {}), ...(fiscal ? { fiscalReference: fiscal } : {}) };
    }
    const previouslyUncertain = checkoutPending;
    setBusy(true); setError(''); setCheckoutPending(true);
    try {
      // Save before sending: reload or a lost response must retain the same key.
      sessionStorage.setItem(pendingStorage.current, JSON.stringify(retryPayload.current));
      const result = await send(retryPayload.current);
      sessionStorage.removeItem(pendingStorage.current);
      setReceipt(result); changeCart([]); setReason(''); setFiscal(''); setReference(''); setMessage('Sale completed and posted to Accounting.');
      await load(query).catch(e => setError(`Sale confirmed. Refresh failed: ${e instanceof Error ? e.message : 'Reload the page to refresh receipts.'}`));
    } catch (e) {
      const keep = keepPendingCheckout(e, previouslyUncertain);
      if (!keep) { sessionStorage.removeItem(pendingStorage.current); retryPayload.current = null; requestKey.current = null; }
      setCheckoutPending(keep);
      setError(`${e instanceof Error ? e.message : 'Checkout failed'}${keep ? ' The original checkout is locked for safe retry.' : ' Correct the sale details and try again.'}`);
    } finally { setBusy(false); }
  }
  if (!data) return <main className="pos-page"><h1>Point of Sale</h1>{error ? <p role="alert">{error}</p> : <p role="status">Loading your branch registers…</p>}<Button variant="outline" onClick={() => void load(query).catch(e => setError(e.message))}>Retry</Button></main>;
  return <main className="pos-page">
    <header className="pos-heading"><div><p className="pos-eyebrow">Sales / Branch workspace</p><h1>Point of Sale</h1><p>{active ? `${reg?.name ?? "Register"} · Shift open · ${reg?.currency}` : "Open a cashier shift to start selling."}</p></div><div className="pos-status">{active ? "Register open" : "No active shift"}</div></header>
    <nav aria-label="POS sections" className="pos-tabs">{[["sell", "Sell"], ["receipts", "Receipts & returns"], ["shifts", "Shifts & reconciliation"], ...(data.capabilities.manager ? [["registers", "Register setup"]] : [])].map(([id, label]) => <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{label}</button>)}</nav>
    {error && <p role="alert" className="pos-error">{error}</p>}{message && <p role="status" className="pos-success">{message}</p>}
    {checkoutPending && <section className="pos-panel"><h2>Checkout awaiting confirmation</h2><p>The original request is saved for this company, branch and cashier. Sale edits and other transactions are locked until its result is confirmed.</p><Button disabled={busy} onClick={() => void checkout()}>{busy ? 'Confirming…' : 'Retry original checkout'}</Button></section>}
    {tab === "sell" && <>
      {!active && data.capabilities.cashier && <form className="pos-panel pos-form" onSubmit={e => { e.preventDefault(); void run({ action: "open", registerId, openingCash: opening }, "Shift opened."); }}><h2>Start your shift</h2><Choice label="Register" options={data.registers} value={registerId} onChange={setRegister}/><label>Opening cash<Input required inputMode="decimal" value={opening} onChange={e => setOpening(e.target.value)}/></label><Button disabled={busy || !data.registers.length}>Open shift</Button>{!data.registers.length && <p>A manager must configure a register before you can open a shift.</p>}</form>}
      {active && data.capabilities.cashier && <fieldset className="pos-counter" disabled={busy || checkoutPending}>
        <section className="pos-panel"><div className="pos-section-title"><h2>Find a product</h2><span>{data.products.length} results</span></div><label>Product, SKU or barcode<Input placeholder="Scan a barcode or search…" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); const p = data.products.find(p => p.barcode === query || p.sku === query); if (p) { const prior = cart.find(l => l.productId === p.id); if (!prior) changeCart([...cart, { productId: p.id, name: p.name, quantity: "1", unitPrice: p.salePrice, discount: "0" }]); else setMessage("Product is already in the cart. Update its quantity."); } } }}/></label>
          <div className="pos-products">{data.products.map(p => <button key={p.id} disabled={busy || cart.some(l => l.productId === p.id)} onClick={() => changeCart([...cart, { productId: p.id, name: p.name, quantity: "1", unitPrice: p.salePrice, discount: "0" }])}><strong>{p.name}</strong><small>{p.sku}{p.barcode ? ` · ${p.barcode}` : ""}</small><span>{reg?.currency} {p.salePrice}</span></button>)}</div>{!data.products.length && <p className="pos-empty">No matching branch products. Add branch-owned catalog products and stock in Inventory.</p>}
        </section>
        <section className="pos-panel"><div className="pos-section-title"><h2>Current sale</h2><span>{cart.length} items</span></div>{!cart.length && <p className="pos-empty">Select a product to build the sale.</p>}
          {cart.map((line, i) => <div className="pos-cart-line" key={line.productId}><strong>{line.name}</strong><button className="pos-remove" disabled={busy} aria-label={`Remove ${line.name}`} onClick={() => changeCart(cart.filter((_, index) => i !== index))}>Remove</button><div className="pos-line-inputs">{[["quantity", "Quantity"], ["unitPrice", "Unit price"], ["discount", "Discount amount"]].map(([key, label]) => <label key={key}>{label}<Input inputMode="decimal" disabled={busy || (key !== "quantity" && !data.capabilities.manager)} value={line[key as keyof Line] ?? ""} onChange={e => changeCart(cart.map((l, index) => index === i ? { ...l, [key]: e.target.value } : l))}/></label>)}</div></div>)}
          {cart.length > 0 && <><label>Manager adjustment reason<Input disabled={busy} placeholder="Required for price or discount changes" value={reason} onChange={e => { setReason(e.target.value); setQuote(null); }}/></label><Button variant="outline" disabled={busy} onClick={() => void calculate()}>Calculate total</Button></>}
          {quote && <><dl className="pos-totals"><div><dt>Net</dt><dd>{quote.net}</dd></div><div><dt>Tax</dt><dd>{quote.tax}</dd></div><div className="pos-total"><dt>Total · {quote.currency}</dt><dd>{quote.total}</dd></div></dl><label>Tender<select disabled={busy} value={method} onChange={e => setMethod(e.target.value)}><option value="CASH">Cash</option>{reg?.config.cardMode === "EXTERNAL" && <option value="CARD">External card payment</option>}</select></label>{method === "CASH" ? <label>Cash received<Input disabled={busy} required inputMode="decimal" value={received} onChange={e => setReceived(e.target.value)}/></label> : <label>Completed external payment reference<Input disabled={busy} required value={reference} onChange={e => setReference(e.target.value)}/></label>}{reg?.config.fiscalMode === "EXTERNAL" && <label>Fiscal provider receipt reference<Input disabled={busy} required value={fiscal} onChange={e => setFiscal(e.target.value)}/></label>}<Button className="pos-checkout" disabled={busy} onClick={checkout}>{busy ? "Completing…" : checkoutPending ? "Retry same checkout" : `Complete sale · ${quote.currency} ${quote.total}`}</Button><p className="pos-hint">A failed request retains its checkout key for a safe retry. Inventory and Accounting must succeed together.</p></>}
        </section>
      </fieldset>}
      {!data.capabilities.cashier && <p className="pos-empty">Your role can view POS. A cashier grant is required to operate a register.</p>}
    </>}
    {tab === "receipts" && <form className="pos-panel pos-form" onSubmit={e => { e.preventDefault(); void findReceipt(); }}><label>Find an older receipt by full ID<Input required value={receiptLookup} onChange={e => setReceiptLookup(e.target.value)} placeholder="Receipt UUID"/></label><Button variant="outline" disabled={busy}>Find receipt</Button></form>}
    {tab === "receipts" && <section className="pos-panel"><h2>Recent receipts</h2><p>Returns and voids correct the full receipt once, from its original register. The original receipt stays in the audit trail.</p><div className="pos-table-wrap"><table><thead><tr>{["Receipt", "Type", "Amount", "Accounting", "Action"].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{data.receipts.map(r => <tr key={r.id}><td><button className="pos-link" onClick={() => setReceipt(r)}>{r.id.slice(0, 8)}</button><small>{new Date(r.createdAt).toLocaleString()}</small></td><td>{r.kind}{r.originalId && <small>Original {r.originalId.slice(0, 8)}</small>}</td><td>{r.currency} {r.total}</td><td>Posted <small>{r.entryId.slice(0, 8)}</small></td><td>{data.capabilities.manager && r.kind === "SALE" && !data.receipts.some(other => other.originalId === r.id) && <Button variant="outline" disabled={busy || !active} onClick={() => { setCorrection(r); setCorrectionReason(""); setReference(""); setFiscal(""); }}>Return / void</Button>}</td></tr>)}</tbody></table></div>{!data.receipts.length && <p className="pos-empty">No receipts yet.</p>}</section>}
    {tab === "shifts" && <section className="pos-panel"><h2>Cash shifts</h2><p>Expected cash includes opening float, net cash sales and cash refunds. Explain a discrepancy before closing.</p><div className="pos-shifts">{data.shifts.map(s => <article className="pos-shift" key={s.id}><header><strong>{data.registers.find(r => r.id === s.registerId)?.name}</strong><span>{s.status}</span></header><p>Shift {s.id.slice(0, 8)}</p><dl className="pos-totals"><div><dt>Opening</dt><dd>{s.openingCash}</dd></div>{s.status !== "OPEN" && <><div><dt>Expected</dt><dd>{s.expectedCash}</dd></div><div><dt>Counted</dt><dd>{s.countedCash}</dd></div><div><dt>Variance</dt><dd>{s.variance}</dd></div></>}</dl>{s.closeNote && <p>Cashier: {s.closeNote}</p>}{s.reconcileNote && <p>Manager: {s.reconcileNote}</p>}
          {s.status === "OPEN" && s.cashierId === data.currentUserId && data.capabilities.cashier && <form onSubmit={e => { e.preventDefault(); void run({ action: "close", shiftId: s.id, countedCash: counts[s.id] ?? "", note: notes[s.id] ?? "" }, "Shift closed. A manager can now reconcile it."); }}><label>Counted cash<Input required inputMode="decimal" value={counts[s.id] ?? ""} onChange={e => setCounts({ ...counts, [s.id]: e.target.value })}/></label><label>Closing explanation<Input value={notes[s.id] ?? ""} onChange={e => setNotes({ ...notes, [s.id]: e.target.value })}/></label><Button variant="outline" disabled={busy}>Close shift</Button></form>}
          {s.status === "CLOSED" && data.capabilities.manager && <form onSubmit={e => { e.preventDefault(); void run({ action: "reconcile", shiftId: s.id, note: notes[s.id] ?? "" }, "Shift reconciled. Any variance was posted to Accounting."); }}><label>Manager reconciliation note<Input required minLength={3} value={notes[s.id] ?? ""} onChange={e => setNotes({ ...notes, [s.id]: e.target.value })}/></label><Button disabled={busy}>Reconcile shift</Button></form>}
        </article>)}</div>{!data.shifts.length && <p className="pos-empty">No shifts recorded.</p>}</section>}
    {tab === "registers" && data.capabilities.manager && <section className="pos-panel"><h2>Register setup</h2><p>Configure a branch warehouse and company posting accounts. Existing register settings remain fixed for receipt auditability.</p><form className="pos-config" onSubmit={e => { e.preventDefault(); void run({ action: "register", ...config }, "Register created."); }}><label>Register name<Input required minLength={2} value={config.name} onChange={e => setConfig({ ...config, name: e.target.value })}/></label><Choice label="Warehouse" options={data.warehouses} value={config.warehouseId} onChange={v => setConfig({ ...config, warehouseId: v })}/><Choice label="Journal" options={data.journals} value={config.journalId} onChange={v => setConfig({ ...config, journalId: v })}/>{accountFields.map(([key, label]) => <Choice key={key} label={label} options={data.accounts} value={config[key]} onChange={v => setConfig({ ...config, [key]: v })}/>)}{[["cardMode", "Card processing"], ["fiscalMode", "Fiscal receipt provider"]].map(([key, label]) => <label key={key}>{label}<select value={config[key]} onChange={e => setConfig({ ...config, [key]: e.target.value })}><option value="DISABLED">Disabled</option><option value="EXTERNAL">External provider reference required</option></select></label>)}<Button disabled={busy}>Create register</Button></form><p className="pos-hint">External mode records provider references. Live processing is configured separately; never enter card numbers or security codes.</p><ul>{data.registers.map(r => <li key={r.id}>{r.name} · {r.currency} · Cards: {r.config.cardMode} · Fiscal: {r.config.fiscalMode}</li>)}</ul></section>}
    {receipt && <div className="pos-dialog-backdrop"><section role="dialog" aria-modal="true" aria-labelledby="pos-receipt-title" className="pos-dialog pos-receipt"><h2 id="pos-receipt-title">{receipt.kind} receipt</h2><p>{receipt.id}</p><p>{new Date(receipt.createdAt).toLocaleString()}</p>{receipt.originalId && <p>Corrects {receipt.originalId}</p>}<hr/>{receipt.lines.map(l => <div className="pos-receipt-line" key={l.productId}><strong>{l.name}</strong><span>{l.quantity} × {l.unitPrice}</span><span>{l.total}</span>{l.discount !== "0" && <small>Discount {l.discount}</small>}</div>)}<dl className="pos-totals"><div><dt>Net</dt><dd>{receipt.net}</dd></div><div><dt>Tax</dt><dd>{receipt.tax}</dd></div><div className="pos-total"><dt>Total {receipt.currency}</dt><dd>{receipt.total}</dd></div><div><dt>Cash</dt><dd>{receipt.cash}</dd></div><div><dt>Card</dt><dd>{receipt.card}</dd></div><div><dt>Change</dt><dd>{receipt.change}</dd></div></dl>{receipt.reason && <p>Reason: {receipt.reason}</p>}<p>{receipt.fiscalReference ? `Fiscal reference: ${receipt.fiscalReference}` : "Nonfiscal receipt · No fiscal provider was used"}</p><small>Accounting entry {receipt.entryId}</small><div className="pos-dialog-actions"><Button onClick={() => window.print()}>Print receipt</Button><Button variant="outline" onClick={() => setReceipt(null)}>Close receipt</Button></div></section></div>}
    {correction && <div className="pos-dialog-backdrop"><form role="dialog" aria-modal="true" aria-labelledby="pos-correction-title" className="pos-dialog" onSubmit={e => { e.preventDefault(); void run({ action: correctionKind, shiftId: active?.id, ticketId: correction.id, requestKey: correctionKey.current ??= crypto.randomUUID(), reason: correctionReason, ...(reference ? { cardRefundReference: reference } : {}), ...(fiscal ? { fiscalReference: fiscal } : {}) }, "Correction completed and posted.", result => { setCorrection(null); setReceipt(result); correctionKey.current = null; }); }}><h2 id="pos-correction-title">Correct receipt {correction.id.slice(0, 8)}</h2><p>Refund the original tenders: {correction.currency} {correction.total}. This restores all quantities and reverses the sale.</p><label>Correction<select value={correctionKind} onChange={e => { setCorrectionKind(e.target.value); correctionKey.current = null; }}><option value="return">Return / refund</option><option value="void">Void completed sale</option></select></label><label>Reason<Input required minLength={3} value={correctionReason} onChange={e => { setCorrectionReason(e.target.value); correctionKey.current = null; }}/></label>{correction.tenders.some(t => t.method === "CARD") && <label>Completed external card refund reference<Input required value={reference} onChange={e => { setReference(e.target.value); correctionKey.current = null; }}/></label>}{reg?.config.fiscalMode === "EXTERNAL" && <label>Fiscal correction reference<Input required value={fiscal} onChange={e => { setFiscal(e.target.value); correctionKey.current = null; }}/></label>}<div className="pos-dialog-actions"><Button disabled={busy || !active}>Issue {correctionKind}</Button><Button variant="outline" disabled={busy} onClick={() => { setCorrection(null); correctionKey.current = null; }}>Cancel</Button></div>{error && <p role="alert" className="pos-error">{error}</p>}</form></div>}
  </main>;
}
