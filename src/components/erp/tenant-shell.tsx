"use client";
import { Select } from "@/components/ui/select";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Building2, Check, ChevronDown, ChevronRight, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Star, X } from "lucide-react";
import { navigationBreadcrumbs, routeInfo, type NavItem } from "@/lib/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { NavigationIcon } from "@/components/erp/navigation-icons";
import { SearchDialog } from "@/components/erp/search-dialog";
import { RecordDrawer } from "@/components/erp/record-drawer";
import type { NavigationPreferences, Workspace } from "@/components/erp/types";

const DEFAULT_PREFERENCES: NavigationPreferences = { version: 1, collapsed: false, favorites: [], recent: [] };
function readPreferences(key: string): NavigationPreferences {
  try { const data = JSON.parse(localStorage.getItem(key) ?? "null"); return data?.version === 1 && typeof data.collapsed === "boolean" && Array.isArray(data.favorites) && Array.isArray(data.recent) ? { version: 1, collapsed: data.collapsed, favorites: data.favorites.filter((s: unknown) => typeof s === "string").slice(0, 8), recent: data.recent.filter((s: unknown) => typeof s === "string").slice(0, 5) } : DEFAULT_PREFERENCES; } catch { return DEFAULT_PREFERENCES; }
}
function serializeForm(form: HTMLFormElement) {
  return JSON.stringify(Array.from(form.elements).filter((el): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement).filter(el => !(el instanceof HTMLInputElement) || !["hidden", "submit", "button"].includes(el.type)).map(el => el instanceof HTMLInputElement && ["checkbox", "radio"].includes(el.type) ? el.checked : el.value));
}

export function TenantShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/login") return children;
  return <AuthenticatedShell pathname={pathname}>{children}</AuthenticatedShell>;
}

