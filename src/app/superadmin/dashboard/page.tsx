import { AlertTriangle, Building2, Clock, Users } from "lucide-react";
import { getCachedDashboardStats } from "@/lib/master-data";

export default async function DashboardPage() {
  const stats = await getCachedDashboardStats();
  const statCards = [
    { title: "Total Organizations", value: stats.total, icon: Building2, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
    { title: "Active Organizations", value: stats.active, icon: Users, color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
    { title: "Suspended", value: stats.suspended, icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
    { title: "Expired Organizations", value: stats.expired, icon: Clock, color: "text-red-500", bg: "bg-red-50 dark:bg-red-900/20" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-[var(--foreground)]">Dashboard</h1>
        <p className="text-[var(--foreground-muted)] mt-2">Overview of platform metrics and recent activity.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.title} className="glass-card overflow-hidden rounded-2xl transition-all hover:bg-[var(--surface-muted)]">
            <div className="p-5">
              <div className="flex items-center">
                <div className={`flex-shrink-0 p-3 rounded-xl ${card.bg}`}>
                  <card.icon className={`w-5 h-5 ${card.color}`} />
                </div>
                <div className="ml-4 w-0 flex-1">
                  <dt className="text-xs font-semibold text-[var(--foreground-muted)] uppercase tracking-wider truncate">{card.title}</dt>
                  <dd className="text-2xl font-bold text-[var(--foreground)] mt-0.5">{card.value}</dd>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--surface-muted)]">
          <h3 className="text-sm font-bold text-[var(--foreground)]">Recent Organizations</h3>
        </div>
        <ul className="divide-y divide-[var(--border)]">
          {stats.recentOrgs.length === 0 ? (
            <li className="px-6 py-8 text-center text-[var(--foreground-muted)] text-sm">No organizations found.</li>
          ) : (
            stats.recentOrgs.map((org) => (
              <li key={org.id} className="px-6 py-4 flex items-center justify-between hover:bg-[var(--surface-muted)] transition-all group">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-xl bg-[var(--surface-strong)] border border-[var(--border)] flex items-center justify-center font-bold text-[rgb(var(--accent))]">
                    {org.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-bold text-[var(--foreground)]">{org.name}</p>
                    <p className="text-[10px] text-[var(--foreground-muted)] font-medium mt-0.5 uppercase tracking-wider">{org.subdomain}.sigma-erp.com</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest border border-white/5 ${
                    org.status === "ACTIVE"
                      ? "bg-[rgba(var(--success),0.1)] text-[rgb(var(--success))]"
                      : org.status === "SUSPENDED"
                        ? "bg-[rgba(var(--warning),0.1)] text-[rgb(var(--warning))]"
                        : "bg-[rgba(var(--danger),0.1)] text-[rgb(var(--danger))]"
                  }`}>
                    {org.status}
                  </span>
                  <span className="text-[9px] font-bold text-[var(--foreground-muted)] uppercase tracking-tight">
                    Joined {new Date(org.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
