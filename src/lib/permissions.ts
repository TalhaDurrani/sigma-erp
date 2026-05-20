// src/lib/permissions.ts

// 1. Define the master list of all possible permissions
export const PERMISSIONS = {
  // HR Module
  HR_EMPLOYEES_VIEW: "hr.employees.view",
  HR_EMPLOYEES_MANAGE: "hr.employees.manage",
  HR_DEPARTMENTS_VIEW: "hr.departments.view",
  HR_DEPARTMENTS_MANAGE: "hr.departments.manage",
  
  // Inventory Module
  INVENTORY_PRODUCTS_VIEW: "inventory.products.view",
  INVENTORY_PRODUCTS_MANAGE: "inventory.products.manage",

  // Invoices
  INVOICE_VIEW: "invoice.view",
  INVOICE_MANAGE: "invoice.manage",
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

// 2. Route-to-Permission Mapping for UI Screens (Middleware uses this)
// Add your frontend dashboard URLs here to lock them down automatically
export const ROUTE_PERMISSIONS: Record<string, Permission[]> = {
  "/hr/employees": [PERMISSIONS.HR_EMPLOYEES_VIEW],
  "/hr/departments": [PERMISSIONS.HR_DEPARTMENTS_VIEW],
  "/inventory/products": [PERMISSIONS.INVENTORY_PRODUCTS_VIEW],
};

// 3. Helper to check if a path matches a protected route rule
export function getRequiredPermissionsForRoute(pathname: string): Permission[] | null {
  for (const [route, perms] of Object.entries(ROUTE_PERMISSIONS)) {
    // We check if the pathname includes the route (handles /dashboard/hr/employees etc)
    if (pathname.includes(route)) {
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