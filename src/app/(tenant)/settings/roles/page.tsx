"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PERMISSIONS } from "@/lib/permissions";

const permissionGroups = {
  "Point of Sale": [
    { label: "View POS", value: PERMISSIONS.POS_VIEW },
    { label: "Operate Cashier Shifts", value: PERMISSIONS.POS_CASHIER },
    { label: "Manage Registers, Refunds and Reconciliation", value: PERMISSIONS.POS_MANAGER },
  ],
  "Core Administration": [
    { label: "View Users", value: PERMISSIONS.CORE_USERS_VIEW },
    { label: "Manage Users", value: PERMISSIONS.CORE_USERS_MANAGE },
    { label: "View Branches", value: PERMISSIONS.CORE_BRANCHES_VIEW },
    { label: "Manage Branches", value: PERMISSIONS.CORE_BRANCHES_MANAGE },
    { label: "Manage Roles", value: PERMISSIONS.CORE_ROLES_MANAGE },
  ],
  "Human Resources": [
    { label: "View Employees", value: PERMISSIONS.HR_EMPLOYEES_VIEW },
    { label: "Manage Employees", value: PERMISSIONS.HR_EMPLOYEES_MANAGE },
    { label: "View Departments", value: PERMISSIONS.HR_DEPARTMENTS_VIEW },
    { label: "Manage Departments", value: PERMISSIONS.HR_DEPARTMENTS_MANAGE },
    { label: "View Attendance", value: PERMISSIONS.HR_ATTENDANCE_VIEW },
    { label: "Manage Attendance", value: PERMISSIONS.HR_ATTENDANCE_MANAGE },
    { label: "View Leave", value: PERMISSIONS.HR_LEAVE_VIEW },
    { label: "Manage Leave", value: PERMISSIONS.HR_LEAVE_MANAGE },
  ],
  "Inventory": [
    { label: "View Products", value: PERMISSIONS.INVENTORY_PRODUCTS_VIEW },
    { label: "Manage Products", value: PERMISSIONS.INVENTORY_PRODUCTS_MANAGE },
  ],
  "Sales & Invoicing": [
    { label: "View Invoices", value: PERMISSIONS.INVOICE_VIEW },
    { label: "Manage Invoices", value: PERMISSIONS.INVOICE_MANAGE },
  ],
  "Accounting & Finance": [
    { label: "View Accounting", value: PERMISSIONS.ACCOUNTING_VIEW },
    { label: "Prepare Finance Documents", value: PERMISSIONS.ACCOUNTING_PREPARE },
    { label: "Approve Finance Documents", value: PERMISSIONS.ACCOUNTING_APPROVE },
    { label: "Post Approved Finance Documents", value: PERMISSIONS.ACCOUNTING_POST },
    { label: "Post and Reverse Settlements", value: PERMISSIONS.ACCOUNTING_SETTLEMENT_PAY },
    { label: "Close and Reopen Periods", value: PERMISSIONS.ACCOUNTING_CLOSE },
    { label: "View Financial Reports", value: PERMISSIONS.ACCOUNTING_REPORTS_VIEW },
    { label: "Manage Accounts", value: PERMISSIONS.ACCOUNTING_ACCOUNTS_MANAGE },
    { label: "Configure Accounting", value: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE },
    { label: "Manage Companies and Memberships", value: PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE },
    { label: "Manage Jobs and Retries", value: PERMISSIONS.ACCOUNTING_JOBS_MANAGE },
    { label: "Reconcile Bank Transactions", value: PERMISSIONS.ACCOUNTING_BANK_RECONCILE },
    { label: "Legacy Journal Management", value: PERMISSIONS.ACCOUNTING_ENTRIES_MANAGE },
  ],
  "Expenses": [
    { label: "View Expenses", value: PERMISSIONS.EXPENSES_VIEW },
    { label: "Prepare Expense Claims", value: PERMISSIONS.EXPENSES_CREATE },
    { label: "Approve Expense Claims", value: PERMISSIONS.EXPENSES_APPROVE },
    { label: "Post Expense Claims", value: PERMISSIONS.EXPENSES_POST },
    { label: "Pay Reimbursements", value: PERMISSIONS.EXPENSES_PAY },
    { label: "Configure Expense Categories", value: PERMISSIONS.EXPENSES_CONFIG_MANAGE },
  ],
};

