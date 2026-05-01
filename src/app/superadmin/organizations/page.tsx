"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Building2, Search, Plus, Edit, Trash2, Shield, LayoutGrid, CheckCircle2 } from "lucide-react";

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Form State
  const [formData, setFormData] = useState({
    name: "",
    subdomain: "",
    dbUrl: "",
    maxBranches: 1,
    plan: "Pro",
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] // 1 year from now
  });

  const fetchOrgs = () => {
    fetch(`/api/superadmin/organizations?search=${search}`)
      .then((res) => res.json())
      .then(setOrgs);
  };

  useEffect(() => {
    fetchOrgs();
  }, [search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/superadmin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          subscription: {
            plan: formData.plan,
            expiresAt: formData.expiresAt
          }
        }),
      });
      if (res.ok) {
        setIsModalOpen(false);
        fetchOrgs();
      } else {
        const data = await res.json();
        alert(data.error);
      }
    } catch (err) {
      alert("Failed to create organization");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    if (!confirm(`Are you sure you want to change status to ${newStatus}?`)) return;
    try {
      const res = await fetch(`/api/superadmin/organizations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) fetchOrgs();
    } catch (err) {
      alert("Failed to update status");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Organizations</h1>
          <p className="text-zinc-500 mt-2">Manage tenants, database assignments, and subscriptions.</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)} className="gap-2 shrink-0">
          <Plus className="w-4 h-4" />
          Add Organization
        </Button>
      </div>

      <div className="flex items-center gap-4 bg-white dark:bg-zinc-900 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <Input 
            placeholder="Search by organization name..." 
            className="pl-10 h-10 bg-zinc-50 dark:bg-zinc-950"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {orgs.map((org) => (
          <div key={org.id} className="group bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm hover:shadow-md hover:border-indigo-200 dark:hover:border-indigo-900/50 transition-all flex flex-col">
            <div className="p-6 flex-1">
              <div className="flex justify-between items-start mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-50 to-purple-50 dark:from-indigo-950/50 dark:to-purple-950/50 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/50">
                  <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
                    {org.name.substring(0, 2).toUpperCase()}
                  </span>
                </div>
                <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide
                  ${org.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/50' : 
                    org.status === 'SUSPENDED' ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50' : 
                    'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-900/50'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full mr-2 ${org.status === 'ACTIVE' ? 'bg-emerald-500' : org.status === 'SUSPENDED' ? 'bg-amber-500' : 'bg-red-500'}`}></span>
                  {org.status}
                </span>
              </div>
              
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                {org.name}
              </h3>
              <p className="text-sm text-zinc-500 mt-1 flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5" />
                {org.subdomain}.sigma-erp.com
              </p>

              <div className="mt-6 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-500 flex items-center gap-2"><Building2 className="w-4 h-4" /> Branches</span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">{org.maxBranches} Max</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-500 flex items-center gap-2"><Shield className="w-4 h-4" /> Plan</span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">{org.subscription?.plan || "N/A"}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-500 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Expires</span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    {org.subscription ? new Date(org.subscription.expiresAt).toLocaleDateString() : "N/A"}
                  </span>
                </div>
              </div>
            </div>
            
            <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800/50 bg-zinc-50 dark:bg-zinc-900/50 flex justify-between items-center rounded-b-xl">
              <Button variant="ghost" size="sm" className="text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400" onClick={() => {
                alert("Edit modal logic to be implemented");
              }}>
                <Edit className="w-4 h-4 mr-2" />
                Edit
              </Button>
              {org.status === 'ACTIVE' ? (
                <Button variant="ghost" size="sm" className="text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30" onClick={() => handleStatusChange(org.id, 'SUSPENDED')}>
                  Suspend
                </Button>
              ) : (
                <Button variant="ghost" size="sm" className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30" onClick={() => handleStatusChange(org.id, 'ACTIVE')}>
                  Activate
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-zinc-200 dark:border-zinc-800">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">New Organization</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-zinc-400 hover:text-zinc-500">×</button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Organization Name</label>
                  <Input required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Acme Corp" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Subdomain</label>
                  <div className="flex items-center">
                    <Input required value={formData.subdomain} onChange={e => setFormData({...formData, subdomain: e.target.value})} placeholder="acme" className="rounded-r-none border-r-0 focus-visible:z-10" />
                    <span className="inline-flex items-center px-3 h-9 rounded-r-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-500 text-sm">.sigma-erp.com</span>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Database URL (Tenant)</label>
                  <Input required value={formData.dbUrl} onChange={e => setFormData({...formData, dbUrl: e.target.value})} placeholder="postgresql://..." />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Max Branches</label>
                    <Input type="number" min="1" required value={formData.maxBranches} onChange={e => setFormData({...formData, maxBranches: parseInt(e.target.value)})} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Subscription Plan</label>
                    <Input required value={formData.plan} onChange={e => setFormData({...formData, plan: e.target.value})} placeholder="Pro" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Expires At</label>
                  <Input type="date" required value={formData.expiresAt} onChange={e => setFormData({...formData, expiresAt: e.target.value})} />
                </div>
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-zinc-200 dark:border-zinc-800">
                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={loading}>{loading ? "Creating..." : "Create Organization"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
