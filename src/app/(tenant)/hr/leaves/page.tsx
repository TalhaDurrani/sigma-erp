"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Plus, Check, X, Clock } from "lucide-react";

export default function LeavesPage() {
  const router = useRouter();
  const [leaves, setLeaves] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    employeeId: "",
    type: "ANNUAL",
    startDate: "",
    endDate: "",
    reason: "",
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [leavesRes, empRes] = await Promise.all([
        fetch("/api/tenant/hr/leaves"),
        fetch("/api/tenant/hr/employees")
      ]);
      const leavesData = await leavesRes.json();
      const empData = await empRes.json();
      
      setLeaves(leavesData.leaves || []);
      setEmployees(empData.employees || []);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/hr/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setIsModalOpen(false);
        fetchData();
        setForm({ employeeId: "", type: "ANNUAL", startDate: "", endDate: "", reason: "" });
      } else {
        const errorData = await res.json();
        alert(`Error: ${errorData.error}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/tenant/hr/leaves/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) fetchData();
    } catch (error) {
      console.error("Error updating status:", error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED": return <span className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-bold">Approved</span>;
      case "REJECTED": return <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-bold">Rejected</span>;
      default: return <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-xs font-bold flex items-center gap-1 w-fit"><Clock className="w-3 h-3"/> Pending</span>;
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(var(--accent),0.05),_transparent_25%),linear-gradient(180deg,_var(--background)_0%,_var(--gradient-mid)_40%,_var(--background)_100%)]">
      <header className="glass-card border-b sticky top-0 z-10 backdrop-blur-xl">
        <div className="w-full px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <div className="flex items-center gap-6">
              <Button variant="ghost" size="icon" onClick={() => router.push("/hr")} className="rounded-xl hover:bg-[var(--surface-muted)]">
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-[var(--foreground)]">Leave Requests</h1>
                <p className="text-xs text-[var(--foreground-muted)] font-medium uppercase tracking-wider">Time Off Management</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <Button className="h-11 px-6 rounded-2xl shadow-lg" onClick={() => setIsModalOpen(true)}>
                <Plus className="w-4 h-4 mr-2" /> Request Leave
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="glass-card border rounded-2xl overflow-hidden shadow-sm bg-white dark:bg-zinc-900">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b bg-[var(--surface-muted)] text-sm text-[var(--foreground-muted)]">
                <th className="p-4 font-semibold">Employee</th>
                <th className="p-4 font-semibold">Leave Type</th>
                <th className="p-4 font-semibold">Duration</th>
                <th className="p-4 font-semibold">Total Days</th>
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm font-medium animate-pulse">Loading requests...</td></tr>
              ) : leaves.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm text-[var(--foreground-muted)]">No leave requests found.</td></tr>
              ) : leaves.map((leave) => (
                <tr key={leave.id} className="border-b last:border-0 hover:bg-[var(--surface-muted)] transition-colors">
                  <td className="p-4">
                    <div className="font-bold text-[var(--foreground)]">{leave.employee?.user?.name}</div>
                    <div className="text-xs text-[var(--foreground-muted)]">{leave.employee?.departmentLookup?.name || "No Dept"}</div>
                  </td>
                  <td className="p-4 font-medium text-sm">{leave.type}</td>
                  <td className="p-4 text-sm text-[var(--foreground-muted)]">
                    {new Date(leave.startDate).toLocaleDateString()} - {new Date(leave.endDate).toLocaleDateString()}
                  </td>
                  <td className="p-4 font-bold">{leave.totalDays} Days</td>
                  <td className="p-4">{getStatusBadge(leave.status)}</td>
                  <td className="p-4 text-right space-x-2">
                    {leave.status === "PENDING" && (
                      <>
                        <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600 text-white" onClick={() => handleUpdateStatus(leave.id, "APPROVED")}>
                          <Check className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => handleUpdateStatus(leave.id, "REJECTED")}>
                          <X className="w-4 h-4" />
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {/* Leave Request Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl glass-card rounded-2xl shadow-xl overflow-hidden bg-white dark:bg-zinc-900">
            <div className="flex justify-between items-center px-8 py-6 bg-[var(--surface-muted)] border-b">
              <h2 className="text-xl font-bold">Request Time Off</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-zinc-500 hover:text-zinc-800"><X className="w-5 h-5"/></button>
            </div>
            <form onSubmit={handleSubmit} className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-bold ml-1">Employee</label>
                <select required className="h-12 w-full rounded-2xl border px-4 outline-none dark:bg-zinc-900"
                  value={form.employeeId} onChange={e => setForm({...form, employeeId: e.target.value})}>
                  <option value="">Select Employee...</option>
                  {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.user.name}</option>)}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold ml-1">Leave Type</label>
                <select required className="h-12 w-full rounded-2xl border px-4 outline-none dark:bg-zinc-900"
                  value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                  {["SICK", "ANNUAL", "UNPAID", "MATERNITY", "PATERNITY", "CASUAL", "COMPENSATORY"].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold ml-1">Start Date</label>
                  <Input required type="date" className="h-12 rounded-2xl" value={form.startDate} onChange={e => setForm({...form, startDate: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold ml-1">End Date</label>
                  <Input required type="date" className="h-12 rounded-2xl" value={form.endDate} onChange={e => setForm({...form, endDate: e.target.value})} />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold ml-1">Reason</label>
                <Input required placeholder="Brief reason for leave..." className="h-12 rounded-2xl" value={form.reason} onChange={e => setForm({...form, reason: e.target.value})} />
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button disabled={saving}>{saving ? "Submitting..." : "Submit Request"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}