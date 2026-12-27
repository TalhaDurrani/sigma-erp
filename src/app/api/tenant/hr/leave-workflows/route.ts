import { PERMISSIONS } from "@/lib/permissions";
import { auditTime, canReviewLeave, leaveApprovers, lockLeave, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";

export async function GET(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope } = context;
    const canSetDefault = context.currentUser.roleName === "Admin" && context.isDefaultCompany;
    const [workflows, departments, users] = await Promise.all([
      tenantPrisma.leaveWorkflow.findMany({ where: { organizationId: scope.organizationId, OR: [
        { department: { branchId: scope.branchId, organizationId: scope.organizationId } },
        ...(canSetDefault ? [{ departmentId: null }] : []),
      ] }, select: { id: true, departmentId: true, approverIds: true }, orderBy: { createdAt: "asc" } }),
      tenantPrisma.department.findMany({ where: scope, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      tenantPrisma.user.findMany({
        where: leaveApprovers(context), select: { id: true, name: true, role: { select: { name: true, permissions: true } }, customPermissions: true,
          companyMemberships: { where: { companyId: context.companyId, isActive: true }, select: { permissions: true } } }, orderBy: { name: "asc" },
      }),
    ]);
    return Response.json({ workflows, departments, canSetDefault, users: users.filter(user => {
      const restrictions = user.companyMemberships[0]?.permissions as Record<string, boolean> | undefined;
      return restrictions?.["*"] !== false && restrictions?.[PERMISSIONS.HR_LEAVE_VIEW] !== false && canReviewLeave(user, PERMISSIONS.HR_LEAVE_VIEW);
    }).map(({ id, name, role }) => ({ id, name, role: role.name })) });
  });
}

export async function POST(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope } = context;
    const body = await readTimeBody(request);
    const departmentId = typeof body.departmentId === "string" && body.departmentId ? body.departmentId : null;
    const ids = body.approverIds;
    if (!Array.isArray(ids) || ids.length > 20 || !ids.every((id): id is string => typeof id === "string" && id.length > 0) || new Set(ids).size !== ids.length) {
      throw new TimeError("Provide up to 20 distinct approvers");
    }
    if (!departmentId && !(context.currentUser.roleName === "Admin" && context.isDefaultCompany)) throw new TimeError("Select a department in this branch", 403);
    const workflow = await tenantPrisma.$transaction(async tx => {
      await lockLeave(tx, scope.organizationId);
      if (departmentId && !await tx.department.findFirst({ where: { ...scope, id: departmentId }, select: { id: true } })) {
        throw new TimeError("Department not found in this branch", 404);
      }
      const users = await tx.user.findMany({
        where: { ...leaveApprovers(context), id: { in: ids } }, select: {
          id: true, role: { select: { name: true, permissions: true } }, customPermissions: true,
          companyMemberships: { where: { companyId: context.companyId, isActive: true }, select: { permissions: true } },
        },
      });
      if (users.length !== ids.length || users.some(user => {
        const restrictions = user.companyMemberships[0]?.permissions as Record<string, boolean> | undefined;
        return restrictions?.["*"] === false || restrictions?.[PERMISSIONS.HR_LEAVE_VIEW] === false || !canReviewLeave(user, PERMISSIONS.HR_LEAVE_VIEW);
      })) throw new TimeError("Every approver needs leave access in this branch");
      const existing = await tx.leaveWorkflow.findFirst({
        where: { organizationId: scope.organizationId, departmentId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      if (existing && JSON.stringify(existing.approverIds) === JSON.stringify(ids)) return existing;
      if (existing && await tx.leaveRequest.count({ where: { organizationId: scope.organizationId, workflowId: existing.id, status: "PENDING" } })) {
        throw new TimeError("Resolve pending requests before changing their approval sequence", 409);
      }
      const saved = existing
        ? await tx.leaveWorkflow.update({ where: { id: existing.id }, data: { approverIds: ids } })
        : await tx.leaveWorkflow.create({ data: { organizationId: scope.organizationId, departmentId, approverIds: ids } });
      await auditTime(tx, context, "CONFIGURE", "LeaveWorkflow", saved.id, { departmentId, approverIds: ids });
      return saved;
    });
    return Response.json({ workflow });
  });
}
