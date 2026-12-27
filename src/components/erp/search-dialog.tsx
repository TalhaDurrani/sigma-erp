"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";
import type { NavItem } from "@/lib/navigation";
import { NavigationIcon } from "@/components/erp/navigation-icons";

type Result = { id: string; title: string; subtitle: string; href: string; icon: string };
export function SearchDialog({ items, navigate, scopeKey, recordSearch = true }: { items: NavItem[]; navigate: (href: string) => boolean; scopeKey: string; recordSearch?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(""), [records, setRecords] = useState<Result[]>([]), [error, setError] = useState("");
  const [active, setActive] = useState(0), [loading, setLoading] = useState(false);
  const queryText = query.trim();
  const pages: Result[] = items.filter(item => `${item.label} ${item.group} ${item.description}`.toLowerCase().includes(queryText.toLowerCase())).map(item => ({ id: item.id, title: item.label, subtitle: `${item.group} · ${item.description}`, href: item.href, icon: item.icon }));
  const results = [...pages, ...records];
  const selectedIndex = Math.min(active, Math.max(0, results.length - 1));
  function open() {
    if (document.querySelector("dialog[open]")) return;
    setQuery(""); setRecords([]); setError(""); setActive(0);
    dialog.current?.showModal(); input.current?.focus();
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); if (dialog.current?.open) dialog.current.close(); else open(); }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setRecords([]); setError("");
      if (!recordSearch || queryText.length < 2) { setLoading(false); return; }
      setLoading(true);
      try {
        const response = await fetch(`/api/tenant/workspace/search?q=${encodeURIComponent(queryText)}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Record search is unavailable. You can still open the pages below.");
        const data = await response.json();
        if (!controller.signal.aborted) setRecords(data.results.map((r: { id: string; title: string; subtitle: string; href: string; kind: string }) => ({ ...r, id: `${r.kind}:${r.id}`, icon: r.kind === "employee" ? "people" : r.kind === "expense" ? "receipt" : "journal" })));
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Search unavailable"); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [queryText, scopeKey, recordSearch]);
  function select(result: Result) { if (navigate(result.href)) dialog.current?.close(); }
  return <>
    <button className="erp-search-trigger" onClick={open} aria-label={recordSearch ? "Search anything… Ctrl K — modules and records" : "Search anything… Ctrl K — pages"}><Search size={17} aria-hidden="true"/><span>Search anything…</span><kbd>Ctrl K</kbd></button>
    <dialog ref={dialog} className="erp-search-dialog" aria-labelledby="erp-search-title" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="erp-search-box"><Search size={20} aria-hidden="true"/><label className="sr-only" id="erp-search-title" htmlFor="erp-global-query">Search modules and records</label><input ref={input} id="erp-global-query" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="erp-search-results" aria-activedescendant={results.length ? `erp-result-${selectedIndex}` : undefined} placeholder="Find a page, employee, journal or expense…" value={query} maxLength={80} autoComplete="off" onChange={e => { setQuery(e.target.value); setActive(0); setRecords([]); }} onKeyDown={e => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive(old => Math.max(0, Math.min(results.length - 1, old + (e.key === "ArrowDown" ? 1 : -1)))); }
        if (e.key === "Enter" && results[selectedIndex]) { e.preventDefault(); select(results[selectedIndex]); }
      }}/><button className="erp-icon-button" onClick={() => dialog.current?.close()} aria-label="Close search"><X size={18}/></button></div>
      <div className="erp-search-results" id="erp-search-results" role="listbox" aria-label="Search results">{results.map((result, index) => <button key={result.id} id={`erp-result-${index}`} role="option" aria-selected={selectedIndex === index} className="erp-search-result" onMouseMove={() => setActive(index)} onClick={() => select(result)}><NavigationIcon name={result.icon}/><span><strong>{result.title}</strong><small>{result.subtitle}</small></span><ArrowUpRight size={16} aria-hidden="true"/></button>)}{!results.length && <p className="erp-empty">{loading ? "Searching…" : "No matching pages or accessible records."}</p>}</div>
      <footer className="erp-search-footer"><span role="status">{error || (loading ? "Searching your current workspace…" : recordSearch && queryText.length < 2 ? "Type at least 2 characters to search records" : `${results.length} results in this workspace`)}</span><span>↑ ↓ navigate · Enter open · Esc close</span></footer>
    </dialog>
  </>;
}
