/* eslint-disable @typescript-eslint/no-require-imports -- Shared by the Node worker and Route Handlers. */
const { chargeByYear } = require("./work-calendar.cjs");

function accrualPeriods(year, frequency, annualCents, today, joined) {
  if (joined > today) return [];
  const interval = { ANNUAL: 12, BIANNUAL: 6, MONTHLY: 1 }[frequency];
  const count = 12 / interval;
  const joinYear = Number(joined.slice(0, 4));
  const joinMonth = Number(joined.slice(5, 7));
  return Array.from({ length: count }, (_, index) => {
    const month = index * interval + 1;
    const date = year + "-" + String(month).padStart(2, "0") + "-01";
    return { date, month, target: Math.round(annualCents * (index + 1) / count) };
  }).filter(period => period.date <= today && (year > joinYear || (year === joinYear && joinMonth < period.month + interval)))
    .map(({ date, month, target }, _index, periods) => ({
      date, target: target - Math.round(annualCents * ((periods[0]?.month ?? month) - 1) / 12),
    }));
}

function companyToday(timezone) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function applyBranchAccrual(prisma, scope, company, today = companyToday(company.timezone)) {
  const currentYear = Number(today.slice(0, 4));
  const membership = { organizationId: scope.organizationId, companyId: company.id, isActive: true };
  const eligibility = { ...scope, status: "ACTIVE", deletedAt: null, user: { ...scope, status: "ACTIVE", deletedAt: null,
    companyMemberships: { some: membership } } };
  const summary = { grants: 0, reconciledGrants: 0, waitingForPriorYear: 0 };
  const eligible = await prisma.hrLeaveAccrualPolicy.count({ where: { ...scope, isActive: true, effectiveYear: { lte: currentYear } } });
  if (!eligible) return summary;
  let cursor;
  do {
    const page = await prisma.employeeProfile.findMany({
      where: { ...eligibility, ...(cursor ? { id: { gt: cursor } } : {}) }, select: { id: true }, take: 15, orderBy: { id: "asc" },
    });
    if (!page.length) break;
    cursor = page.at(-1).id;
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"hr:leave:" + scope.organizationId}, 0))::text`;
      const branch = await tx.branch.findFirst({ where: { id: scope.branchId, organizationId: scope.organizationId, companyId: company.id, status: "ACTIVE" }, select: { id: true } });
      if (!branch) return { grants: 0, reconciledGrants: 0, waitingForPriorYear: 0 };
      const [employees, policies] = await Promise.all([
        tx.employeeProfile.findMany({ where: { ...eligibility, id: { in: page.map(item => item.id) } }, select: { id: true, joiningDate: true } }),
        tx.hrLeaveAccrualPolicy.findMany({ where: { ...scope, effectiveYear: { lte: currentYear } }, orderBy: { effectiveYear: "asc" } }),
      ]);
      const stats = { grants: 0, reconciledGrants: 0, waitingForPriorYear: 0 };
      const types = [...new Set(policies.map(policy => policy.leaveType))];
      for (const employee of employees) {
        const joined = employee.joiningDate.toISOString().slice(0, 10);
        for (const type of types) {
          const rules = policies.filter(policy => policy.leaveType === type);
          for (let year = Math.max(rules[0].effectiveYear, Number(joined.slice(0, 4))); year <= currentYear; year++) {
            const policy = rules.findLast(rule => rule.effectiveYear <= year);
            if (!policy?.isActive) continue;
            const outcome = await accrueEmployeeYear(tx, scope, company, employee.id, joined, today, year, policy);
            for (const key of Object.keys(stats)) stats[key] += outcome[key];
          }
        }
      }
      return stats;
    }, { timeout: 30_000 });
    for (const key of Object.keys(summary)) summary[key] += result[key];
  } while (true);
  return summary;
}

async function accrueEmployeeYear(tx, scope, company, employeeId, joined, today, year, rule) {
  const stats = { grants: 0, reconciledGrants: 0, waitingForPriorYear: 0 };
  const periods = accrualPeriods(year, rule.frequency, Math.round(Number(rule.annualDays) * 100), today, joined);
  if (!periods.length) return stats;
  const where = {
    ...scope, employeeId,
    policy: { organizationId: scope.organizationId, leaveType: rule.leaveType,
      OR: [{ branchId: scope.branchId }, ...(company.isDefault ? [{ branchId: null }] : [])] },
  };
  const orderBy = [{ policy: { branchId: { sort: "asc", nulls: "last" } } }, { createdAt: "asc" }, { id: "asc" }];
  const start = new Date(Date.UTC(year, 0, 1)), end = new Date(Date.UTC(year + 1, 0, 1));
  const [existingGrants, currentBalance] = await Promise.all([
    tx.hrLeaveAccrualGrant.findMany({ where: { organizationId: scope.organizationId, employeeId, leaveType: rule.leaveType, periodStart: { gte: start, lt: end } },
      select: { periodStart: true, days: true, branchId: true } }),
    tx.leaveBalance.findFirst({ where: { ...where, year }, orderBy }),
  ]);
  const posted = new Set(existingGrants.map(grant => grant.periodStart.toISOString().slice(0, 10)));
  let credits = existingGrants.reduce((total, grant) => total + Math.round(Number(grant.days) * 100), 0);
  let allocated = currentBalance?.allocated ?? 0;
  if (!Number.isFinite(allocated) || allocated < 0) throw Error("Invalid existing allocation");
  const preserved = Math.max(0, Math.round(allocated * 100) - existingGrants.filter(grant => grant.branchId === scope.branchId)
    .reduce((total, grant) => total + Math.round(Number(grant.days) * 100), 0));
  let balance = currentBalance;
  let carry = 0;
  if (!existingGrants.length && !currentBalance && Number(rule.carryForwardMax) > 0) {
    const previous = await tx.leaveBalance.findFirst({ where: { ...where, year: year - 1 }, orderBy });
    if (previous) {
      const pending = await tx.leaveRequest.findMany({ where: { ...scope, employeeId, type: rule.leaveType, status: "PENDING", startDate: { lt: start }, endDate: { gte: new Date(Date.UTC(year - 1, 0, 1)) } },
        select: { isHalfDay: true, startDate: true, endDate: true, workDates: true } });
      if (pending.some(leave => chargeByYear(leave).some(([y, days]) => y === year - 1 && days > 0))) {
        stats.waitingForPriorYear++;
        return stats;
      }
      carry = Math.max(0, Math.round(Math.min(Number(rule.carryForwardMax), previous.allocated + previous.carryForward - previous.used) * 100));
      if (!Number.isFinite(carry)) throw Error("Invalid prior-year allocation");
    }
  }
  for (const period of periods) {
    if (posted.has(period.date)) continue;
    const days = Math.max(0, period.target - credits - preserved);
    if (!balance) {
      const base = await tx.leavePolicy.findFirst({ where: { ...scope, leaveType: rule.leaveType, applicableTo: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })
        ?? await tx.leavePolicy.create({ data: { ...scope, leaveType: rule.leaveType, daysPerYear: 0 } });
      balance = await tx.leaveBalance.create({ data: { ...scope, employeeId, policyId: base.id, year, allocated: 0, carryForward: carry / 100 } });
    }
    await tx.hrLeaveAccrualGrant.create({ data: {
      ...scope, employeeId, leaveType: rule.leaveType, periodStart: new Date(period.date), policyId: rule.id, balanceId: balance.id,
      days: (days / 100).toFixed(2), carryForward: (carry / 100).toFixed(2),
    } });
    if (days) {
      allocated = Math.round((allocated + days / 100) * 1e8) / 1e8;
      await tx.leaveBalance.update({ where: { id: balance.id }, data: { allocated } });
      credits += days;
      stats.grants++;
    } else {
      stats.reconciledGrants++;
    }
    carry = 0;
  }
  return stats;
}

module.exports = { accrualPeriods, applyBranchAccrual, companyToday };
