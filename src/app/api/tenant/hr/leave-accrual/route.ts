import { LeaveAccrualType, LeaveType } from "../../../../../../prisma/generated/tenant";
import { PERMISSIONS } from "@/lib/permissions";
import { applyBranchAccrual, companyToday } from "@/modules/hr/accrual.cjs";
import { leaveTypes, untrackedLeave } from "@/modules/hr/leave";
import { auditTime, lockLeave, readTimeBody, TimeError, withTimeRoute } from "@/modules/hr/time-context";

export async function GET(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope, timezone } = context;
    const year = Number(companyToday(timezone).slice(0, 4));
    const [policies, grants] = await Promise.all([
      tenantPrisma.hrLeaveAccrualPolicy.findMany({ where: scope, orderBy: [{ effectiveYear: "desc" }, { leaveType: "asc" }] }),
      tenantPrisma.hrLeaveAccrualGrant.findMany({ where: scope, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 30,
        select: { id: true, leaveType: true, periodStart: true, days: true, carryForward: true,
          balance: { select: { employee: { select: { user: { select: { name: true } } } } } } },
      }),
    ]);
    return Response.json({ year, policies, grants: grants.map(({ balance, ...grant }) => ({ ...grant, employee: balance.employee.user.name })) });
  });
}

function policyDays(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,3}(?:\.\d{1,2})?$/.test(value) || Number(value) > 366) throw new TimeError("Enter 0–366 days with up to two decimal places");
  return value;
}

export async function POST(request: Request) {
  return withTimeRoute(request, PERMISSIONS.HR_LEAVE_MANAGE, async context => {
    const { tenantPrisma, scope, timezone } = context;
    const body = await readTimeBody(request);
    if (body.action === "run") {
      const result = await applyBranchAccrual(tenantPrisma, scope, { id: context.companyId, timezone, isDefault: context.isDefaultCompany });
      return Response.json(result);
    }
    if (body.action !== "policy") throw new TimeError("Choose save policy or run accrual");
    const year = Number(companyToday(timezone).slice(0, 4));
    const { effectiveYear, type, frequency } = body;
    if (typeof effectiveYear !== "number" || !Number.isInteger(effectiveYear) || effectiveYear < year || effectiveYear > 9998 ||
      typeof type !== "string" || !leaveTypes.has(type) || untrackedLeave(type) ||
      typeof frequency !== "string" || !Object.values(LeaveAccrualType).includes(frequency as LeaveAccrualType)) {
      throw new TimeError("Choose a tracked leave type, frequency and current or future effective year");
    }
    const isActive = body.isActive !== false;
    const annualDays = isActive ? policyDays(body.annualDays) : "0";
    const carryForwardMax = isActive ? policyDays(body.carryForwardMax) : "0";
    if (isActive && Number(annualDays) === 0) throw new TimeError("Active policies must grant more than zero days");
    const policy = await tenantPrisma.$transaction(async tx => {
      await lockLeave(tx, scope.organizationId);
      const key = { branchId: scope.branchId, leaveType: type as LeaveType, effectiveYear };
      const existing = await tx.hrLeaveAccrualPolicy.findUnique({ where: { branchId_leaveType_effectiveYear: key }, include: { _count: { select: { grants: true } } } });
      if (existing && existing.frequency === frequency && existing.annualDays.equals(annualDays) && existing.carryForwardMax.equals(carryForwardMax) && existing.isActive === isActive) {
        return existing;
      }
      if (existing?._count.grants) throw new TimeError("This policy has already generated grants. Choose a future effective year.", 409);
      const consumedYear = await tx.hrLeaveAccrualGrant.findFirst({ where: { ...scope, leaveType: type as LeaveType,
        periodStart: { gte: new Date(Date.UTC(effectiveYear, 0, 1)), lt: new Date(Date.UTC(effectiveYear + 1, 0, 1)) } }, select: { id: true },
      });
      if (consumedYear) throw new TimeError("Accrual has already run for that year. Choose a future effective year.", 409);
      const data = { frequency: frequency as LeaveAccrualType, annualDays, carryForwardMax, isActive };
      const saved = existing
        ? await tx.hrLeaveAccrualPolicy.update({ where: { id: existing.id }, data })
        : await tx.hrLeaveAccrualPolicy.create({ data: { ...scope, ...key, ...data } });
      await auditTime(tx, context, "CONFIGURE", "HrLeaveAccrualPolicy", saved.id, { type, effectiveYear, ...data });
      return saved;
    });
    return Response.json({ policy });
  });
}
