"use client";
import { Select } from "@/components/ui/select";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDecimalString } from "@/lib/format-decimal";
import { 
  Users, 
  Building2, 
  Plus, 
  Search, 
  ArrowLeft,
  MoreVertical,
  Mail,
  Briefcase,
  Calendar,
  X,
  Banknote,
  UserPlus,
  Clock3,
  CalendarDays,
  Settings,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

interface Employee {
  id: string;
  user: {
    name: string;
    email: string;
  };
  departmentLookup: { name: string } | null;
  designationLookup: { name: string } | null;
  branch: { name: string; company?: { functionalCurrency: string; locale: string } } | null;
  salary: string | number;
  joiningDate: string;
  status: string;
}

interface Department {
  id: string;
  name: string;
  branch: { name: string } | null;
  head: { name: string } | null;
}

interface Branch {
  id: string;
  name: string;
}

interface CurrentUser {
  role: string;
  permissions: Record<string, boolean>;
}

export default function HRPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"employees" | "departments">("employees");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Form States
  const [empForm, setEmpForm] = useState({
    name: "",
    email: "",
    password: "Password123",
    branchId: "",
    departmentId: "",
    salary: "",
    joiningDate: new Date().toISOString().split("T")[0],
  });

  const [deptForm, setDeptForm] = useState({
    name: "",
    branchId: "",
  });

  const fetchHRData = useCallback(async () => {
    try {
      const [empRes, deptRes, branchRes, meRes] = await Promise.all([
        fetch("/api/tenant/hr/employees"),
        fetch("/api/tenant/hr/departments"),
        fetch("/api/tenant/branches"),
        fetch("/api/tenant/me"),
      ]);
      if (!empRes.ok || !deptRes.ok || !branchRes.ok || !meRes.ok) {
        throw new Error("You do not have access to this HR workspace.");
      }
      const empData = await empRes.json();
      const deptData = await deptRes.json();
      const branchData = await branchRes.json();
      const meData = await meRes.json();
      
      setEmployees(empData.employees || []);
      setDepartments(deptData.departments || []);
      setBranches(branchData.branches || []);
      setCurrentUser(meData.user || null);
    } catch (error) {
      console.error("Failed to fetch HR data", error);
      setError(error instanceof Error ? error.message : "Failed to fetch HR data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchHRData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchHRData]);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tenant/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(empForm),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to add employee");
      }
      setEmployeeModalOpen(false);
      void fetchHRData();
      setEmpForm({
        name: "",
        email: "",
        password: "Password123",
        branchId: "",
        departmentId: "",
        salary: "",
        joiningDate: new Date().toISOString().split("T")[0],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving");
    } finally {
      setSaving(false);
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tenant/hr/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deptForm),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to add department");
      }
      setDeptModalOpen(false);
      void fetchHRData();
      setDeptForm({ name: "", branchId: "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving");
    } finally {
      setSaving(false);
    }
  };

  const filteredEmployees = employees.filter(emp => 
    emp.user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    emp.user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredDepartments = departments.filter(dept =>
    dept.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const isAdmin = currentUser?.role === "Admin";
  const canManageEmployees =
    isAdmin || hasPermission(currentUser?.permissions, PERMISSIONS.HR_EMPLOYEES_MANAGE);
  const canManageDepartments =
    isAdmin || hasPermission(currentUser?.permissions, PERMISSIONS.HR_DEPARTMENTS_MANAGE);
  const canViewAttendance =
    isAdmin || hasPermission(currentUser?.permissions, PERMISSIONS.HR_ATTENDANCE_VIEW);
  const canViewLeave =
    isAdmin || hasPermission(currentUser?.permissions, PERMISSIONS.HR_LEAVE_VIEW);
  const canManageLeave =
    isAdmin || hasPermission(currentUser?.permissions, PERMISSIONS.HR_LEAVE_MANAGE);
  const canAddCurrentTab =
    activeTab === "employees" ? canManageEmployees : canManageDepartments;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(var(--accent),0.05),_transparent_25%),linear-gradient(180deg,_var(--background)_0%,_var(--gradient-mid)_40%,_var(--background)_100%)]">
      {/* Header */}
      <header className="glass-card border-b sticky top-0 z-10 backdrop-blur-xl">
        <div className="w-full px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <div className="flex items-center gap-6">
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => router.push("/dashboard")}
                className="rounded-xl hover:bg-[var(--surface-muted)]"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-[var(--foreground)]">HR Management</h1>
                <p className="text-xs text-[var(--foreground-muted)] font-medium uppercase tracking-wider">People & Culture</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative hidden md:block">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
                <Input
                  className="pl-11 w-80 h-11 rounded-2xl bg-[var(--surface-muted)] border-[var(--border)] focus:bg-[var(--surface-strong)] transition-all shadow-sm"
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              {canAddCurrentTab && (
                <Button
                  className="h-11 px-6 rounded-2xl shadow-lg shadow-[rgba(var(--accent),0.2)]"
                  onClick={() => activeTab === "employees" ? setEmployeeModalOpen(true) : setDeptModalOpen(true)}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add {activeTab === "employees" ? "Employee" : "Department"}
                </Button>
              )}
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-6 flex flex-wrap justify-center gap-3">
          {canViewAttendance && (
            <Button variant="outline" onClick={() => router.push("/hr/attendance")}>
              <Clock3 className="w-4 h-4" />
              Attendance
            </Button>
          )}
          {canViewLeave && (
            <Button variant="outline" onClick={() => router.push("/hr/leaves")}>
              <CalendarDays className="w-4 h-4" />
              Leave Requests
            </Button>
          )}
          {canManageLeave && (
            <Button variant="outline" onClick={() => router.push("/hr/settings")}>
              <Settings className="w-4 h-4" />
              Leave Workflows
            </Button>
          )}
        </div>

        {/* Tabs Control */}
        <div className="flex gap-2 mb-10 p-1.5 glass-card rounded-[1.5rem] w-fit mx-auto shadow-sm">
          <button
            onClick={() => setActiveTab("employees")}
            className={`px-8 py-3 rounded-2xl text-sm font-semibold transition-all duration-300 ${
              activeTab === "employees"
                ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-md scale-105"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300"
            }`}
          >
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              Employees
              <span className="ml-2 px-2 py-0.5 rounded-lg bg-[var(--surface-muted)] text-xs text-[var(--foreground-muted)]">
                {employees.length}
              </span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab("departments")}
            className={`px-8 py-3 rounded-2xl text-sm font-semibold transition-all duration-300 ${
              activeTab === "departments"
                ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-md scale-105"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300"
            }`}
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4" />
              Departments
              <span className="ml-2 px-2 py-0.5 rounded-lg bg-[var(--surface-muted)] text-xs text-[var(--foreground-muted)]">
                {departments.length}
              </span>
            </div>
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-4">
            <div className="animate-spin rounded-full h-12 w-12 border-[3px] border-indigo-500/20 border-t-indigo-500"></div>
            <p className="text-sm font-medium text-zinc-500 animate-pulse">Syncing HR database...</p>
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {activeTab === "employees" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredEmployees.map((emp) => (
                  <div key={emp.id} className="glass-card overflow-hidden rounded-2xl p-6 hover:bg-[var(--surface-muted)] transition-all duration-300 group border-zinc-200/50 dark:border-zinc-800/50">
                    <div className="flex items-start justify-between mb-6">
                      <div className="relative">
                        <div className="w-16 h-16 rounded-[1.5rem] bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-2xl shadow-lg group-hover:scale-110 transition-transform duration-500">
                          {emp.user.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-4 border-white dark:border-zinc-900"></div>
                      </div>
                      <Button variant="ghost" size="icon" className="rounded-full opacity-0 group-hover:opacity-100 transition-all hover:bg-zinc-100 dark:hover:bg-zinc-800">
                        <MoreVertical className="w-5 h-5" />
                      </Button>
                    </div>
                    
                    <div className="mb-6">
                      <h3 className="text-xl font-bold text-[var(--foreground)] mb-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {emp.user.name}
                      </h3>
                      <div className="flex items-center gap-2 text-sm font-medium text-[var(--foreground-muted)] bg-[var(--surface-muted)] w-fit px-3 py-1 rounded-full">
                        <Briefcase className="w-3.5 h-3.5" />
                        {emp.designationLookup?.name || "Member"}
                      </div>
                    </div>
                    
                    <div className="space-y-4 mb-8">
                      <div className="flex items-center gap-3 text-sm text-[var(--foreground-muted)]">
                        <div className="w-8 h-8 rounded-xl bg-[var(--surface-muted)] flex items-center justify-center">
                          <Mail className="w-4 h-4" />
                        </div>
                        {emp.user.email}
                      </div>
                      <div className="flex items-center gap-3 text-sm text-[var(--foreground-muted)]">
                        <div className="w-8 h-8 rounded-xl bg-[var(--surface-muted)] flex items-center justify-center">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <span className="truncate">{emp.departmentLookup?.name || "Staff"} • {emp.branch?.name}</span>
                      </div>
                    </div>
                    
                    <div className="pt-6 border-t border-zinc-200/50 dark:border-zinc-800/50 flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-[var(--foreground-muted)]">Salary</span>
                        <span className="text-lg font-black text-[var(--foreground)]">
                          <bdi>{emp.branch?.company?.functionalCurrency ?? ""} {formatDecimalString(emp.salary, emp.branch?.company?.locale ?? "en")}</bdi>
                        </span>
                      </div>
                      <Button variant="ghost" className="rounded-2xl text-xs font-bold text-indigo-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20">
                        VIEW PROFILE
                      </Button>
                    </div>
                  </div>
                ))}
                {filteredEmployees.length === 0 && (
                  <div className="col-span-full py-32 text-center glass-card rounded-[3rem] border-dashed border-2 border-zinc-200 dark:border-zinc-800">
                    <div className="w-20 h-20 bg-[var(--surface-muted)] rounded-[2rem] flex items-center justify-center mx-auto mb-6">
                      <Users className="w-10 h-10 text-[var(--foreground-muted)]" />
                    </div>
                    <h3 className="text-2xl font-bold text-[var(--foreground)]">No employees yet</h3>
                    <p className="text-[var(--foreground-muted)] mt-2 max-w-sm mx-auto">Build your team by onboarding new employees to the organization.</p>
                    {canManageEmployees && (
                      <Button onClick={() => setEmployeeModalOpen(true)} className="mt-8 rounded-2xl h-12 px-8 shadow-lg shadow-[rgba(var(--accent),0.2)]">
                        <Plus className="w-4 h-4 mr-2" />
                        Onboard First Employee
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                {filteredDepartments.map((dept) => (
                  <div key={dept.id} className="glass-card overflow-hidden rounded-2xl p-6 hover:bg-[var(--surface-muted)] transition-all duration-300 group border-zinc-200/50 dark:border-zinc-800/50 text-center">
                    <div className="w-20 h-20 rounded-[2rem] bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white mx-auto mb-6 shadow-lg shadow-purple-500/20 group-hover:rotate-6 transition-transform">
                      <Building2 className="w-10 h-10" />
                    </div>
                    <h3 className="text-2xl font-bold text-[var(--foreground)] mb-2">{dept.name}</h3>
                    <div className="text-xs font-bold text-[var(--foreground-muted)] uppercase tracking-widest mb-6">
                      {dept.branch?.name || "HQ Branch"}
                    </div>
                    
                    <div className="bg-[var(--surface-muted)] p-4 rounded-3xl inline-flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-[var(--surface-strong)] flex items-center justify-center">
                        <Users className="w-4 h-4 text-[var(--foreground-muted)]" />
                      </div>
                      <div className="text-left">
                        <p className="text-[10px] text-[var(--foreground-muted)] font-bold uppercase">Department Head</p>
                        <p className="text-sm font-bold text-[var(--foreground)] truncate max-w-[150px]">
                          {dept.head?.name || "Assign Manager"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                {filteredDepartments.length === 0 && (
                  <div className="col-span-full py-32 text-center glass-card rounded-[3rem] border-dashed border-2 border-zinc-200 dark:border-zinc-800">
                    <Building2 className="w-12 h-12 mx-auto mb-4 text-zinc-300" />
                    <h3 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">No departments found</h3>
                    <p className="text-zinc-500">Organize your workforce by creating departments.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modern Employee Modal */}
      {employeeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-full max-w-2xl glass-card overflow-hidden rounded-2xl shadow-xl animate-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-10 py-8 bg-[var(--surface-muted)]">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500 flex items-center justify-center text-white">
                  <UserPlus className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-[var(--foreground)]">New Employee</h3>
                  <p className="text-sm text-[var(--foreground-muted)]">Onboard a new member to the team</p>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setEmployeeModalOpen(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            
            <form onSubmit={handleAddEmployee} className="p-10 space-y-8 max-h-[70vh] overflow-y-auto">
              {error && (
                <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-2">
                  <X className="w-4 h-4" /> {error}
                </div>
              )}
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--foreground)] ml-1">Full Name</label>
                  <Input 
                    required 
                    placeholder="John Doe" 
                    className="h-12 rounded-2xl" 
                    value={empForm.name}
                    onChange={e => setEmpForm({...empForm, name: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--foreground)] ml-1">Email Address</label>
                  <Input 
                    required 
                    type="email" 
                    placeholder="john@company.com" 
                    className="h-12 rounded-2xl" 
                    value={empForm.email}
                    onChange={e => setEmpForm({...empForm, email: e.target.value})}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--foreground)] ml-1">Branch</label>
                  <Select 
                    required
                    className="h-12 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 text-sm text-[var(--foreground)] outline-none focus:ring-2 focus:ring-[rgba(var(--accent),0.2)]"
                    value={empForm.branchId}
                    onChange={e => setEmpForm({...empForm, branchId: e.target.value})}
                  >
                    <option value="">Select Branch</option>
                    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--foreground)] ml-1">Department</label>
                  <Select 
                    className="h-12 w-full rounded-2xl border border-zinc-200/80 bg-white/50 px-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/50 outline-none focus:ring-2 focus:ring-indigo-500/20"
                    value={empForm.departmentId}
                    onChange={e => setEmpForm({...empForm, departmentId: e.target.value})}
                  >
                    <option value="">Select Department</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--foreground)] ml-1">Monthly salary (selected branch company currency)</label>
                  <div className="relative">
                    <Banknote className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                    <Input 
                      required 
                      type="number" 
                      min="0"
                      step="0.000001"
                      placeholder="5000" 
                      className="h-12 rounded-2xl pl-10" 
                      value={empForm.salary}
                      onChange={e => setEmpForm({...empForm, salary: e.target.value})}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--foreground)] ml-1">Joining Date</label>
                  <div className="relative">
                    <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                    <Input 
                      required 
                      type="date" 
                      className="h-12 rounded-2xl pl-10" 
                      value={empForm.joiningDate}
                      onChange={e => setEmpForm({...empForm, joiningDate: e.target.value})}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-6 flex justify-end gap-4 border-t border-zinc-200/50 dark:border-zinc-800/50">
                <Button type="button" variant="ghost" className="rounded-2xl h-12 px-8 font-bold" onClick={() => setEmployeeModalOpen(false)}>
                  Cancel
                </Button>
                <Button disabled={saving} className="rounded-2xl h-12 px-10 font-bold shadow-lg shadow-indigo-500/20">
                  {saving ? "Processing..." : "Add to Team"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modern Dept Modal */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-md animate-in fade-in duration-300">
          <div className="w-full max-w-md glass-card overflow-hidden rounded-[3rem] shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-10 py-8 bg-[var(--surface-muted)]">
              <h3 className="text-2xl font-bold text-[var(--foreground)]">New Department</h3>
              <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setDeptModalOpen(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            
            <form onSubmit={handleAddDept} className="p-10 space-y-6">
              {error && <div className="p-3 text-sm text-red-500 font-bold">{error}</div>}
              <div className="space-y-2">
                <label className="text-sm font-bold text-[var(--foreground)] ml-1">Department Name</label>
                <Input 
                  required 
                  placeholder="Engineering, Marketing..." 
                  className="h-12 rounded-2xl" 
                  value={deptForm.name}
                  onChange={e => setDeptForm({...deptForm, name: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-zinc-700 dark:text-zinc-300 ml-1">Branch</label>
                <Select 
                  required
                  className="h-12 w-full rounded-2xl border border-zinc-200/80 bg-white/50 px-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/50 outline-none focus:ring-2 focus:ring-indigo-500/20"
                  value={deptForm.branchId}
                  onChange={e => setDeptForm({...deptForm, branchId: e.target.value})}
                >
                  <option value="">Select Branch</option>
                  {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </div>
              <div className="pt-6 flex justify-end gap-3 border-t border-zinc-200/50 dark:border-zinc-800/50">
                <Button type="button" variant="ghost" className="rounded-2xl h-12 font-bold" onClick={() => setDeptModalOpen(false)}>
                  Cancel
                </Button>
                <Button disabled={saving} className="rounded-2xl h-12 px-8 font-bold shadow-lg shadow-indigo-500/20">
                  {saving ? "Saving..." : "Create"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
