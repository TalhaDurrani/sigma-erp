"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ShieldCheck, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SearchDialog } from "@/components/erp/search-dialog";
import { NavigationIcon } from "@/components/erp/navigation-icons";
import type { NavItem } from "@/lib/navigation";

const ITEMS: NavItem[] = [
  { id: "platform-dashboard", label: "Platform overview", href: "/superadmin/dashboard", group: "Workspace", icon: "dashboard", description: "Organization activity and platform metrics" },
  { id: "platform-organizations", label: "Organizations", href: "/superadmin/organizations", group: "Administration", icon: "company", description: "Tenant organizations, subscriptions and provisioning" },
];
export function SuperAdminShell({ children, signOutAction, adminId, name }: { children: React.ReactNode; signOutAction: () => Promise<void>; adminId: string; name: string }) {
  const pathname = usePathname();
  if (pathname === "/superadmin/login") return children;
  return <PlatformFrame pathname={pathname} signOutAction={signOutAction} adminId={adminId} name={name}>{children}</PlatformFrame>;
}
function PlatformFrame({ children, signOutAction, adminId, name, pathname }: { children: React.ReactNode; signOutAction: () => Promise<void>; adminId: string; name: string; pathname: string }) {
  const router = useRouter(), drawer = useRef<HTMLDialogElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const key = `sigma.platform.navigation.v1:${adminId}`;
  useEffect(() => { const timer = setTimeout(() => { try { setCollapsed(localStorage.getItem(key) === "collapsed"); } catch { /* Storage is optional. */ } }, 0); return () => clearTimeout(timer); }, [key]);
  function toggle() { const next = !collapsed; setCollapsed(next); try { localStorage.setItem(key, next ? "collapsed" : "expanded"); } catch { /* Storage is optional. */ } }
  function navigate(href: string) { drawer.current?.close(); router.push(href); return true; }
  const info = ITEMS.find(i => i.href === pathname) ?? ITEMS[0];
  function nav(mobile: boolean) {
    return <><div className="erp-sidebar-brand"><Link href="/superadmin/dashboard"><span className="erp-brand-mark">Σ</span><span className="erp-brand-copy"><strong>Sigma<span>Master</span></strong><small>Platform administration</small></span></Link><button className="erp-icon-button erp-collapse-control" aria-label={mobile ? "Close navigation" : collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => mobile ? drawer.current?.close() : toggle()}>{mobile ? <X size={19}/> : collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button></div><nav className="erp-sidebar-nav" aria-label={mobile ? "Mobile platform navigation" : "Platform navigation"}><p className="erp-nav-caption">Platform</p>{ITEMS.map(item => <Link key={item.id} href={item.href} className={`erp-nav-link ${pathname === item.href ? "is-active" : ""}`} aria-current={pathname === item.href ? "page" : undefined} title={collapsed && !mobile ? item.label : undefined} onClick={() => drawer.current?.close()}><NavigationIcon name={item.icon}/><span>{item.label}</span></Link>)}</nav><div className="erp-sidebar-footer"><div className="erp-user-avatar"><ShieldCheck size={16}/></div><div className="erp-user-copy"><strong>{name}</strong><small>SuperAdmin</small></div><form action={signOutAction}><button className="erp-icon-button" title="Sign out" aria-label="Sign out"><LogOut size={17}/></button></form></div></>;
  }
  return <div className={`erp-shell ${collapsed ? "erp-sidebar-collapsed" : ""}`}><a href="#erp-platform-content" className="erp-skip-link">Skip to content</a><aside className="erp-sidebar">{nav(false)}</aside><dialog ref={drawer} className="erp-mobile-drawer" aria-label="Platform navigation" onClick={e => { if (e.target === e.currentTarget) drawer.current?.close(); }}>{nav(true)}</dialog><div className="erp-workspace"><header className="erp-topbar"><button className="erp-icon-button erp-mobile-menu" aria-label="Open navigation" onClick={() => drawer.current?.showModal()}><Menu size={21}/></button><div className="erp-workspace-trigger"><ShieldCheck size={17}/><span><strong>Platform administration</strong><small>SuperAdmin workspace</small></span></div><div className="erp-topbar-right"><SearchDialog items={ITEMS} navigate={navigate} scopeKey={adminId} recordSearch={false}/><span className="erp-topbar-divider"/><ThemeToggle/></div></header><main id="erp-platform-content" className="erp-main" tabIndex={-1}><div className="erp-page-heading"><nav aria-label="Breadcrumb"><ol><li><Link href="/superadmin/dashboard">Platform</Link></li><li><ChevronRight size={12}/><span aria-current="page">{info.label}</span></li></ol></nav><div className="erp-page-title-row"><div><h1>{info.label}</h1><p>{info.description}</p></div></div></div><div className="erp-page-content">{children}</div></main><footer className="erp-workspace-footer"><span>SIGMA ERP</span><span>PLATFORM ADMINISTRATION</span></footer></div></div>;
}
