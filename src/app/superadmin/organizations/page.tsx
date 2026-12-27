"use client";
import { Select } from "@/components/ui/select";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MODULE_LABELS, MODULES, type ModuleId } from "@/lib/modules";
import {
  Archive,
  Building2,
  CheckCircle2,
  Edit,
  Eye,
  EyeOff,
  Key,
  LayoutGrid,
  Plus,
  RefreshCw,
  Search,
  Shield,
  X,
} from "lucide-react";

const DEFAULT_EXPIRES_AT = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
  .toISOString()
  .split("T")[0];

type OrgStatus = "ACTIVE" | "SUSPENDED" | "EXPIRED" | "ARCHIVED";
type ProvisionStatus = "PENDING" | "PROVISIONING" | "READY" | "FAILED";
type StatusFilter = "ALL" | OrgStatus;

type Organization = {
  id: string;
  name: string;
  subdomain: string;
  dbUrl: string;
  status: OrgStatus;
  provisionStatus: ProvisionStatus;
  provisionError: string | null;
  maxBranches: number;
  activeModules: ModuleId[];
  archivedAt: string | null;
  subscription?: {
    plan: string;
    status: "ACTIVE" | "EXPIRED" | "SUSPENDED";
    expiresAt: string;
  } | null;
};

type OrgFormState = {
  name: string;
  subdomain: string;
  dbUrl: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  activeModules: ModuleId[];
  maxBranches: number;
  plan: string;
  subscriptionStatus: "ACTIVE" | "EXPIRED" | "SUSPENDED";
  expiresAt: string;
};

