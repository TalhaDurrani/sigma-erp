import { hasPermission, PERMISSIONS, type Permission } from "@/lib/permissions";
import { hasModule, type ModuleId } from "@/lib/modules";

export type NavGroup = "Workspace" | "People" | "Finance" | "Administration";
export type NavItem = { id: string; label: string; href: string; group: NavGroup; icon: string; module?: ModuleId; permission?: Permission; parent?: string; description: string };
export const NAVIGATION: NavItem[] = [
  { id: "pos", label: "Point of Sale", href: "/pos", group: "Workspace", icon: "receipt", module: "sales", permission: PERMISSIONS.POS_VIEW, description: "Registers, cashier shifts, sales, returns and cash reconciliation" },
  { id: "dashboard", label: "Overview", href: "/dashboard", group: "Workspace", icon: "dashboard", description: "Your organization, people and available modules" },
  { id: "people", label: "People directory", href: "/hr", group: "People", icon: "people", module: "hr", permission: PERMISSIONS.HR_EMPLOYEES_VIEW, description: "Employees, departments and employee profiles" },
  { id: "attendance", label: "Attendance", href: "/hr/attendance", group: "People", icon: "calendar", module: "hr", permission: PERMISSIONS.HR_ATTENDANCE_VIEW, parent: "people", description: "Attendance records and working time" },
  { id: "leave", label: "Leave requests", href: "/hr/leaves", group: "People", icon: "leave", module: "hr", permission: PERMISSIONS.HR_LEAVE_VIEW, parent: "people", description: "Time off, requests and approvals" },
  { id: "people-settings", label: "Leave settings", href: "/hr/settings", group: "People", icon: "settings", module: "hr", permission: PERMISSIONS.HR_LEAVE_MANAGE, parent: "people", description: "Approval sequences and employee entitlements" },
  { id: "accounting", label: "Accounting & Finance", href: "/accounting", group: "Finance", icon: "finance", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, description: "Accounts, ledger entries and financial reports" },
  { id: "journals", label: "Journal preparation", href: "/accounting/journals", group: "Finance", icon: "journal", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, parent: "accounting", description: "Prepare, review, approve and post journals" },
  { id: "journal-tools", label: "Opening & recurring journals", href: "/accounting/tools", group: "Finance", icon: "repeat", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, parent: "accounting", description: "Opening imports, allocations and recurring schedules" },
  { id: "periods", label: "Fiscal periods", href: "/accounting/periods", group: "Finance", icon: "calendar", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, parent: "accounting", description: "Accounting periods and period close controls" },
  { id: "taxes", label: "Taxes", href: "/accounting/taxes", group: "Finance", icon: "receipt", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, parent: "accounting", description: "Effective-dated rules, tax adjustments and posted tax detail" },
  { id: "fx", label: "Foreign exchange", href: "/accounting/fx", group: "Finance", icon: "finance", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, parent: "accounting", description: "Exchange rates, conversion and period-end revaluation" },
  { id: "settlement", label: "Settlement", href: "/accounting/settlement", group: "Finance", icon: "journal", module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW, parent: "accounting", description: "Payment terms, open items and settlement allocations" },
  { id: "mappings", label: "Account mappings", href: "/accounting/mappings", group: "Finance", icon: "mapping", module: "accounting", permission: PERMISSIONS.ACCOUNTING_CONFIG_MANAGE, parent: "accounting", description: "Book-specific account determination" },
  { id: "jobs", label: "Processing jobs", href: "/accounting/jobs", group: "Finance", icon: "jobs", module: "accounting", permission: PERMISSIONS.ACCOUNTING_JOBS_MANAGE, parent: "accounting", description: "Background processing, retries and exceptions" },
  { id: "expenses", label: "Expenses", href: "/expenses", group: "Finance", icon: "receipt", module: "expenses", permission: PERMISSIONS.EXPENSES_VIEW, description: "Expense claims, approvals and reimbursements" },
  { id: "companies", label: "Companies & books", href: "/accounting/companies", group: "Administration", icon: "company", module: "accounting", permission: PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE, description: "Legal companies, books and company memberships" },
  { id: "roles", label: "Roles & permissions", href: "/settings/roles", group: "Administration", icon: "shield", permission: PERMISSIONS.CORE_ROLES_MANAGE, description: "Roles and access permissions" },
];

export function navigationFor(input: { modules: unknown; role: string; permissions: Record<string, boolean> }) {
  const leaveTabs = new Set(["attendance", "leave", "people-settings"]);
  const visible = NAVIGATION.filter(item => {
    const enabled = !item.module || hasModule(input.modules, item.module) || (leaveTabs.has(item.id) && hasModule(input.modules, "leave"));
    return enabled && (!item.permission || (input.permissions["*"] !== false && input.permissions[item.permission] !== false && (input.role === "Admin" || hasPermission(input.permissions, item.permission))));
  });
  const visibleIds = new Set(visible.map(item => item.id));
  return visible.map(item => item.parent && !visibleIds.has(item.parent) ? { ...item, parent: undefined } : item);
}

export function routeInfo(pathname: string) {
  return [...NAVIGATION].sort((a, b) => b.href.length - a.href.length).find(item => pathname === item.href || pathname.startsWith(item.href + "/"));
}

export function navigationBreadcrumbs(pathname: string, allowed: NavItem[]) {
  const item = routeInfo(pathname);
  const crumbs: { label: string; href?: string }[] = [{ label: "Workspace", href: "/dashboard" }];
  if (!item) return [...crumbs, { label: "Page" }];
  if (item.parent) {
    const parent = NAVIGATION.find(p => p.id === item.parent);
    if (parent) crumbs.push({ label: parent.label, href: allowed.some(p => p.id === parent.id) ? parent.href : undefined });
  }
  if (item.id !== "dashboard") crumbs.push({ label: item.label });
  return crumbs;
}
