import type { TenantRouteContext } from "@/lib/api-utils";
import { hasModule } from "@/lib/modules";
import { workspaceAllowed, type getWorkspace } from "@/modules/workspace/context";

type Workspace = NonNullable<Awaited<ReturnType<typeof getWorkspace>>>;
export type RecordKind = "employee" | "journal" | "expense";
export type WorkspaceRecord = { id: string; kind: RecordKind; title: string; subtitle: string; href: string; fields?: { label: string; value: string }[]; lines?: { label: string; value: string }[] };

export async function workspaceRecords(context: TenantRouteContext, workspace: Workspace, options: { query?: string; id?: string; kind?: RecordKind }) {
  const { tenantPrisma, orgId, currentUser } = context, { companyId, branchId, bookId } = workspace;
  const branches = currentUser.roleName === "Admin" ? (workspace.companies.find(c => c.id === companyId)?.branches.map(b => b.id) ?? []) : [branchId];
  const allowed = (permission: Parameters<typeof workspaceAllowed>[2]) => workspaceAllowed(context, workspace.restrictions, permission);
  const q = options.query ?? "", results: WorkspaceRecord[] = [];
  const href = (base: string, kind: RecordKind, id: string) => `${base}?record=${kind}&recordId=${encodeURIComponent(id)}`;
  const matchId = options.id ? { id: options.id } : {};
  const lookups: Promise<void>[] = [];
  if ((!options.kind || options.kind === "employee") && hasModule(context.org.activeModules, "hr") && allowed("hr.employees.view")) lookups.push((async () => {
    const rows = await tenantPrisma.employeeProfile.findMany({ where: { organizationId: orgId, deletedAt: null, branchId: { in: branches }, ...matchId, user: { deletedAt: null, ...(options.id ? {} : { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] }) } }, select: { id: true, departmentLookup: { select: { name: true } }, designationLookup: { select: { name: true } }, joiningDate: true, user: { select: { name: true, email: true, status: true } }, branch: { select: { name: true } } }, take: 8, orderBy: { user: { name: "asc" } } });
    results.push(...rows.map(r => ({ id: r.id, kind: "employee" as const, title: r.user.name, subtitle: `Employee · ${r.branch?.name ?? ""}`, href: href("/hr", "employee", r.id), ...(options.id ? { fields: [{ label: "Email", value: r.user.email }, { label: "Branch", value: r.branch?.name ?? "—" }, { label: "Department", value: r.departmentLookup?.name ?? "—" }, { label: "Designation", value: r.designationLookup?.name ?? "—" }, { label: "Status", value: r.user.status }, { label: "Joined", value: r.joiningDate.toISOString().slice(0, 10) }] } : {}) })));
  })());
  if ((!options.kind || options.kind === "journal") && hasModule(context.org.activeModules, "accounting") && allowed("accounting.view") && bookId) lookups.push((async () => {
    const rows = await tenantPrisma.journalEntry.findMany({ where: { organizationId: orgId, companyId, bookId, ...matchId, ...(currentUser.roleName === "Admin" ? {} : { branchId }), ...(options.id ? {} : { OR: [{ entryNumber: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { reference: { contains: q, mode: "insensitive" } }] }) }, select: { id: true, entryNumber: true, description: true, reference: true, date: true, status: true, journalItems: { take: options.id ? 100 : 0, select: { id: true, debit: true, credit: true, currency: true, account: { select: { code: true, name: true } } } } }, take: 8, orderBy: [{ date: "desc" }, { id: "desc" }] });
    results.push(...rows.map(r => ({ id: r.id, kind: "journal" as const, title: r.entryNumber ?? "Draft journal", subtitle: `Journal · ${r.description ?? ""}`, href: href("/accounting", "journal", r.id), ...(options.id ? { fields: [{ label: "Description", value: r.description ?? "—" }, { label: "Reference", value: r.reference ?? "—" }, { label: "Date", value: r.date.toISOString().slice(0, 10) }, { label: "Status", value: r.status }], lines: r.journalItems.map(l => ({ label: `${l.account.code} · ${l.account.name}`, value: `Debit ${l.debit.toString()} / Credit ${l.credit.toString()} ${l.currency}` })) } : {}) })));
  })());
  if ((!options.kind || options.kind === "expense") && hasModule(context.org.activeModules, "expenses") && allowed("expenses.view")) lookups.push((async () => {
    const rows = await tenantPrisma.expenseReport.findMany({ where: { organizationId: orgId, branchId: { in: branches }, ...matchId, ...(currentUser.roleName === "Admin" || allowed("expenses.post") || allowed("expenses.pay") ? {} : { OR: [{ employeeUserId: currentUser.id }, { responsibleId: currentUser.id }] }), ...(options.id ? {} : { title: { contains: q, mode: "insensitive" } }) }, select: { id: true, title: true, status: true, totalAmount: true, currency: true, createdAt: true, expenses: { take: options.id ? 100 : 0, select: { title: true, amount: true, currency: true } } }, take: 8, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    results.push(...rows.map(r => ({ id: r.id, kind: "expense" as const, title: r.title, subtitle: `Expense · ${r.currency} ${r.totalAmount.toString()} · ${r.status}`, href: href("/expenses", "expense", r.id), ...(options.id ? { fields: [{ label: "Status", value: r.status }, { label: "Total", value: `${r.currency} ${r.totalAmount.toString()}` }, { label: "Created", value: r.createdAt.toISOString().slice(0, 10) }], lines: r.expenses.map(l => ({ label: l.title, value: `${l.currency} ${l.amount.toString()}` })) } : {}) })));
  })());
  await Promise.all(lookups);
  return results.sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title));
}