const emptyForm = (): OrgFormState => ({
  name: "",
  subdomain: "",
  dbUrl: "",
  adminName: "",
  adminEmail: "",
  adminPassword: "",
  activeModules: [...MODULES],
  maxBranches: 1,
  plan: "Pro",
  subscriptionStatus: "ACTIVE",
  expiresAt: DEFAULT_EXPIRES_AT,
});

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [modalMode, setModalMode] = useState<"create" | "edit" | "adminPassword" | null>(null);
  const [adminPasswordData, setAdminPasswordData] = useState({ newPassword: "", confirmPassword: "" });
  const [adminUserInfo, setAdminUserInfo] = useState<{ name: string; email: string; role: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loadingAdminInfo, setLoadingAdminInfo] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [formData, setFormData] = useState<OrgFormState>(() => emptyForm());
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    return params.toString();
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchOrgs = useCallback(async () => {
    setFetching(true);
    try {
      const res = await fetch(`/api/superadmin/organizations${query ? `?${query}` : ""}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load organizations");
      setOrgs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load organizations");
    } finally {
      setFetching(false);
    }
  }, [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchOrgs();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchOrgs]);

  const openCreate = () => {
    setError("");
    setSelectedOrg(null);
    setFormData(emptyForm());
    setModalMode("create");
  };

  const openEdit = (org: Organization) => {
    setError("");
    setSelectedOrg(org);
    setFormData({
      name: org.name,
      subdomain: org.subdomain,
      dbUrl: org.dbUrl,
      adminName: "",
      adminEmail: "",
      adminPassword: "",
      activeModules: org.activeModules ?? [],
      maxBranches: org.maxBranches,
      plan: org.subscription?.plan ?? "Pro",
      subscriptionStatus: org.subscription?.status ?? "ACTIVE",
      expiresAt: org.subscription
        ? new Date(org.subscription.expiresAt).toISOString().split("T")[0]
        : DEFAULT_EXPIRES_AT,
    });
    setModalMode("edit");
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedOrg(null);
    setError("");
    setAdminPasswordData({ newPassword: "", confirmPassword: "" });
    setAdminUserInfo(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const openAdminPassword = async (org: Organization) => {
    setError("");
    setSelectedOrg(org);
    setAdminPasswordData({ newPassword: "", confirmPassword: "" });
    setShowPassword(false);
    setShowConfirmPassword(false);
    setModalMode("adminPassword");

    // Fetch admin user info
    setLoadingAdminInfo(true);
    try {
      const res = await fetch(`/api/superadmin/organizations/${org.id}/admin-password`);
      const data = await res.json();
      if (res.ok && data.user) {
        setAdminUserInfo(data.user);
      } else {
        setAdminUserInfo(null);
      }
    } catch {
      setAdminUserInfo(null);
    } finally {
      setLoadingAdminInfo(false);
    }
  };

  const submitAdminPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    if (adminPasswordData.newPassword !== adminPasswordData.confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    if (adminPasswordData.newPassword.length < 8) {
      setError("Password must be at least 8 characters");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/superadmin/organizations/${selectedOrg?.id}/admin-password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: adminPasswordData.newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update password");
      closeModal();
      alert("Admin password updated successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setLoading(false);
    }
  };

  const updateForm = <K extends keyof OrgFormState>(key: K, value: OrgFormState[K]) => {
    setFormData((current) => ({ ...current, [key]: value }));
  };

  const toggleModule = (module: ModuleId) => {
    setFormData((current) => {
      const activeModules = current.activeModules.includes(module)
        ? current.activeModules.filter((item) => item !== module)
        : [...current.activeModules, module];
      return { ...current, activeModules };
    });
  };

  const submitForm = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    const subscription = {
      plan: formData.plan,
      status: formData.subscriptionStatus,
      expiresAt: formData.expiresAt,
    };

    const payload =
      modalMode === "create"
        ? {
            name: formData.name,
            subdomain: formData.subdomain,
            dbUrl: formData.dbUrl || undefined,
            adminName: formData.adminName,
            adminEmail: formData.adminEmail,
            adminPassword: formData.adminPassword,
            activeModules: formData.activeModules,
            maxBranches: formData.maxBranches,
            subscription,
          }
        : {
            name: formData.name,
            dbUrl: formData.dbUrl || undefined,
            activeModules: formData.activeModules,
            maxBranches: formData.maxBranches,
            subscription,
          };

    const url =
      modalMode === "create"
        ? "/api/superadmin/organizations"
        : `/api/superadmin/organizations/${selectedOrg?.id}`;

    try {
      const res = await fetch(url, {
        method: modalMode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      closeModal();
      await fetchOrgs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setLoading(false);
    }
  };

  const setOrgStatus = async (org: Organization, status: OrgStatus) => {
    const action = status === "ARCHIVED" ? "archive" : `change status to ${status}`;
    if (!confirm(`Are you sure you want to ${action} ${org.name}?`)) return;

    setError("");
    try {
      const res = await fetch(`/api/superadmin/organizations/${org.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Status update failed");
      await fetchOrgs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--foreground)]">
            Organizations
          </h1>
          <p className="mt-2 text-[var(--foreground-muted)]">
            Manage tenant provisioning, modules, subscriptions, and branch limits.
          </p>
        </div>
        <Button onClick={openCreate} className="shrink-0">
          <Plus className="h-4 w-4" />
          Add Organization
        </Button>
      </div>

      <div className="glass-card flex flex-col gap-3 overflow-hidden rounded-3xl p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
          <Input
            placeholder="Search organizations..."
            className="pl-11 h-11 rounded-2xl bg-[var(--surface-muted)] border-[var(--border)] focus:bg-[var(--surface-strong)] transition-all shadow-sm"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
          className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface-strong)] px-3 text-sm text-[var(--foreground)] outline-none"
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="EXPIRED">Expired</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Button variant="outline" onClick={fetchOrgs} disabled={fetching}>
          <RefreshCw className={fetching ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {orgs.map((org) => (
          <div
            key={org.id}
            className="glass-card overflow-hidden rounded-2xl"
          >
            <div className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgba(var(--accent),0.2)] bg-[rgba(var(--accent),0.1)]">
                    <span className="text-sm font-bold text-[rgb(var(--accent))]">
                      {org.name.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold text-[var(--foreground)]">
                      {org.name}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--accent))]">
                      <LayoutGrid className="h-3.5 w-3.5" />
                      Subdomain: {org.subdomain}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                      URL: {org.subdomain}.localhost:3000
                    </p>
                    <p className="mt-1 truncate text-xs text-[var(--foreground-muted)]">{org.dbUrl}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge status={org.status} />
                  <ProvisionBadge status={org.provisionStatus} />
                </div>
              </div>

              {org.provisionError && (
                <p className="mt-4 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                  {org.provisionError}
                </p>
              )}

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <Metric icon={Building2} label="Branches" value={`${org.maxBranches} max`} />
                <Metric icon={Shield} label="Plan" value={org.subscription?.plan ?? "None"} />
                <Metric
                  icon={CheckCircle2}
                  label="Expires"
                  value={
                    org.subscription
                      ? new Date(org.subscription.expiresAt).toLocaleDateString()
                      : "N/A"
                  }
                />
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {MODULES.map((module) => {
                  const enabled = org.activeModules?.includes(module);
                  return (
                    <span
                      key={module}
                      className={`rounded-lg px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest transition-all ${
                        enabled
                          ? "bg-[rgba(var(--success),0.1)] text-[rgb(var(--success))] border border-[rgba(var(--success),0.2)]"
                          : "bg-[var(--surface-muted)] text-[var(--foreground-muted)] border border-[var(--border)] opacity-40"
                      }`}
                    >
                      {MODULE_LABELS[module]}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-5 py-3">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => openEdit(org)} className="rounded-xl border-[var(--border)] bg-[var(--surface-muted)] hover:bg-[var(--surface-strong)] text-[var(--foreground)]">
                  <Edit className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => openAdminPassword(org)} className="rounded-xl border-[var(--border)] bg-[var(--surface-muted)] hover:bg-[var(--surface-strong)] text-[var(--foreground)]">
                  <Key className="h-3.5 w-3.5" />
                  Change Admin Password
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {org.status !== "ACTIVE" && (
                  <Button size="sm" variant="secondary" onClick={() => setOrgStatus(org, "ACTIVE")}>
                    Activate
                  </Button>
                )}
                {org.status === "ACTIVE" && (
                  <Button size="sm" variant="secondary" onClick={() => setOrgStatus(org, "SUSPENDED")}>
                    Suspend
                  </Button>
                )}
                {org.status !== "ARCHIVED" && (
                  <Button size="sm" variant="destructive" onClick={() => setOrgStatus(org, "ARCHIVED")}>
                    <Archive className="h-4 w-4" />
                    Archive
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {orgs.length === 0 && !fetching && (
        <div className="rounded-lg border border-dashed border-zinc-300 p-10 text-center text-zinc-500 dark:border-zinc-700">
          No organizations found.
        </div>
      )}

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm">
          <div className="glass-card max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-[2rem]">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  {modalMode === "create" ? "New Organization" : `Edit ${selectedOrg?.name}`}
                </h2>
                <p className="text-sm text-zinc-500">
                  {modalMode === "create"
                    ? "Provision a tenant database and first organization admin."
                    : "Update tenant modules, branch limit, subscription, and database assignment."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitForm} className="max-h-[calc(90vh-88px)] overflow-y-auto p-6">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Organization Name">
                  <Input
                    required
                    value={formData.name}
                    onChange={(event) => updateForm("name", event.target.value)}
                    placeholder="Acme Corp"
                  />
                </Field>
                <Field label="Subdomain">
                  <Input
                    required
                    disabled={modalMode === "edit"}
                    value={formData.subdomain}
                    onChange={(event) => updateForm("subdomain", event.target.value)}
                    placeholder="acme"
                  />
                </Field>
                <Field label="Tenant Database URL" className="md:col-span-2">
                  <Input
                    value={formData.dbUrl}
                    onChange={(event) => updateForm("dbUrl", event.target.value)}
                    placeholder="Auto-created when left blank"
                  />
                </Field>

                {modalMode === "create" && (
                  <>
                    <Field label="Admin Name">
                      <Input
                        required
                        value={formData.adminName}
                        onChange={(event) => updateForm("adminName", event.target.value)}
                        placeholder="Organization Admin"
                      />
                    </Field>
                    <Field label="Admin Email">
                      <Input
                        required
                        type="email"
                        value={formData.adminEmail}
                        onChange={(event) => updateForm("adminEmail", event.target.value)}
                        placeholder="admin@company.com"
                      />
                    </Field>
                    <Field label="Admin Password" className="md:col-span-2">
                      <Input
                        required
                        minLength={8}
                        type="password"
                        value={formData.adminPassword}
                        onChange={(event) => updateForm("adminPassword", event.target.value)}
                        placeholder="Minimum 8 characters"
                      />
                    </Field>
                  </>
                )}

                <Field label="Max Branches">
                  <Input
                    required
                    type="number"
                    min="1"
                    value={formData.maxBranches}
                    onChange={(event) =>
                      updateForm("maxBranches", Number.parseInt(event.target.value, 10) || 1)
                    }
                  />
                </Field>
                <Field label="Subscription Plan">
                  <Input
                    required
                    value={formData.plan}
                    onChange={(event) => updateForm("plan", event.target.value)}
                    placeholder="Pro"
                  />
                </Field>
                <Field label="Subscription Status">
                  <Select
                    value={formData.subscriptionStatus}
                    onChange={(event) =>
                      updateForm(
                        "subscriptionStatus",
                        event.target.value as OrgFormState["subscriptionStatus"]
                      )
                    }
                    className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="EXPIRED">Expired</option>
                  </Select>
                </Field>
                <Field label="Expires At">
                  <Input
                    required
                    type="date"
                    value={formData.expiresAt}
                    onChange={(event) => updateForm("expiresAt", event.target.value)}
                  />
                </Field>
              </div>

              <div className="mt-5">
                <p className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Active Modules
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {MODULES.map((module) => (
                    <label
                      key={module}
                      className="flex items-center gap-2 rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                    >
                      <input
                        type="checkbox"
                        checked={formData.activeModules.includes(module)}
                        onChange={() => toggleModule(module)}
                        className="h-4 w-4"
                      />
                      {MODULE_LABELS[module]}
                    </label>
                  ))}
                </div>
              </div>

              {error && (
                <div className="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="mt-6 flex justify-end gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <Button type="button" variant="ghost" onClick={closeModal}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading}>
                  {loading ? "Saving..." : modalMode === "create" ? "Create Organization" : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Password Change Modal */}
      {modalMode === "adminPassword" && selectedOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  Change Admin Password
                </h2>
                <p className="text-sm text-zinc-500">
                  Update the admin password for {selectedOrg.name}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitAdminPassword} className="p-6">
              <div className="space-y-4">
                <div className="rounded-md bg-indigo-50 p-3 dark:bg-indigo-950/20">
                  <p className="text-sm text-indigo-700 dark:text-indigo-300">
                    <strong>Organization:</strong> {selectedOrg.name}
                  </p>
                  <p className="text-sm text-indigo-600 dark:text-indigo-400">
                    <strong>Subdomain:</strong> {selectedOrg.subdomain}
                  </p>
                </div>

                {/* Admin User Info - Read Only */}
                <div className="rounded-md bg-zinc-50 p-3 dark:bg-zinc-800/50">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-1">Admin User</p>
                  {loadingAdminInfo ? (
                    <p className="text-sm text-zinc-400">Loading...</p>
                  ) : adminUserInfo ? (
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {adminUserInfo.name} <span className="text-zinc-500">({adminUserInfo.role})</span>
                      </p>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400">{adminUserInfo.email}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400">No admin user found</p>
                  )}
                </div>

                <Field label="New Password">
                  <div className="relative">
                    <Input
                      required
                      type={showPassword ? "text" : "password"}
                      minLength={8}
                      value={adminPasswordData.newPassword}
                      onChange={(e) =>
                        setAdminPasswordData((current) => ({
                          ...current,
                          newPassword: e.target.value,
                        }))
                      }
                      placeholder="Enter new password (min 8 characters)"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>

                <Field label="Confirm New Password">
                  <div className="relative">
                    <Input
                      required
                      type={showConfirmPassword ? "text" : "password"}
                      minLength={8}
                      value={adminPasswordData.confirmPassword}
                      onChange={(e) =>
                        setAdminPasswordData((current) => ({
                          ...current,
                          confirmPassword: e.target.value,
                        }))
                      }
                      placeholder="Confirm new password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
              </div>

              {error && (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="mt-6 flex justify-end gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <Button type="button" variant="ghost" onClick={closeModal}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading}>
                  {loading ? "Updating..." : "Update Password"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={className}>
      <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </span>
      {children}
    </label>
  );
}

function StatusBadge({ status }: { status: OrgStatus }) {
  const styles = {
    ACTIVE: "bg-[rgba(var(--success),0.1)] text-[rgb(var(--success))]",
    SUSPENDED: "bg-[rgba(var(--warning),0.1)] text-[rgb(var(--warning))]",
    EXPIRED: "bg-[rgba(var(--danger),0.1)] text-[rgb(var(--danger))]",
    ARCHIVED: "bg-[var(--surface-muted)] text-[var(--foreground-muted)]",
  };

  return (
    <span className={`rounded-lg px-3 py-1 text-[10px] font-black uppercase tracking-widest border border-white/10 ${styles[status]}`}>
      {status}
    </span>
  );
}

function ProvisionBadge({ status }: { status: ProvisionStatus }) {
  const styles = {
    PENDING: "bg-[var(--surface-muted)] text-[var(--foreground-muted)]",
    PROVISIONING: "bg-[rgba(var(--info),0.1)] text-[rgb(var(--info))]",
    READY: "bg-[rgba(var(--success),0.1)] text-[rgb(var(--success))]",
    FAILED: "bg-[rgba(var(--danger),0.1)] text-[rgb(var(--danger))]",
  };

  return (
    <span className={`rounded-lg px-3 py-1 text-[10px] font-black uppercase tracking-widest border border-white/10 ${styles[status]}`}>
      {status}
    </span>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-[var(--surface-muted)] p-3 border border-[var(--border)]">
      <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-widest text-[var(--foreground-muted)]">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="mt-1 truncate text-sm font-bold text-[var(--foreground)]">
        {value}
      </p>
    </div>
  );
}
