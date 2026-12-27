ALTER TYPE "FinanceJobStatus" ADD VALUE 'CANCELLED';
-- These existing event timestamps are stored in UTC; make that invariant explicit.
ALTER TABLE "JournalDraft"
 ALTER COLUMN "submittedAt" TYPE TIMESTAMPTZ(3) USING "submittedAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "approvedAt" TYPE TIMESTAMPTZ(3) USING "approvedAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "FinanceJob"
 ALTER COLUMN "availableAt" TYPE TIMESTAMPTZ(3) USING "availableAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "leasedUntil" TYPE TIMESTAMPTZ(3) USING "leasedUntil" AT TIME ZONE 'UTC',
 ALTER COLUMN "completedAt" TYPE TIMESTAMPTZ(3) USING "completedAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "FinanceJobAttempt"
 ALTER COLUMN "startedAt" TYPE TIMESTAMPTZ(3) USING "startedAt" AT TIME ZONE 'UTC',
 ALTER COLUMN "finishedAt" TYPE TIMESTAMPTZ(3) USING "finishedAt" AT TIME ZONE 'UTC';
ALTER TABLE "AccountingSourceEvent" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "BookAccountMapping" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
CREATE TABLE "RecurringJournalTemplate" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "companyId" TEXT NOT NULL, "bookId" TEXT NOT NULL,
 "branchId" TEXT NOT NULL REFERENCES "Branch"(id) ON DELETE RESTRICT,
 "name" TEXT NOT NULL, "payload" JSONB NOT NULL,
 "frequency" TEXT NOT NULL CHECK (frequency IN ('DAILY','WEEKLY','MONTHLY','QUARTERLY','ANNUAL')),
 "startDate" DATE NOT NULL, "nextDate" DATE NOT NULL, "endDate" DATE,
 "isActive" BOOLEAN NOT NULL DEFAULT TRUE, "preparedById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id),
 FOREIGN KEY ("companyId","bookId") REFERENCES "AccountingBook"("companyId",id),
 CHECK ("endDate" IS NULL OR "endDate">="startDate")
);
CREATE INDEX "RecurringJournalTemplate_organizationId_companyId_bookId_isActive_idx" ON "RecurringJournalTemplate"("organizationId","companyId","bookId","isActive");
ALTER TABLE "JournalDraft" ADD COLUMN "originJobId" TEXT REFERENCES "FinanceJob"(id) ON DELETE RESTRICT,
 ADD COLUMN "sourceTemplateId" TEXT REFERENCES "RecurringJournalTemplate"(id) ON DELETE RESTRICT,
 ADD COLUMN "requestKey" TEXT,
 ADD COLUMN "preparationFingerprint" TEXT;
CREATE UNIQUE INDEX "JournalDraft_originJobId_key" ON "JournalDraft"("originJobId");
CREATE UNIQUE INDEX "JournalDraft_companyId_bookId_requestKey_key" ON "JournalDraft"("companyId","bookId","requestKey");
