"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

type RecordDetail = { title: string; subtitle: string; fields: { label: string; value: string }[]; lines?: { label: string; value: string }[] };
export function RecordDrawer({ scopeKey }: { scopeKey: string }) {
  const params = useSearchParams(), pathname = usePathname(), router = useRouter(), dialog = useRef<HTMLDialogElement>(null);
  const kind = params.get("record"), id = params.get("recordId");
  const [result, setResult] = useState<{ key: string; record?: RecordDetail; error?: string } | null>(null);
  const key = `${scopeKey}:${kind}:${id}`;
  const detail = result?.key === key ? result : null;
  function close() { const next = new URLSearchParams(params.toString()); next.delete("record"); next.delete("recordId"); router.replace(pathname + (next.size ? `?${next}` : ""), { scroll: false }); }
  useEffect(() => {
    if (!kind || !id) { dialog.current?.close(); return; }
    dialog.current?.showModal();
    const controller = new AbortController();
    void fetch(`/api/tenant/workspace/records?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`, { signal: controller.signal, cache: "no-store" }).then(async r => { const body = await r.json(); if (!r.ok) throw new Error(body.error ?? "Record unavailable"); if (!controller.signal.aborted) setResult({ key, record: body }); }).catch(e => { if (!controller.signal.aborted) setResult({ key, error: e.message }); });
    return () => controller.abort();
  }, [kind, id, key]);
  return <dialog ref={dialog} className="erp-record-drawer" aria-labelledby="erp-record-title" onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="erp-record-content"><header><p className="erp-eyebrow">Workspace record</p><button className="erp-icon-button" aria-label="Close record details" onClick={close}><X size={20}/></button><h2 id="erp-record-title">{detail?.record?.title ?? "Record details"}</h2><p>{detail?.record?.subtitle ?? ""}</p></header>{detail?.error ? <p role="alert" className="erp-error">{detail.error}</p> : !detail?.record ? <p role="status">Loading record…</p> : <><dl className="erp-record-fields">{detail.record.fields.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>{detail.record.lines?.length ? <section><h3>Details</h3><ul className="erp-record-lines">{detail.record.lines.map((line, i) => <li key={i}><span>{line.label}</span><strong>{line.value}</strong></li>)}</ul></section> : null}</>}<button className="erp-secondary-button" onClick={close}>Back to {kind === "employee" ? "People" : kind === "journal" ? "Accounting" : "Expenses"}</button></div></dialog>;
}
