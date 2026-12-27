import { PERMISSIONS } from "@/lib/permissions";
import { leaveAccess, leaveActions, leaveEntitlements, reviewerStep, untrackedLeave } from "@/modules/hr/leave";
import { auditTime, lockLeave, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_VIEW, async context => {
    const { tenantPrisma, scope, currentUser } = context;
    const body = await readTimeBody(request);
    const { id } = await params;
    const action = body.action;
    if (action !== "APPROVE" && action !== "REJECT" && action !== "CANCEL") throw new TimeError("Choose approve, reject, or cancel");
    const note = typeof body.rejectionNote === "string" ? body.rejectionNote.trim() : "";
    if (note.length > 1000) throw new TimeError("The rejection note cannot exceed 1,000 characters");
    const result = await tenantPrisma.$transaction(async tx => {
      await lockLeave(tx, scope.organizationId);
      const leave = await tx.leaveRequest.findFirst({ where: { id, ...scope, employee: { organizationId: scope.organizationId } }, include: leaveAccess });
      if (!leave) throw new TimeError("Leave request not found", 404);
      const actions = leaveActions(context, leave);
      if (!actions.canRead) throw new TimeError("Leave request not found", 404);
      if (leave.status !== "PENDING") throw new TimeError("Only pending leave requests can be changed", 409);
      if (action === "CANCEL" ? !actions.canCancel : !actions.canAct) throw new TimeError("You cannot take this action on the request", 403);
      if (action !== "CANCEL" && (leave.workflow?.approverIds.length ?? 0) > 1 && !Number.isInteger(body.expectedStep)) {
        throw new TimeError("The current approval step is required");
      }
      if (body.expectedStep !== undefined && body.expectedStep !== leave.currentStep) throw new TimeError("The approval step changed. Refresh and try again.", 409);

      const next = reviewerStep(leave.workflow?.approverIds ?? [], leave.currentStep + 1, leave.employee.userId);
      const status = action === "CANCEL" ? "CANCELLED" : action === "REJECT" ? "REJECTED" : next.approverId ? "PENDING" : "APPROVED";
      if (status === "APPROVED" && !untrackedLeave(leave.type)) {
        const entitlements = await leaveEntitlements(tx, context, { ...leave, excludeId: leave.id });
        for (const balance of entitlements) {
          await tx.leaveBalance.update({ where: { id: balance.id }, data: { used: { increment: balance.days } } });
        }
      }
      const currentStep = status === "PENDING" ? next.index : leave.currentStep;
      await tx.leaveRequest.update({ where: { id }, data: {
        status, currentStep, approvedById: status === "APPROVED" ? currentUser.id : null, rejectionNote: status === "REJECTED" ? note || null : null,
      } });
      await auditTime(tx, context, action, "LeaveRequest", id, { step: leave.currentStep, status });
      return { success: true, status, currentStep };
    });
    return Response.json(result);
  });
}
