// src/lib/permissions.ts

// 1. Define the master list of all possible permissions
export const PERMISSIONS = {
  POS_VIEW: "pos.view",
  POS_CASHIER: "pos.cashier",
  POS_MANAGER: "pos.manager",
  // Core administration
  CORE_USERS_VIEW: "core.users.view",
  CORE_USERS_MANAGE: "core.users.manage",
  CORE_BRANCHES_VIEW: "core.branches.view",
  CORE_BRANCHES_MANAGE: "core.branches.manage",
  CORE_ROLES_MANAGE: "core.roles.manage",

  // HR Module
  HR_EMPLOYEES_VIEW: "hr.employees.view",
  HR_EMPLOYEES_MANAGE: "hr.employees.manage",
  HR_DEPARTMENTS_VIEW: "hr.departments.view",
  HR_DEPARTMENTS_MANAGE: "hr.departments.manage",
  HR_ATTENDANCE_VIEW: "hr.attendance.view",
  HR_ATTENDANCE_MANAGE: "hr.attendance.manage",
  HR_LEAVE_VIEW: "hr.leave.view",
  HR_LEAVE_MANAGE: "hr.leave.manage",
  
  // Inventory Module
  INVENTORY_PRODUCTS_VIEW: "inventory.products.view",
  INVENTORY_PRODUCTS_MANAGE: "inventory.products.manage",

  // Invoices
  INVOICE_VIEW: "invoice.view",
  INVOICE_MANAGE: "invoice.manage",

  // Accounting & Finance
  ACCOUNTING_VIEW: "accounting.view",
  ACCOUNTING_CONFIG_MANAGE: "accounting.config.manage",
  ACCOUNTING_COMPANIES_MANAGE: "accounting.companies.manage",
  ACCOUNTING_ACCOUNTS_MANAGE: "accounting.accounts.manage",
  ACCOUNTING_ENTRIES_MANAGE: "accounting.entries.manage",
  ACCOUNTING_PREPARE: "accounting.prepare",
  ACCOUNTING_APPROVE: "accounting.approve",
  ACCOUNTING_JOBS_MANAGE: "accounting.jobs.manage",
  ACCOUNTING_CLOSE: "accounting.close",
  ACCOUNTING_POST: "accounting.post",
  ACCOUNTING_SETTLEMENT_PAY: "accounting.settlement.pay",
  ACCOUNTING_REPORTS_VIEW: "accounting.reports.view",
  ACCOUNTING_BANK_RECONCILE: "accounting.bank.reconcile",

  // Expenses
  EXPENSES_VIEW: "expenses.view",
  EXPENSES_CREATE: "expenses.create",
  EXPENSES_APPROVE: "expenses.approve",
  EXPENSES_POST: "expenses.post",
  EXPENSES_PAY: "expenses.pay",
  EXPENSES_CONFIG_MANAGE: "expenses.config.manage",
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

// 2. Route-to-Permission Mapping for UI Screens (Middleware uses this)
// Add your frontend dashboard URLs here to lock them down automatically
export const ROUTE_PERMISSIONS: Record<string, Permission[]> = {
  "/pos": [PERMISSIONS.POS_VIEW],
  "/api/tenant/pos": [PERMISSIONS.POS_VIEW],
  "/settings/roles": [PERMISSIONS.CORE_ROLES_MANAGE],
  "/api/tenant/roles": [PERMISSIONS.CORE_ROLES_MANAGE],
  "/hr/settings": [PERMISSIONS.HR_LEAVE_MANAGE],
  "/api/tenant/hr/leave-workflows": [PERMISSIONS.HR_LEAVE_MANAGE],
  "/api/tenant/hr/work-calendar": [PERMISSIONS.HR_LEAVE_MANAGE],
  "/api/tenant/hr/leave-accrual": [PERMISSIONS.HR_LEAVE_MANAGE],
  "/hr/attendance": [PERMISSIONS.HR_ATTENDANCE_VIEW],
  "/api/tenant/hr/attendance": [PERMISSIONS.HR_ATTENDANCE_VIEW],
  "/hr/leaves": [PERMISSIONS.HR_LEAVE_VIEW],
  "/api/tenant/hr/leaves": [PERMISSIONS.HR_LEAVE_VIEW],
  "/api/tenant/hr/employees": [PERMISSIONS.HR_EMPLOYEES_VIEW],
  "/api/tenant/hr/departments": [PERMISSIONS.HR_DEPARTMENTS_VIEW],
  "/hr/employees": [PERMISSIONS.HR_EMPLOYEES_VIEW],
  "/hr/departments": [PERMISSIONS.HR_DEPARTMENTS_VIEW],
  "/inventory/products": [PERMISSIONS.INVENTORY_PRODUCTS_VIEW],
  "/accounting/periods": [PERMISSIONS.ACCOUNTING_VIEW],
  "/accounting/companies": [PERMISSIONS.ACCOUNTING_VIEW],
  "/accounting/taxes": [PERMISSIONS.ACCOUNTING_VIEW],
  "/accounting/fx": [PERMISSIONS.ACCOUNTING_VIEW],
  "/accounting/settlement": [PERMISSIONS.ACCOUNTING_VIEW],
  "/api/tenant/accounting/periods": [PERMISSIONS.ACCOUNTING_VIEW],
  "/accounting": [PERMISSIONS.ACCOUNTING_VIEW],
  "/api/tenant/accounting": [PERMISSIONS.ACCOUNTING_VIEW],
  "/expenses": [PERMISSIONS.EXPENSES_VIEW],
  "/api/tenant/expenses": [PERMISSIONS.EXPENSES_VIEW],
};

// 3. Helper to check if a path matches a protected route rule
export function getRequiredPermissionsForRoute(pathname: string): Permission[] | null {
  for (const [route, perms] of Object.entries(ROUTE_PERMISSIONS).sort(([a], [b]) => b.length - a.length)) {
    if (pathname === route || pathname.startsWith(`${route}/`)) {
      return perms;
    }
  }
  return null;
}

// 4. Helper to merge Role permissions and Custom User permissions
export function mergePermissions(
  rolePermissions: Record<string, boolean> | unknown,
  customPermissions: Record<string, boolean> | unknown
): Record<string, boolean> {
  const rolePerms = (rolePermissions as Record<string, boolean>) || {};
  const customPerms = (customPermissions as Record<string, boolean>) || {};
  
  return {
    ...rolePerms,
    ...customPerms,
  };
}

export function hasPermission(
  permissions: Record<string, boolean> | null | undefined,
  permission: Permission
): boolean {
  if (permissions?.[permission] === false) return false;
  if (permissions?.["*"] === true) return true;
  if (permissions?.[permission] === true) return true;
  if (permission === PERMISSIONS.POS_VIEW && (permissions?.[PERMISSIONS.POS_CASHIER] === true || permissions?.[PERMISSIONS.POS_MANAGER] === true)) return true;
  if (permission === PERMISSIONS.ACCOUNTING_VIEW && Object.values(PERMISSIONS).some(key => key.startsWith("accounting.") && permissions?.[key] === true)) return true;
  if (permission === PERMISSIONS.EXPENSES_VIEW && Object.values(PERMISSIONS).some(key => key.startsWith("expenses.") && permissions?.[key] === true)) return true;

  const managingPermissionFor: Partial<Record<Permission, Permission>> = {
    [PERMISSIONS.ACCOUNTING_PREPARE]: PERMISSIONS.ACCOUNTING_ENTRIES_MANAGE,
    [PERMISSIONS.CORE_USERS_VIEW]: PERMISSIONS.CORE_USERS_MANAGE,
    [PERMISSIONS.CORE_BRANCHES_VIEW]: PERMISSIONS.CORE_BRANCHES_MANAGE,
    [PERMISSIONS.HR_EMPLOYEES_VIEW]: PERMISSIONS.HR_EMPLOYEES_MANAGE,
    [PERMISSIONS.HR_DEPARTMENTS_VIEW]: PERMISSIONS.HR_DEPARTMENTS_MANAGE,
    [PERMISSIONS.HR_ATTENDANCE_VIEW]: PERMISSIONS.HR_ATTENDANCE_MANAGE,
    [PERMISSIONS.HR_LEAVE_VIEW]: PERMISSIONS.HR_LEAVE_MANAGE,
    [PERMISSIONS.INVENTORY_PRODUCTS_VIEW]: PERMISSIONS.INVENTORY_PRODUCTS_MANAGE,
    [PERMISSIONS.INVOICE_VIEW]: PERMISSIONS.INVOICE_MANAGE,
    [PERMISSIONS.ACCOUNTING_VIEW]: PERMISSIONS.ACCOUNTING_ENTRIES_MANAGE,
    [PERMISSIONS.ACCOUNTING_REPORTS_VIEW]: PERMISSIONS.ACCOUNTING_ENTRIES_MANAGE,
    [PERMISSIONS.EXPENSES_VIEW]: PERMISSIONS.EXPENSES_APPROVE,
    [PERMISSIONS.EXPENSES_CREATE]: PERMISSIONS.EXPENSES_APPROVE,
  };

  const managingPermission = managingPermissionFor[permission];
  return managingPermission ? permissions?.[managingPermission] === true : false;
}
