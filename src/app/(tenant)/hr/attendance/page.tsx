"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Plus, Calendar, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AttendancePage() {
  const router = useRouter();
  const [attendances, setAttendances] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // Default filter to today's date
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);

  const [form, setForm] = useState({
    employeeId: "",
    date: new Date().toISOString().split('T')[0],
    checkIn: "",
    checkOut: "",
    notes: "",
  });

  useEffect(() => {
    fetchData();
  }, [filterDate]); // Auto-refetch when the date picker changes

  const fetchData = async () => {
    setLoading(true);
    try {
      const [attRes, empRes] = await Promise.all([
        fetch(`/api/tenant/hr/attendance?date=${filterDate}`),
        fetch("/api/tenant/hr/employees")
      ]);
      const attData = await attRes.json();
      const empData = await empRes.json();
      
      setAttendances(attData.attendances || []);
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
      // Build proper ISO datetime strings for Prisma from the HTML time inputs
      const checkInISO = form.checkIn ? new Date(`${form.date}T${form.checkIn}`).toISOString() : null;
      const checkOutISO = form.checkOut ? new Date(`${form.date}T${form.checkOut}`).toISOString() : null;

      const res = await fetch("/api/tenant/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: form.employeeId,
          date: form.date,
          checkIn: checkInISO,
          checkOut: checkOutISO,
          notes: form.notes
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        fetchData();
        setForm({ ...form, checkIn: "", checkOut: "", notes: "", employeeId: "" });
      } else {
        const errorData = await res.json();
        alert(`Error: ${errorData.error}`);
      }
    } finally {
      setSaving(false);
    }
  };

  // Helper to cleanly display time strings
  const formatTime = (isoString: string) => {
    if (!isoString) return "--:--";
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
                <h1 className="text-2xl font-bold text-[var(--foreground)]">Attendance Log</h1>
                <p className="text-xs text-[var(--foreground-muted)] font-medium uppercase tracking-wider">Daily Tracking</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--foreground-muted)]" />
                <Input
                  type="date"
                  className="pl-10 h-11 rounded-2xl bg-[var(--surface-muted)] border-[var(--border)] focus:bg-[var(--surface-strong)] transition-all"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                />
              </div>
              <Button className="h-11 px-6 rounded-2xl shadow-lg" onClick={() => setIsModalOpen(true)}>
                <Plus className="w-4 h-4 mr-2" /> Log Entry
              </Button>
              <ThemeToggle />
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
                <th className="p-4 font-semibold">Date</th>
                <th className="p-4 font-semibold">Check In</th>
                <th className="p-4 font-semibold">Check Out</th>
                <th className="p-4 font-semibold">Hours</th>
                <th className="p-4 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm font-medium animate-pulse">Loading logs...</td></tr>
              ) : attendances.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm text-[var(--foreground-muted)]">No logs found for this date.</td></tr>
              ) : attendances.map((record) => (
                <tr key={record.id} className="border-b last:border-0 hover:bg-[var(--surface-muted)] transition-colors">
                  <td className="p-4">
                    <div className="font-bold text-[var(--foreground)]">{record.employee?.user?.name}</div>
                    <div className="text-xs text-[var(--foreground-muted)]">{record.employee?.departmentLookup?.name || "No Dept"}</div>
                  </td>
                  <td className="p-4 font-medium text-sm">{new Date(record.date).toLocaleDateString()}</td>
                  <td className="p-4 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {formatTime(record.checkIn)}
                  </td>
                  <td className="p-4 text-sm font-bold text-amber-600 dark:text-amber-400">
                    {formatTime(record.checkOut)}
                  </td>
                  <td className="p-4 font-bold">
                    {record.hoursWorked ? `${record.hoursWorked}h` : "--"}
                  </td>
                  <td className="p-4 text-sm text-[var(--foreground-muted)]">
                    {record.notes || "--"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {/* Manual Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg glass-card rounded-2xl shadow-xl overflow-hidden bg-white dark:bg-zinc-900">
            <div className="flex justify-between items-center px-8 py-6 bg-[var(--surface-muted)] border-b">
              <h2 className="text-xl font-bold">Manual Log Entry</h2>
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
                <label className="text-sm font-bold ml-1">Date</label>
                <Input required type="date" className="h-12 rounded-2xl" value={form.date} onChange={e => setForm({...form, date: e.target.value})} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold ml-1">Check In Time</label>
                  <Input type="time" className="h-12 rounded-2xl" value={form.checkIn} onChange={e => setForm({...form, checkIn: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold ml-1">Check Out Time</label>
                  <Input type="time" className="h-12 rounded-2xl" value={form.checkOut} onChange={e => setForm({...form, checkOut: e.target.value})} />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold ml-1">Notes</label>
                <Input placeholder="E.g., Forgot to punch in" className="h-12 rounded-2xl" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t">
                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button disabled={saving}>{saving ? "Saving..." : "Save Entry"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}