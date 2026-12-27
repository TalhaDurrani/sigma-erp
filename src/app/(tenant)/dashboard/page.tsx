"use client";
import { Select } from "@/components/ui/select";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Users, 
  MapPin, 
  Plus,
  Edit,
  Archive,
  X,
  Box,
  Receipt,
  Calculator,
  UserCircle,
  Banknote,
  Briefcase,
  Target,
  CalendarClock,
  Package,
  ShoppingCart,
  TrendingUp,
  ClipboardList,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { MODULE_LABELS, MODULES, type ModuleId } from "@/lib/modules";

interface Branch {
  id: string;
  name: string;
  location: string | null;
  isHeadOffice: boolean;
}


interface TenantUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string;
  branchName: string | null;
  status: string;
}

interface Role {
  id: string;
  name: string;
  branchId: string | null;
}

interface OrgInfo {
  id: string;
  name: string;
  subdomain: string;
  currency: string;
  activeModules: string[];
  availableRoutes: string[];
  maxBranches: number;
}

export default function TenantDashboard() {
  const router = useRouter();
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [tenantUsers, setTenantUsers] = useState<TenantUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [capabilities, setCapabilities] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [branchModalMode, setBranchModalMode] = useState<"create" | "edit" | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [branchForm, setBranchForm] = useState({
    name: "",
    location: "",
    isHeadOffice: false,
    adminName: "",
    adminEmail: "",
    adminPassword: "",
  });
  const [branchSaving, setBranchSaving] = useState(false);
  const [branchError, setBranchError] = useState("");
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    password: "",
    branchId: "",
    roleId: "",
  });
  const [userSaving, setUserSaving] = useState(false);
  const [userError, setUserError] = useState("");

  const fetchDashboardData = useCallback(async () => {
    try {
      const response = await fetch("/api/tenant/dashboard");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load dashboard");

      setOrg(data.org);
      setCapabilities(data.capabilities ?? {});
      setBranches(data.branches || []);
      setTenantUsers(data.users || []);
      setRoles(data.roles || []);

      const userBranch = data.branches.find((branch: Branch) => branch.id === data.user.branchId);
      const headOffice = data.branches.find((branch: Branch) => branch.isHeadOffice);
      setCurrentBranch(userBranch || headOffice || data.branches[0] || null);
      setLoading(false);
    } catch {
      router.push("/login");
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchDashboardData(), 0);
    return () => window.clearTimeout(timer);
  }, [fetchDashboardData]);

  const openCreateBranch = () => {
    setBranchError("");
    setSelectedBranch(null);
    setBranchForm({
      name: "",
      location: "",
      isHeadOffice: false,
      adminName: "",
      adminEmail: "",
      adminPassword: "",
    });
    setBranchModalMode("create");
  };

  const openEditBranch = (branch: Branch) => {
    setBranchError("");
    setSelectedBranch(branch);
    setBranchForm({
      name: branch.name,
      location: branch.location ?? "",
      isHeadOffice: branch.isHeadOffice,
      adminName: "",
      adminEmail: "",
      adminPassword: "",
    });
    setBranchModalMode("edit");
  };

  const closeBranchModal = () => {
    setBranchModalMode(null);
    setSelectedBranch(null);
    setBranchError("");
  };

  const submitBranch = async (event: React.FormEvent) => {
    event.preventDefault();
    setBranchSaving(true);
    setBranchError("");

    const url =
      branchModalMode === "create"
        ? "/api/tenant/branches"
        : `/api/tenant/branches/${selectedBranch?.id}`;

    try {
      const body = {
        name: branchForm.name,
        location: branchForm.location || null,
        isHeadOffice: branchForm.isHeadOffice,
      } as Record<string, unknown>;

      if (branchModalMode === "create") {
        body.adminName = branchForm.adminName;
        body.adminEmail = branchForm.adminEmail;
        body.adminPassword = branchForm.adminPassword;
      }

      const res = await fetch(url, {
        method: branchModalMode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Branch save failed");
      closeBranchModal();
      await fetchDashboardData();
      router.refresh();
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : "Branch save failed");
    } finally {
      setBranchSaving(false);
    }
  };

  const archiveBranch = async (branch: Branch) => {
    if (!confirm(`Archive branch ${branch.name}?`)) return;
    setBranchError("");

    try {
      const res = await fetch(`/api/tenant/branches/${branch.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Branch archive failed");
      await fetchDashboardData();
      if (currentBranch?.id === branch.id) {
        setCurrentBranch(null);
      }
      router.refresh();
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : "Branch archive failed");
    }
  };

  const openCreateUser = () => {
    setUserError("");
    setUserForm({
      name: "",
      email: "",
      password: "",
      branchId: currentBranch?.id ?? "",
      roleId: "",
    });
    setUserModalOpen(true);
  };

  const closeUserModal = () => {
    setUserModalOpen(false);
    setUserError("");
  };

  const submitUser = async (event: React.FormEvent) => {
    event.preventDefault();
    setUserSaving(true);
    setUserError("");

    if (!userForm.branchId) {
      setUserError("Select a branch for the user.");
      setUserSaving(false);
      return;
    }

    if (!userForm.roleId) {
      setUserError("Select a role for the user.");
      setUserSaving(false);
      return;
    }

    try {
      const res = await fetch("/api/tenant/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "User creation failed");
      closeUserModal();
      await fetchDashboardData();
      router.refresh();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "User creation failed");
    } finally {
      setUserSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse flex space-x-4">
          <div className="h-12 w-12 rounded-full bg-zinc-200 dark:bg-zinc-800"></div>
          <div className="space-y-4">
            <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
            <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  const modulesConfig: Record<string, { icon: LucideIcon; color: string; bg: string }> = {
    hr: { icon: UserCircle, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
    payroll: { icon: Banknote, color: "text-emerald-600", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
    recruitment: { icon: Briefcase, color: "text-indigo-500", bg: "bg-indigo-50 dark:bg-indigo-900/20" },
    performance: { icon: Target, color: "text-rose-500", bg: "bg-rose-50 dark:bg-rose-900/20" },
    leave: { icon: CalendarClock, color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-900/20" },
    assets: { icon: Box, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-900/20" },
    expenses: { icon: Receipt, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
    accounting: { icon: Calculator, color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
    inventory: { icon: Package, color: "text-cyan-500", bg: "bg-cyan-50 dark:bg-cyan-900/20" },
    purchasing: { icon: ShoppingCart, color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-900/20" },
    sales: { icon: TrendingUp, color: "text-green-500", bg: "bg-green-50 dark:bg-green-900/20" },
    crm: { icon: Users, color: "text-red-500", bg: "bg-red-50 dark:bg-red-900/20" },
    projects: { icon: ClipboardList, color: "text-violet-500", bg: "bg-violet-50 dark:bg-violet-900/20" },
    fleet: { icon: Truck, color: "text-slate-500", bg: "bg-slate-50 dark:bg-slate-900/20" },
  };

  const modules = MODULES.map(id => ({
    id,
    name: MODULE_LABELS[id],
    ...(modulesConfig[id] || modulesConfig.hr)
  }));

  const moduleRoutes: Partial<Record<ModuleId, string>> = {
    hr: "/hr",
    leave: "/hr/leaves",
    accounting: "/accounting",
    expenses: "/expenses",
  };

  const activeModulesList = org?.activeModules || [];
  const availableRoles = roles.filter(
    (role) => !role.branchId || role.branchId === userForm.branchId
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(var(--accent),0.05),_transparent_25%),linear-gradient(180deg,_var(--background)_0%,_var(--gradient-mid)_40%,_var(--background)_100%)]">
      {/* Main Content */}
      <main className="w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-semibold tracking-tight text-[var(--foreground)]">
            Dashboard
          </h2>
          <p className="text-[var(--foreground-muted)] mt-2">
            Current Branch: <span className="font-semibold text-[var(--foreground)]">{currentBranch?.name}</span>
            {currentBranch?.location && ` • ${currentBranch.location}`}
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="glass-card overflow-hidden rounded-2xl p-6 hover:bg-[var(--surface-muted)] transition-all">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
                <Users className="w-6 h-6 text-blue-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--foreground-muted)]">Total Employees</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">{tenantUsers.length}</p>
              </div>
            </div>
          </div>
          <div className="glass-card overflow-hidden rounded-2xl p-6 hover:bg-[var(--surface-muted)] transition-all">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-3xl bg-purple-100/90 dark:bg-purple-900/20 flex items-center justify-center">
                <Box className="w-6 h-6 text-purple-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--foreground-muted)]">Active Assets</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">-</p>
              </div>
            </div>
          </div>
          <div className="glass-card overflow-hidden rounded-2xl p-6 hover:bg-[var(--surface-muted)] transition-all">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-3xl bg-amber-100/90 dark:bg-amber-900/20 flex items-center justify-center">
                <Receipt className="w-6 h-6 text-amber-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--foreground-muted)]">Pending Expenses</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">-</p>
              </div>
            </div>
          </div>
        </div>

        {/* Modules Grid */}
        <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">Modules</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modules.filter(module => activeModulesList.includes(module.id) && !!moduleRoutes[module.id] && org?.availableRoutes?.includes(moduleRoutes[module.id]!)).map((module) => {
            const isActive = activeModulesList.includes(module.id);
            const destination = moduleRoutes[module.id];
            const isAvailable = isActive && Boolean(destination);
            return (
              <div
                key={module.id}
                onClick={() => destination && isActive && router.push(destination)}
                className={`relative group p-6 transition-all ${
                  isAvailable
                    ? "glass-card overflow-hidden rounded-2xl hover:bg-[var(--surface-muted)] cursor-pointer"
                    : "rounded-2xl bg-[var(--surface-muted)] border border-transparent opacity-60 cursor-default"
                }`}
              >
                <div className={`w-12 h-12 rounded-lg ${module.bg} flex items-center justify-center mb-4`}>
                  <module.icon className={`w-6 h-6 ${module.color}`} />
                </div>
                <h4 className="font-semibold text-[var(--foreground)]">{module.name}</h4>
                <p className="text-sm text-[var(--foreground-muted)] mt-1">
                  {!isActive
                    ? "Module not activated"
                    : isAvailable
                      ? "Click to open"
                      : "Module setup is next"}
                </p>
                {!isActive && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[var(--background)]/80 rounded-[2rem] backdrop-blur-sm">
                    <span className="text-xs font-medium text-[var(--foreground-muted)] uppercase tracking-wider">Inactive</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Branch Info */}
        <div id="branches" className="mt-8 glass-card overflow-hidden rounded-2xl border border-[var(--border)] p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-[var(--foreground)]">Branches</h3>
              <span className="text-sm text-[var(--foreground-muted)]">
                {branches.length} of {org?.maxBranches} allowed
              </span>
            </div>
            {capabilities.manageBranches && (
              <Button onClick={openCreateBranch} disabled={branches.length >= (org?.maxBranches ?? 0)}>
                <Plus className="w-4 h-4" />
                Add Branch
              </Button>
            )}
          </div>
          {branchError && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {branchError}
            </div>
          )}
          <div className="space-y-3">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className={`flex flex-col gap-3 p-4 rounded-2xl border transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  currentBranch?.id === branch.id
                    ? "border-[rgba(var(--accent),0.3)] bg-[rgba(var(--accent),0.05)] shadow-sm"
                    : "border-[var(--border)] bg-[var(--surface-muted)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-[var(--foreground-muted)]" />
                  <div>
                    <p className="font-medium text-[var(--foreground)]">{branch.name}</p>
                    {branch.location && (
                      <p className="text-sm text-[var(--foreground-muted)]">{branch.location}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {branch.isHeadOffice && (
                    <span className="text-xs bg-[rgba(var(--accent),0.1)] text-[rgb(var(--accent))] px-2 py-1 rounded font-bold uppercase tracking-wider">
                      Head Office
                    </span>
                  )}
                  {capabilities.manageBranches && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openEditBranch(branch)}>
                        <Edit className="w-4 h-4" />
                        Edit
                      </Button>
                      {!branch.isHeadOffice && (
                        <Button variant="destructive" size="sm" onClick={() => archiveBranch(branch)}>
                          <Archive className="w-4 h-4" />
                          Archive
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {capabilities.viewUsers && <div id="users" className="mt-8 glass-card overflow-hidden rounded-2xl p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-[var(--foreground)]">Organization Users</h3>
              <span className="text-sm text-[var(--foreground-muted)]">
                {tenantUsers.length} current users
              </span>
            </div>
            {capabilities.manageUsers && (
              <Button onClick={openCreateUser}>
                <Plus className="w-4 h-4" />
                Add User
              </Button>
            )}
          </div>
          {userError && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {userError}
            </div>
          )}
          <div className="grid gap-3">
            {tenantUsers.length === 0 ? (
              <p className="text-sm text-zinc-500">No users have been added yet.</p>
            ) : (
              tenantUsers.map((tenantUser) => (
                <div
                  key={tenantUser.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-all hover:shadow-md hover:bg-[var(--surface-strong)]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <p className="font-bold text-[var(--foreground)]">{tenantUser.name}</p>
                      <p className="text-sm text-[var(--foreground-muted)]">{tenantUser.email}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-[var(--foreground-muted)] border border-[var(--border)]">
                        {tenantUser.role}
                      </span>
                      <span className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-[var(--foreground-muted)] border border-[var(--border)]">
                        {tenantUser.branchName ?? "No branch"}
                      </span>
                      <span className="rounded-lg bg-[rgba(var(--success),0.1)] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-[rgb(var(--success))] border border-[rgba(var(--success),0.2)]">
                        {tenantUser.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>}
      </main>

      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.5)] p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg glass-card overflow-hidden rounded-[2rem] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-[var(--foreground)]">Create New User</h3>
                <p className="text-sm text-[var(--foreground-muted)]">
                  Add a user for the selected branch and let them log in to the organization.
                </p>
              </div>
              <button
                type="button"
                onClick={closeUserModal}
                className="rounded-md p-2 text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitUser} className="p-6 space-y-4">
              <label>
                <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Full Name</span>
                <Input
                  required
                  value={userForm.name}
                  onChange={(event) => setUserForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Jane Doe"
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Email</span>
                <Input
                  required
                  type="email"
                  value={userForm.email}
                  onChange={(event) => setUserForm((current) => ({ ...current, email: event.target.value }))}
                  placeholder="jane@example.com"
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Password</span>
                <Input
                  required
                  type="password"
                  value={userForm.password}
                  onChange={(event) => setUserForm((current) => ({ ...current, password: event.target.value }))}
                  placeholder="At least 8 characters"
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-[var(--foreground)]">Branch</span>
                <Select
                  required
                  value={userForm.branchId}
                  onChange={(event) =>
                    setUserForm((current) => ({
                      ...current,
                      branchId: event.target.value,
                      roleId: "",
                    }))
                  }
                  className="h-11 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-base text-[var(--foreground)] outline-none transition backdrop-blur-xl focus:border-[rgb(var(--accent))] focus:ring-2 focus:ring-[rgba(var(--accent),0.2)] md:text-sm"
                >
                  <option value="">Select a branch</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-[var(--foreground)]">Role</span>
                <Select
                  required
                  value={userForm.roleId}
                  onChange={(event) =>
                    setUserForm((current) => ({ ...current, roleId: event.target.value }))
                  }
                  className="h-11 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-base text-[var(--foreground)] outline-none transition backdrop-blur-xl focus:border-[rgb(var(--accent))] focus:ring-2 focus:ring-[rgba(var(--accent),0.2)] md:text-sm"
                >
                  <option value="">Select a role</option>
                  {availableRoles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </Select>
              </label>
              {userError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {userError}
                </div>
              )}
              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <Button type="button" variant="ghost" onClick={closeUserModal}>
                  Cancel
                </Button>
                <Button type="submit" disabled={userSaving}>
                  {userSaving ? "Creating..." : "Create User"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {branchModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.5)] p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg glass-card overflow-hidden rounded-[2rem] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-[var(--foreground)]">
                  {branchModalMode === "create" ? "New Branch" : `Edit ${selectedBranch?.name}`}
                </h3>
                <p className="text-sm text-[var(--foreground-muted)]">
                  Branches are stored inside this organization&apos;s tenant database.
                </p>
              </div>
              <button
                type="button"
                onClick={closeBranchModal}
                className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitBranch} className="p-6 space-y-4">
              <label>
                <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Branch Name
                </span>
                <Input
                  required
                  value={branchForm.name}
                  onChange={(event) => setBranchForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Downtown Branch"
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Location
                </span>
                <Input
                  value={branchForm.location}
                  onChange={(event) => setBranchForm((current) => ({ ...current, location: event.target.value }))}
                  placeholder="City, area, or address"
                />
              </label>
              {branchModalMode === "create" && (
                <div className="space-y-4 rounded-3xl border border-zinc-200/70 bg-zinc-50/50 p-5 dark:border-zinc-800/70 dark:bg-zinc-900/30">
                  <p className="text-sm font-semibold text-[var(--foreground)]">
                    Branch Admin User
                  </p>
                  <p className="text-sm text-[var(--foreground-muted)]">
                    Create the branch admin who will be able to log in and manage this branch.
                  </p>
                  <label>
                    <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Admin Name</span>
                    <Input
                      required
                      value={branchForm.adminName}
                      onChange={(event) => setBranchForm((current) => ({ ...current, adminName: event.target.value }))}
                      placeholder="John Doe"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Admin Email</span>
                    <Input
                      required
                      type="email"
                      value={branchForm.adminEmail}
                      onChange={(event) => setBranchForm((current) => ({ ...current, adminEmail: event.target.value }))}
                      placeholder="john@example.com"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Admin Password</span>
                    <Input
                      required
                      type="password"
                      value={branchForm.adminPassword}
                      onChange={(event) => setBranchForm((current) => ({ ...current, adminPassword: event.target.value }))}
                      placeholder="At least 8 characters"
                    />
                  </label>
                </div>
              )}
              <label className="flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm text-[var(--foreground)]">
                <input
                  type="checkbox"
                  checked={branchForm.isHeadOffice}
                  onChange={(event) =>
                    setBranchForm((current) => ({ ...current, isHeadOffice: event.target.checked }))
                  }
                  disabled={selectedBranch?.isHeadOffice}
                  className="h-4 w-4"
                />
                Mark as head office
              </label>
              {branchError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {branchError}
                </div>
              )}
              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <Button type="button" variant="ghost" onClick={closeBranchModal}>
                  Cancel
                </Button>
                <Button type="submit" disabled={branchSaving}>
                  {branchSaving ? "Saving..." : "Save Branch"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
