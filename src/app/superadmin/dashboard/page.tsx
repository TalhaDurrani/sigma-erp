"use client";

import { useEffect, useState } from "react";
import { Users, Building2, AlertTriangle, Clock } from "lucide-react";

export default function DashboardPage() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    fetch("/api/superadmin/stats")
      .then((res) => res.json())
      .then(setStats);
  }, []);

  if (!stats) return <div className="animate-pulse flex space-x-4"><div className="flex-1 space-y-6 py-1"><div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-1/4"></div><div className="grid grid-cols-4 gap-4"><div className="h-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div><div className="h-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div><div className="h-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div><div className="h-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div></div></div></div>;

  const statCards = [
    { title: "Total Organizations", value: stats.total, icon: Building2, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
    { title: "Active Organizations", value: stats.active, icon: Users, color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
    { title: "Suspended", value: stats.suspended, icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
    { title: "Expired Subscriptions", value: stats.expired, icon: Clock, color: "text-red-500", bg: "bg-red-50 dark:bg-red-900/20" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Dashboard</h1>
        <p className="text-zinc-500 mt-2">Overview of platform metrics and recent activity.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.title} className="bg-white dark:bg-zinc-900 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm transition-all hover:shadow-md">
            <div className="p-6">
              <div className="flex items-center">
                <div className={`flex-shrink-0 p-3 rounded-lg ${card.bg}`}>
                  <card.icon className={`w-6 h-6 ${card.color}`} />
                </div>
                <div className="ml-4 w-0 flex-1">
                  <dt className="text-sm font-medium text-zinc-500 dark:text-zinc-400 truncate">{card.title}</dt>
                  <dd className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1">{card.value}</dd>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-zinc-900 shadow-sm rounded-xl border border-zinc-200 dark:border-zinc-800">
        <div className="px-6 py-5 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Recent Organizations</h3>
        </div>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {stats.recentOrgs.length === 0 ? (
            <li className="px-6 py-8 text-center text-zinc-500">No organizations found.</li>
          ) : (
            stats.recentOrgs.map((org: any) => (
              <li key={org.id} className="px-6 py-5 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center font-semibold text-zinc-700 dark:text-zinc-300">
                    {org.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">{org.name}</p>
                    <p className="text-xs text-zinc-500 mt-1">{org.subdomain}.sigma-erp.com</p>
                  </div>
                </div>
                <div className="flex flex-col items-end">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                    ${org.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' : 
                      org.status === 'SUSPENDED' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' : 
                      'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'}`}>
                    {org.status}
                  </span>
                  <span className="text-xs text-zinc-500 mt-2">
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
