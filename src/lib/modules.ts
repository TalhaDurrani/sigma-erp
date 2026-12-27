export const MODULES = [
  "hr",
  "payroll",
  "recruitment",
  "performance",
  "leave",
  "assets",
  "expenses",
  "accounting",
  "inventory",
  "purchasing",
  "sales",
  "crm",
  "projects",
  "fleet",
] as const;

export type ModuleId = (typeof MODULES)[number];

export const MODULE_LABELS: Record<ModuleId, string> = {
  hr: "HR & Employees",
  payroll: "Payroll",
  recruitment: "Recruitment",
  performance: "Performance Management",
  leave: "Leave & Attendance",
  assets: "Assets Management",
  expenses: "Expenses",
  accounting: "Accounting & Finance",
  inventory: "Inventory & Stock",
  purchasing: "Purchasing",
  sales: "Sales & Invoicing",
  crm: "CRM",
  projects: "Projects & Tasks",
  fleet: "Fleet Management",
};

const MODULE_SET = new Set<string>(MODULES);

export function normalizeModules(value: unknown): ModuleId[] {
  if (!Array.isArray(value)) return [];

  const modules = [...new Set(value)].filter((module): module is ModuleId => {
    return typeof module === "string" && MODULE_SET.has(module);
  });
  if (modules.includes("expenses") && !modules.includes("accounting")) modules.push("accounting");
  return modules;
}

export function hasModule(value: unknown, module: ModuleId): boolean {
  return normalizeModules(value).includes(module);
}
