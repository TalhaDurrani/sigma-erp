import type { Prisma } from "../../../prisma/generated/tenant";
import { withTenantRoute, type TenantRouteContext } from "@/lib/api-utils";
import { hasModule } from "@/lib/modules";
import { hasPermission, type Permission } from "@/lib/permissions";
import { workspaceAllowed } from "@/modules/workspace/context";

export type TimeContext = TenantRouteContext & {
  scope: { organizationId: string; branchId: string };
  companyId: string;
  timezone: string;
  isDefaultCompany: boolean;
  can: (permission: Permission) => boolean;
};

export class TimeError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function withTimeRoute(request: Request, permission: Permission, handler: (context: TimeContext) => Promise<Response>) {
  return withTenantRoute(request, { mutation: request.method !== "GET" }, async context => {
    if (!hasModule(context.org.activeModules, "hr") && !hasModule(context.org.activeModules, "leave")) {
      return Response.json({ error: "Leave & Attendance is not active" }, { status: 403 });
    }
    const { tenantPrisma, orgId, currentUser, session } = context;
    const branchId = currentUser.roleName === "Admin" ? session.branchId : currentUser.branchId;
    if (!branchId) return Response.json({ error: "Select a branch to continue" }, { status: 403 });
    const membership = await tenantPrisma.companyMembership.findFirst({
      where: { organizationId: orgId, userId: currentUser.id, isActive: true, ...(session.companyId ? { companyId: session.companyId } : {}), company: {
        organizationId: orgId, branches: { some: { id: branchId, organizationId: orgId, status: "ACTIVE" } },
      } },
      select: { companyId: true, permissions: true, company: { select: { timezone: true, isDefault: true } } },
    });
    const restrictions = (membership?.permissions ?? {}) as Record<string, boolean>;
    const can = (key: Permission) => workspaceAllowed(context, restrictions, key);
    if (!membership || !can(permission)) return Response.json({ error: "Forbidden in this workspace" }, { status: 403 });
    try {
      return await handler({ ...context, scope: { organizationId: orgId, branchId }, companyId: membership.companyId,
        timezone: membership.company.timezone, isDefaultCompany: membership.company.isDefault, can });
    } catch (error) {
      if (error instanceof TimeError) return Response.json({ error: error.message }, { status: error.status });
      console.error("Leave & Attendance request failed", error);
      return Response.json({ error: "Unable to complete the request" }, { status: 500 });
    }
  });
}

export async function readTimeBody(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new TimeError("A JSON object is required");
  return body as Record<string, unknown>;
}

export const employeeSummary = { id: true, user: { select: { name: true } }, departmentLookup: { select: { name: true } } } satisfies Prisma.EmployeeProfileSelect;

export function activeEmployees(context: TimeContext) {
  return { ...context.scope, deletedAt: null, status: "ACTIVE", user: { status: "ACTIVE", deletedAt: null } } satisfies Prisma.EmployeeProfileWhereInput;
}

export function leaveApprovers(context: TimeContext) {
  return { ...context.scope, status: "ACTIVE", deletedAt: null, companyMemberships: { some: { companyId: context.companyId, organizationId: context.orgId, isActive: true } } } satisfies Prisma.UserWhereInput;
}

export function canReviewLeave(user: { role: { name: string; permissions: Prisma.JsonValue }; customPermissions: Prisma.JsonValue }, permission: Permission) {
  const permissions = { ...user.role.permissions as Record<string, boolean>, ...user.customPermissions as Record<string, boolean> };
  return permissions[permission] !== false && (user.role.name === "Admin" || hasPermission(permissions, permission));
}

export async function lockLeave(tx: Prisma.TransactionClient, organizationId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`hr:leave:${organizationId}`}, 0))::text`;
}

export async function auditTime(tx: Prisma.TransactionClient, context: TimeContext, action: string, entityType: string, entityId: string, payload?: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { ...context.scope, actorUserId: context.currentUser.id, action, entityType, entityId, payload } });
}