function AuthenticatedShell({ children, pathname }: { children: React.ReactNode; pathname: string }) {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<Workspace | null>(null), [error, setError] = useState("");
  const [preferences, setPreferences] = useState<{ key: string; value: NavigationPreferences }>({ key: "", value: DEFAULT_PREFERENCES });
  const [groupState, setGroupState] = useState<{ path: string; open: string | null }>({ path: "", open: null });
  const [sectionState, setSectionState] = useState<{ path: string; open: boolean }>({ path: "", open: false });
  const drawer = useRef<HTMLDialogElement>(null), contextDialog = useRef<HTMLDialogElement>(null), content = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  const [selection, setSelection] = useState({ companyId: "", branchId: "", bookId: "" }), [switching, setSwitching] = useState(false), [switchError, setSwitchError] = useState("");
  const info = routeInfo(pathname), activeGroup = info?.group ?? "Workspace";
  const expandedGroup = groupState.path === pathname ? groupState.open : activeGroup;
  const expandedSection = sectionState.path === pathname ? sectionState.open : (pathname.startsWith("/accounting") || pathname.startsWith("/hr"));
  const preferenceKey = workspace ? `sigma.navigation.v1:${workspace.organization.id}:${workspace.user.id}:${workspace.companyId}` : "";
  const prefs = preferences.key === preferenceKey ? preferences.value : DEFAULT_PREFERENCES;
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/tenant/workspace", { cache: "no-store", signal });
    if (response.status === 401) { window.location.assign("/login"); return; }
    const data = await response.json();
    if (!response.ok) { setWorkspace(null); throw new Error(data.error ?? "Workspace unavailable"); }
    setWorkspace(data); setError("");
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => void load(controller.signal).catch(e => { if (!controller.signal.aborted) setError(e.message); }), 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [pathname, load]);
  useEffect(() => {
    const timer = setTimeout(() => { if (preferenceKey) setPreferences({ key: preferenceKey, value: readPreferences(preferenceKey) }); }, 0);
    return () => clearTimeout(timer);
  }, [preferenceKey]);
  useEffect(() => {
    function refresh() { void load().catch(e => setError(e.message)); }
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);
  useEffect(() => {
    const forms = new Map<HTMLFormElement, string>();
    function check() { dirty.current = [...forms].some(([form, initial]) => form.isConnected && serializeForm(form) !== initial); }
    function focus(event: FocusEvent) {
      const form = (event.target as HTMLElement)?.closest("form");
      if (form && content.current?.contains(form) && !forms.has(form)) forms.set(form, serializeForm(form));
    }
    const node = content.current;
    node?.addEventListener("focusin", focus); node?.addEventListener("input", check); node?.addEventListener("change", check);
    const observer = new MutationObserver(check);
    if (node) observer.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ["value", "checked"] });
    function unload(event: BeforeUnloadEvent) { if (dirty.current) { event.preventDefault(); event.returnValue = ""; } }
    window.addEventListener("beforeunload", unload);
    return () => { observer.disconnect(); node?.removeEventListener("focusin", focus); node?.removeEventListener("input", check); node?.removeEventListener("change", check); window.removeEventListener("beforeunload", unload); dirty.current = false; };
  }, [pathname, workspace?.companyId]);
  function updatePreferences(value: NavigationPreferences) {
    setPreferences({ key: preferenceKey, value });
    try { localStorage.setItem(preferenceKey, JSON.stringify(value)); } catch { /* Navigation remains usable when storage is disabled. */ }
  }
  function navigate(href: string) {
    if (dirty.current && !window.confirm("Leave this page and discard unsaved form changes?")) return false;
    dirty.current = false; drawer.current?.close();
    const destination = new URL(href, window.location.origin);
    if (destination.origin !== window.location.origin) return false;
    const item = workspace?.navigation.find(n => n.href === destination.pathname);
    if (item) updatePreferences({ ...prefs, recent: [item.id, ...prefs.recent.filter(id => id !== item.id)].slice(0, 5) });
    router.push(destination.pathname + destination.search + destination.hash);
    return true;
  }
  function navLink(event: React.MouseEvent<HTMLAnchorElement>, href: string) { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); navigate(href); } }
  function openContext() { if (!workspace) return; setSelection({ companyId: workspace.companyId, branchId: workspace.branchId, bookId: workspace.bookId ?? "" }); setSwitchError(""); contextDialog.current?.showModal(); }
  async function switchWorkspace(event: React.FormEvent) {
    event.preventDefault();
    if (dirty.current && !window.confirm("Switch workspace and discard unsaved form changes?")) return;
    setSwitching(true); setSwitchError("");
    try {
      const response = await fetch("/api/tenant/workspace/context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...selection, bookId: selection.bookId || undefined }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Unable to switch workspace");
      const updated = await fetch("/api/tenant/workspace", { cache: "no-store" });
      if (!updated.ok) throw new Error("Workspace changed. Reload to refresh access.");
      const next: Workspace = await updated.json();
      dirty.current = false;
      // A fresh document drops record IDs, component state and old workspace caches.
      window.location.assign(next.navigation.some(n => n.href === pathname) ? pathname : "/dashboard");
    } catch (e) { setSwitchError(e instanceof Error ? e.message : "Workspace switch failed"); setSwitching(false); }
  }
  async function signOut() {
    if (dirty.current && !window.confirm("Sign out and discard unsaved form changes?")) return;
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) { setError("Unable to sign out. Please try again."); return; }
    dirty.current = false; window.location.assign("/login");
  }
  if (!workspace) return <div className="erp-shell-loading"><div className="erp-brand-mark">Σ</div><h1>{error ? "Workspace unavailable" : "Opening your workspace"}</h1><p role={error ? "alert" : "status"}>{error || "Loading your companies and authorized navigation…"}</p>{error && <div className="erp-inline-actions"><button className="erp-secondary-button" onClick={() => void load().catch(e => setError(e.message))}>Try again</button><button className="erp-secondary-button" onClick={() => void signOut()}>Sign out</button></div>}</div>;
  const company = workspace.companies.find(c => c.id === workspace.companyId), branch = company?.branches.find(b => b.id === workspace.branchId), book = company?.books.find(b => b.id === workspace.bookId);
  const groups = [...new Set(workspace.navigation.map(n => n.group))];
  const favorites = prefs.favorites.flatMap(id => workspace.navigation.filter(n => n.id === id));
  const recent = prefs.recent.flatMap(id => workspace.navigation.filter(n => n.id === id && n.href !== pathname)).slice(0, 3);
  const breadcrumbs = navigationBreadcrumbs(pathname, workspace.navigation);
  const allowedPage = !info || workspace.navigation.some(n => n.id === info.id);
  const contextLabel = `${company?.name} ${branch?.name}${pathname.startsWith("/accounting") && book ? ` · ${book.name}` : ""}`;
  const chosen = workspace.companies.find(c => c.id === selection.companyId);
  const scopeKey = `${workspace.organization.id}:${workspace.user.id}:${workspace.companyId}:${workspace.branchId}:${workspace.bookId}`;
  function itemLink(item: NavItem, compact = false) {
    const active = info?.id === item.id;
    return <Link key={item.id} href={item.href} className={`erp-nav-link ${active ? "is-active" : ""} ${item.parent ? "is-child" : ""}`} aria-current={active ? "page" : undefined} title={compact ? item.label : undefined} onClick={e => navLink(e, item.href)}><NavigationIcon name={item.icon}/><span>{item.label}</span>{active && <span className="erp-active-dot"/>}</Link>;
  }
  function navigation(mobile: boolean) {
    if (!workspace) return null;
    return <><div className="erp-sidebar-brand"><Link href="/dashboard" onClick={e => navLink(e, "/dashboard")} title="Open Sigma ERP overview" aria-label={prefs.collapsed && !mobile ? "Sigma ERP overview" : undefined}><span className="erp-brand-mark" aria-hidden="true">Σ</span><span className="erp-brand-copy"><strong>Sigma<span>ERP</span></strong><small>{workspace?.organization.name}</small></span></Link>{mobile ? <button className="erp-icon-button" aria-label="Close navigation" onClick={() => drawer.current?.close()}><X size={20}/></button> : <button className="erp-icon-button erp-collapse-control" aria-label={prefs.collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => updatePreferences({ ...prefs, collapsed: !prefs.collapsed })}>{prefs.collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button>}</div>
      <nav aria-label={mobile ? "Mobile application navigation" : "Application navigation"} className="erp-sidebar-nav">{favorites.length > 0 && <section className="erp-nav-section erp-favorites"><p className="erp-nav-caption">Pinned</p>{favorites.map(item => itemLink(item, !mobile && prefs.collapsed))}</section>}{groups.map(group => {
        const groupItems = workspace?.navigation.filter(n => n.group === group) ?? [], expanded = group === "Workspace" || expandedGroup === group;
        const groupId = `erp-${mobile ? "mobile" : "desktop"}-${group.toLowerCase()}`;
        return <section className="erp-nav-section" key={group}>{group === "Workspace" ? <p className="erp-nav-caption">Workspace</p> : <button className="erp-nav-group" aria-expanded={expanded} aria-controls={groupId} title={prefs.collapsed && !mobile ? group : undefined} onClick={() => { if (prefs.collapsed && !mobile) updatePreferences({ ...prefs, collapsed: false }); setGroupState({ path: pathname, open: expanded ? null : group }); }}><span>{group}</span><ChevronDown size={14} className={expanded ? "is-expanded" : ""}/></button>}<div id={groupId} hidden={!expanded && !(prefs.collapsed && !mobile)}>{groupItems.filter(n => !n.parent).map(item => <div key={item.id} className="erp-nav-parent"><div className="erp-nav-parent-row">{itemLink(item, !mobile && prefs.collapsed)}{groupItems.some(n => n.parent === item.id) && <button className="erp-nav-expand" title={`Expand ${item.label}`} aria-label={`Expand ${item.label}`} aria-expanded={expandedSection} onClick={() => { if (prefs.collapsed && !mobile) updatePreferences({ ...prefs, collapsed: false }); setSectionState({ path: pathname, open: !expandedSection }); }}>{expandedSection ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</button>}</div>{expandedSection && <div className="erp-nav-children">{groupItems.filter(n => n.parent === item.id).map(n => itemLink(n, !mobile && prefs.collapsed))}</div>}</div>)}</div></section>;
      })}{recent.length > 0 && <section className="erp-nav-section erp-recent"><p className="erp-nav-caption">Recent</p>{recent.map(item => itemLink(item, !mobile && prefs.collapsed))}</section>}</nav>
      <div className="erp-sidebar-footer"><div className="erp-user-avatar">{workspace.user.name.slice(0, 2).toUpperCase()}</div><div className="erp-user-copy"><strong>{workspace.user.name}</strong><small>{workspace.user.role}</small></div><button className="erp-icon-button" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}><LogOut size={17}/></button></div></>;
  }
  return <div className={`erp-shell ${prefs.collapsed ? "erp-sidebar-collapsed" : ""}`}>
    <a className="erp-skip-link" href="#erp-main-content">Skip to content</a>
    <aside className="erp-sidebar">{navigation(false)}</aside>
    <dialog ref={drawer} className="erp-mobile-drawer" aria-label="Application navigation" onClick={e => { if (e.target === e.currentTarget) drawer.current?.close(); }}>{navigation(true)}</dialog>
    <div className="erp-workspace"><header className="erp-topbar"><button className="erp-icon-button erp-mobile-menu" aria-label="Open navigation" onClick={() => drawer.current?.showModal()}><Menu size={21}/></button><button className="erp-workspace-trigger" onClick={openContext} aria-label={`Switch workspace: ${contextLabel}`}><Building2 size={17} aria-hidden="true"/><span><strong>{company?.name}</strong>{" "}<small>{branch?.name}{pathname.startsWith("/accounting") && book ? ` · ${book.name}` : ""}</small></span><ChevronDown size={14}/></button><div className="erp-topbar-right"><SearchDialog items={workspace.navigation} navigate={navigate} scopeKey={scopeKey}/><span className="erp-topbar-divider"/><ThemeToggle/></div></header>
      <main id="erp-main-content" className="erp-main" tabIndex={-1}><div className="erp-page-heading"><nav aria-label="Breadcrumb"><ol>{breadcrumbs.map((crumb, index) => <li key={`${index}-${crumb.label}`}>{index > 0 && <ChevronRight size={12} aria-hidden="true"/>}{crumb.href && index < breadcrumbs.length - 1 ? <Link href={crumb.href} onClick={e => navLink(e, crumb.href!)}>{crumb.label}</Link> : <span aria-current={index === breadcrumbs.length - 1 ? "page" : undefined}>{crumb.label}</span>}</li>)}</ol></nav><div className="erp-page-title-row"><div><h1>{info?.label ?? "Workspace"}</h1><p>{info?.description ?? "Your company workspace"}</p></div><div className="erp-heading-actions">{info?.parent && <button className="erp-icon-button erp-parent-back" aria-label="Go to parent section" onClick={() => { const parent = workspace.navigation.find(n => n.id === info.parent); navigate(parent?.href ?? "/dashboard"); }}><ArrowLeft size={18}/></button>}{info && <button className={`erp-icon-button ${prefs.favorites.includes(info.id) ? "is-pinned" : ""}`} aria-label={prefs.favorites.includes(info.id) ? "Unpin current page" : "Pin current page"} aria-pressed={prefs.favorites.includes(info.id)} onClick={() => updatePreferences({ ...prefs, favorites: prefs.favorites.includes(info.id) ? prefs.favorites.filter(id => id !== info.id) : [...prefs.favorites.slice(-7), info.id] })}><Star size={18} fill={prefs.favorites.includes(info.id) ? "currentColor" : "none"}/></button>}</div></div></div>
        {error && <p className="erp-error" role="alert">{error}</p>}{allowedPage ? <div ref={content} className="erp-page-content" key={scopeKey}>{children}</div> : <div className="erp-empty"><h2>This page is not available for your role</h2><p>Choose an authorized page from the sidebar.</p><button className="erp-secondary-button" onClick={() => navigate("/dashboard")}>Return to overview <ArrowUpRight size={15}/></button></div>}
      </main><footer className="erp-workspace-footer"><span>SIGMA ERP</span><span>{company?.code} / {company?.functionalCurrency} <Check size={11} aria-hidden="true"/></span></footer>
    </div>
    <dialog ref={contextDialog} className="erp-context-dialog" aria-labelledby="erp-context-title"><form onSubmit={switchWorkspace}><div className="erp-dialog-title"><div><p className="erp-eyebrow">Your workspace</p><h2 id="erp-context-title">Switch company & branch</h2></div><button type="button" className="erp-icon-button" aria-label="Close workspace selector" disabled={switching} onClick={() => contextDialog.current?.close()}><X size={20}/></button></div><p>Records and search results follow the selected workspace.</p>{switchError && <p role="alert" className="erp-error">{switchError}</p>}<label>Company<Select required value={selection.companyId} onChange={e => { const next = workspace.companies.find(c => c.id === e.target.value); setSelection({ companyId: e.target.value, branchId: next?.branches[0]?.id ?? "", bookId: next?.books.find(b => b.isPrimary)?.id ?? "" }); }}>{workspace.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></label><label>Branch<Select required value={selection.branchId} onChange={e => setSelection({ ...selection, branchId: e.target.value })}>{chosen?.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></label>{chosen?.books.length ? <label>Accounting book<Select required value={selection.bookId} onChange={e => setSelection({ ...selection, bookId: e.target.value })}>{chosen.books.map(b => <option key={b.id} value={b.id}>{b.name}{b.isPrimary ? " (primary)" : ""}</option>)}</Select></label> : null}<div className="erp-dialog-actions"><button type="button" className="erp-secondary-button" disabled={switching} onClick={() => contextDialog.current?.close()}>Cancel</button><button className="erp-primary-button" disabled={switching}>{switching ? "Switching…" : "Use workspace"}</button></div></form></dialog>
    <Suspense fallback={null}><RecordDrawer scopeKey={scopeKey}/></Suspense>
  </div>;
}
