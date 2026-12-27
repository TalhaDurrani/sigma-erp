ALTER TABLE "LeaveRequest" ADD COLUMN "workDates" JSONB;
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_work_dates_array"
    CHECK ("workDates" IS NULL OR jsonb_typeof("workDates") = 'array');
ALTER TABLE "Holiday" ADD COLUMN "archivedAt" TIMESTAMP(3);
CREATE INDEX "Holiday_organizationId_branchId_date_idx" ON "Holiday"("organizationId", "branchId", "date");

CREATE TABLE "HrWorkSchedule" (
    "id" TEXT PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "effectiveFrom" DATE NOT NULL,
    "weekdays" INTEGER[] NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HrWorkSchedule_valid_weekdays" CHECK (cardinality("weekdays") BETWEEN 1 AND 7
        AND "weekdays" <@ ARRAY[0,1,2,3,4,5,6] AND array_position("weekdays", NULL) IS NULL)
);
CREATE UNIQUE INDEX "HrWorkSchedule_branchId_effectiveFrom_key" ON "HrWorkSchedule"("branchId", "effectiveFrom");
CREATE INDEX "HrWorkSchedule_organizationId_branchId_idx" ON "HrWorkSchedule"("organizationId", "branchId");

CREATE TABLE "HrLeaveAccrualPolicy" (
    "id" TEXT PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "leaveType" "LeaveType" NOT NULL,
    "effectiveYear" INTEGER NOT NULL CHECK ("effectiveYear" BETWEEN 1900 AND 9998),
    "frequency" "LeaveAccrualType" NOT NULL,
    "annualDays" DECIMAL(8,2) NOT NULL,
    "carryForwardMax" DECIMAL(8,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HrLeaveAccrualPolicy_valid_amounts" CHECK (
        "annualDays" BETWEEN 0 AND 366 AND "carryForwardMax" BETWEEN 0 AND 366
        AND ("annualDays" > 0 OR NOT "isActive") AND "leaveType" NOT IN ('WFH','UNPAID'))
);
CREATE UNIQUE INDEX "HrLeaveAccrualPolicy_branch_type_year_key" ON "HrLeaveAccrualPolicy"("branchId","leaveType","effectiveYear");
CREATE INDEX "HrLeaveAccrualPolicy_organizationId_branchId_idx" ON "HrLeaveAccrualPolicy"("organizationId", "branchId");

CREATE TABLE "HrLeaveAccrualGrant" (
    "id" TEXT PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveType" "LeaveType" NOT NULL,
    "periodStart" DATE NOT NULL,
    "policyId" TEXT NOT NULL REFERENCES "HrLeaveAccrualPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "balanceId" TEXT NOT NULL REFERENCES "LeaveBalance"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "days" DECIMAL(8,2) NOT NULL CHECK ("days" BETWEEN 0 AND 366),
    "carryForward" DECIMAL(8,2) NOT NULL CHECK ("carryForward" BETWEEN 0 AND 366),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "HrLeaveAccrualGrant_employee_type_period_key" ON "HrLeaveAccrualGrant"("employeeId","leaveType","periodStart");
CREATE INDEX "HrLeaveAccrualGrant_organizationId_branchId_periodStart_idx" ON "HrLeaveAccrualGrant"("organizationId","branchId","periodStart");
CREATE INDEX "HrLeaveAccrualGrant_policyId_idx" ON "HrLeaveAccrualGrant"("policyId");
CREATE INDEX "HrLeaveAccrualGrant_balanceId_idx" ON "HrLeaveAccrualGrant"("balanceId");
