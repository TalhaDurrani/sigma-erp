"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Building2, LogOut } from "lucide-react";

export default function SuperAdminSidebar() {
  const pathname = usePathname();

  if (pathname === "/superadmin/login") {
    return null;
  }

  return (
    <aside className="w-64 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col">
      <div className="h-16 flex items-center px-6 border-b border-zinc-200 dark:border-zinc-800">
        <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 to-purple-600">
          Sigma Master
        </span>
      </div>

      <nav className="flex-1 px-4 py-6 space-y-2">
        <Link
          href="/superadmin/dashboard"
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-50 transition-colors"
        >
          <LayoutDashboard className="w-5 h-5 text-indigo-500" />
          Dashboard
        </Link>
        <Link
          href="/superadmin/organizations"
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-50 transition-colors"
        >
          <Building2 className="w-5 h-5 text-purple-500" />
          Organizations
        </Link>
      </nav>

      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
        <form action={async () => {
          "use server";
          const { cookies } = await import("next/headers");
          const { COOKIE_NAME } = await import("@/lib/auth/session");
          const { redirect } = await import("next/navigation");
          const cookieStore = await cookies();
          cookieStore.delete(COOKIE_NAME);
          redirect("/superadmin/login");
        }}>
          <button className="flex w-full items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 transition-colors">
            <LogOut className="w-5 h-5" />
            Sign Out
          </button>
        </form>
      </div>
    </aside>
  );
}
