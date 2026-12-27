import { LeaveType, type Prisma } from "../../../prisma/generated/tenant";
import { PERMISSIONS } from "@/lib/permissions";
import { canReviewLeave, leaveApprovers, type TimeContext, TimeError } from "./time-context";
import { canDecideLeave } from "./time-and-leave.cjs";
import { chargeByYear } from "./work-calendar.cjs";

export const leaveTypes = new Set<string>(Object.values(LeaveType));
export const untrackedLeave = (type: string) => type === "WFH" || type === "UNPAID";

export const leaveAccess = {
  employee: { select: { userId: true, user: { select: { name: true } }, departmentLookup: { select: { name: true } } } },
  workflow: { select: { approverIds: true } },
  approvedBy: { select: { id: true, name: true } },
} satisfies Prisma.LeaveRequestInclude;

type LeaveWithAccess = Prisma.LeaveRequestGetPayload<{ include: typeof leaveAccess }>;

export function reviewerStep(approvers: string[], step: number, ownerId: string) {
  const next = approvers.findIndex((id, index) => index >= step && id !== ownerId);
  return { index: next, approverId: next < 0 ? null : approvers[next] };
}

export function leaveActions(context: TimeContext, leave: LeaveWithAccess) {
  const actorId = context.currentUser.id;
  const ownerId = leave.employee.userId;
  const { approverId } = reviewerStep(leave.workflow?.approverIds ?? [], leave.currentStep, ownerId);
  const canManage = context.can(PERMISSIONS.HR_LEAVE_MANAGE);
  return {
    approverId, canRead: actorId === ownerId || canManage || (leave.status === "PENDING" && actorId === approverId),
    canAct: leave.status === "PENDING" && canDecideLeave({
      ownerId, approverId, actorId, canManage, isAdmin: canManage && context.currentUser.roleName === "Admin",
    }),
    canCancel: leave.status === "PENDING" && (actorId === ownerId || canManage),
  };
}

export async function configuredWorkflow(tx: Prisma.TransactionClient, context: TimeContext, departmentId: string | null, ownerId: string) {
  const applicable = await tx.leaveWorkflow.findMany({
    where: { organizationId: context.orgId, OR: [
      ...(departmentId ? [{ departmentId, department: { branchId: context.scope.branchId, organizationId: context.orgId } }] : []),
      ...(context.isDefaultCompany ? [{ departmentId: null }] : []),
    ] }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const workflow = applicable.find(item => item.departmentId === departmentId) ?? applicable.find(item => item.departmentId === null);
  if (!workflow?.approverIds.length) return null;
  const first = reviewerStep(workflow.approverIds, 0, ownerId);
  const reviewers = workflow.approverIds.filter(id => id !== ownerId);
  if (!reviewers.length) return null;
  const approvalUsers = await tx.user.findMany({
    where: { ...leaveApprovers(context), id: { in: reviewers } },
    select: { id: true, role: { select: { name: true, permissions: true } }, customPermissions: true,
      companyMemberships: { where: { companyId: context.companyId, isActive: true }, select: { permissions: true } } },
  });
  const active = approvalUsers.filter(user => {
    const restrictions = user.companyMemberships[0]?.permissions as Record<string, boolean> | undefined;
    return restrictions?.["*"] !== false && restrictions?.[PERMISSIONS.HR_LEAVE_VIEW] !== false && canReviewLeave(user, PERMISSIONS.HR_LEAVE_VIEW);
  });
  if (!active.length && workflow.departmentId === null) return null;
  if (active.length !== reviewers.length) throw new TimeError("The approval workflow includes a reviewer without leave access in this branch. Ask HR to update the workflow.", 409);
  return { id: workflow.id, step: first.index };
}

export async function leaveEntitlements(tx: Prisma.TransactionClient, context: TimeContext, input: {
  employeeId: string; type: string; startDate: Date; endDate: Date; isHalfDay: boolean; workDates?: unknown; excludeId?: string;
}) {
  const { employeeId, type, startDate, endDate, excludeId } = input;
  const segments = chargeByYear(input);
  if (!excludeId && await tx.hrLeaveAccrualGrant.findFirst({
    where: { ...context.scope, employeeId, leaveType: type as LeaveType, carryForward: { gt: 0 },
      periodStart: { in: segments.flatMap(([year]) => Array.from({ length: 12 }, (_, month) => new Date(Date.UTC(year + 1, month, 1)))) } },
    select: { id: true },
  })) throw new TimeError("This leave year has already been carried forward. Ask HR about a balance correction.", 409);
  const balances = await tx.leaveBalance.findMany({
    where: {
      ...context.scope, employeeId, year: { in: segments.map(([year]) => year) },
      policy: { organizationId: context.orgId, leaveType: type, OR: [{ branchId: context.scope.branchId }, ...(context.isDefaultCompany ? [{ branchId: null }] : [])] },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { policy: { select: { branchId: true } } },
  });
  const pending = excludeId ? [] : await tx.leaveRequest.findMany({
    where: { ...context.scope, employeeId, type: type as LeaveType, status: "PENDING",
      startDate: { lt: new Date(Date.UTC(endDate.getUTCFullYear() + 1, 0, 1)) },
      endDate: { gte: new Date(Date.UTC(startDate.getUTCFullYear(), 0, 1)) },
    }, select: { startDate: true, endDate: true, isHalfDay: true, workDates: true },
  });
  return segments.map(([year, days]) => {
    const candidates = balances.filter(balance => balance.year === year);
    const balance = candidates.find(candidate => candidate.policy.branchId === context.scope.branchId) ?? candidates[0];
    const reserved = pending.reduce((sum, leave) => sum + (chargeByYear(leave).find(([entry]) => entry === year)?.[1] ?? 0), 0);
    const available = balance ? Number((balance.allocated + balance.carryForward - balance.used - reserved).toFixed(8)) : 0;
    if (!balance || !Number.isFinite(available) || available < days) {
      throw new TimeError("Insufficient " + type.toLowerCase() + " leave for " + year + ". Choose unpaid leave or ask HR to review the entitlement.", 409);
    }
    return { id: balance.id, days };
  });
}