interface RoleRecord {
  id: string;
  name: string;
  isSystem: boolean;
  permissions: Record<string, boolean>;
  _count?: { users: number };
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Form State
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null);
  const [roleName, setRoleName] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<Record<string, boolean>>({});

  const fetchRoles = useCallback(async () => {
    try {
      const res = await fetch("/api/tenant/roles");
      const data = await res.json();
      if (data.roles) setRoles(data.roles);
    } catch (error) {
      console.error("Failed to fetch roles", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchRoles();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchRoles]);

  const handleCheckboxChange = (permValue: string, checked: boolean) => {
    setSelectedPermissions(prev => ({ ...prev, [permValue]: checked }));
  };

  // Open modal for CREATING
  const openCreateModal = () => {
    setEditingRole(null);
    setRoleName("");
    setSelectedPermissions({});
    setIsModalOpen(true);
  };

  // Open modal for EDITING
  const openEditModal = (role: RoleRecord) => {
    setEditingRole(role);
    setRoleName(role.name);
    // Parse the JSON object from the database into our state
    setSelectedPermissions(role.permissions ?? {});
    setIsModalOpen(true);
  };

  // Handle both Create and Edit submission
  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleanPermissions = Object.fromEntries(
        Object.entries(selectedPermissions).filter(([, value]) => value)
      );

      const url = editingRole ? `/api/tenant/roles/${editingRole.id}` : "/api/tenant/roles";
      const method = editingRole ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: roleName, permissions: cleanPermissions }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        void fetchRoles();
      } else {
        const errorData = await res.json();
        alert(`Error: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Error saving role", error);
    }
  };

  // Handle Deletion
  const handleDeleteRole = async (id: string) => {
    if (!confirm("Are you sure you want to delete this custom role?")) return;

    try {
      const res = await fetch(`/api/tenant/roles/${id}`, { method: "DELETE" });
      if (res.ok) {
        void fetchRoles();
      } else {
        const errorData = await res.json();
        alert(`Error: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Error deleting role", error);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Roles & Permissions</h1>
          <p className="text-sm text-gray-500">Manage access levels for your organization.</p>
        </div>
        <Button onClick={openCreateModal}>+ Create Custom Role</Button>
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-lg shadow-sm overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b bg-gray-50 dark:bg-zinc-800 text-sm">
              <th className="p-4 font-semibold">Role Name</th>
              <th className="p-4 font-semibold">Type</th>
              <th className="p-4 font-semibold">Assigned Users</th>
              <th className="p-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="p-4 text-center text-sm text-gray-500">Loading roles...</td></tr>
            ) : roles.map((role) => (
              <tr key={role.id} className="border-b last:border-0 hover:bg-gray-50 dark:hover:bg-zinc-800/50 transition-colors">
                <td className="p-4 font-medium">{role.name}</td>
                <td className="p-4">
                  {role.isSystem ? (
                    <span className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded text-xs font-semibold">System</span>
                  ) : (
                    <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded text-xs font-semibold">Custom</span>
                  )}
                </td>
                <td className="p-4 text-sm">{role._count?.users || 0} users</td>
                <td className="p-4 text-right space-x-2">
                  {/* Hide Edit/Delete if it is a System Role */}
                  {!role.isSystem && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openEditModal(role)}>
                        Edit
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => handleDeleteRole(role.id)}>
                        Delete
                      </Button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg max-w-3xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">{editingRole ? "Edit Role" : "Create Custom Role"}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-800 dark:hover:text-white text-xl">✕</button>
            </div>

            <form onSubmit={handleSaveRole}>
              <div className="mb-8">
                <label className="block text-sm font-semibold mb-2">Role Name</label>
                <Input 
                  required 
                  placeholder="e.g., Senior HR Manager" 
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="max-w-md"
                />
              </div>

              <h3 className="font-semibold text-lg mb-4 border-b pb-2">Assign Permissions</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                {Object.entries(permissionGroups).map(([groupName, perms]) => (
                  <div key={groupName} className="bg-gray-50 dark:bg-zinc-800/50 p-4 rounded-lg border">
                    <h4 className="font-bold mb-3 text-sm text-gray-700 dark:text-gray-300 uppercase tracking-wider">{groupName}</h4>
                    <div className="space-y-3">
                      {perms.map((perm) => (
                        <label key={perm.value} className="flex items-center space-x-3 text-sm cursor-pointer hover:opacity-80">
                          <input 
                            type="checkbox" 
                            className="rounded border-gray-300 text-black focus:ring-black w-4 h-4"
                            checked={!!selectedPermissions[perm.value]}
                            onChange={(e) => handleCheckboxChange(perm.value, e.target.checked)}
                          />
                          <span>{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button type="submit">{editingRole ? "Save Changes" : "Create Role"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
