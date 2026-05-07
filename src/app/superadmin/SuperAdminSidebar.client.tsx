"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ShieldAlert
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const navItems = [
  { href: "/superadmin/dashboard", label: "Dashboard", icon: LayoutDashboard, activeColor: "text-indigo-500" },
  { href: "/superadmin/organizations", label: "Organizations", icon: Building2, activeColor: "text-purple-500" },
];

export default function SuperAdminSidebar({ signOutAction }: { signOutAction: () => Promise<void> }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={`glass-card flex flex-col transition-all duration-300 ${collapsed ? "w-24" : "w-72"}`}>
      <div className="flex h-20 items-center justify-between gap-3 border-b border-[var(--border)] px-6">
        <div className={`flex items-center gap-4 overflow-hidden ${collapsed ? "justify-center w-full" : ""}`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/20">
            <ShieldAlert className="h-5 w-5" />
          </div>
          {!collapsed && (
            <span className="text-xl font-bold whitespace-nowrap bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 to-purple-600">
              Sigma Master
            </span>
          )}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-2">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className={`group mb-6 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
            collapsed ? "justify-center" : "justify-between"
          } text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]`}
        >
          {!collapsed && <span>Collapse Sidebar</span>}
          {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>

        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center gap-4 rounded-xl px-3 py-3 text-sm font-medium transition-all ${
                collapsed ? "justify-center" : "justify-start"
              } ${
                isActive
                  ? "bg-[var(--surface-strong)] text-[var(--foreground)] shadow-sm"
                  : "text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
              }`}
              title={collapsed ? item.label : undefined}
            >
              <Icon
                className={`h-5 w-5 transition-colors duration-200 ${
                  isActive ? item.activeColor : ""
                }`}
              />
              {!collapsed && item.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[var(--border)]">
        <form action={signOutAction}>
          <button
            className={`flex w-full items-center gap-4 rounded-xl px-3 py-3 text-sm font-medium transition-all ${
              collapsed ? "justify-center" : "justify-start"
            } text-[var(--foreground-muted)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400`}
            title={collapsed ? "Sign Out" : undefined}
          >
            <LogOut className="h-5 w-5" />
            {!collapsed && "Sign Out"}
          </button>
        </form>
        <div className={`mt-2 flex ${collapsed ? "justify-center" : "justify-between"} items-center px-3`}>
          {!collapsed && <span className="text-xs font-medium text-[var(--foreground-muted)]">Appearance</span>}
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
