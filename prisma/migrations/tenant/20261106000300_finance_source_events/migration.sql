CREATE TABLE "AccountingSourceEvent" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "companyId" TEXT NOT NULL,
 "sourceType" TEXT NOT NULL, "sourceId" TEXT NOT NULL, "eventType" TEXT NOT NULL,
 "eventVersion" INTEGER NOT NULL DEFAULT 1 CHECK ("eventVersion">0),
 "requestKey" TEXT NOT NULL, "fingerprint" TEXT NOT NULL, "result" JSONB,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id)
);
CREATE UNIQUE INDEX "AccountingSourceEvent_companyId_requestKey_key" ON "AccountingSourceEvent"("companyId","requestKey");
CREATE UNIQUE INDEX "AccountingSourceEvent_companyId_sourceType_sourceId_eventType_eventVersion_key" ON "AccountingSourceEvent"("companyId","sourceType","sourceId","eventType","eventVersion");
CREATE TABLE "BookAccountMapping" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "companyId" TEXT NOT NULL, "bookId" TEXT NOT NULL,
 "eventType" TEXT NOT NULL, "sourceAccountId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE RESTRICT,
 "targetAccountId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE RESTRICT,
 "validFrom" TIMESTAMP(3) NOT NULL, "validTo" TIMESTAMP(3),
 "createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id),
 FOREIGN KEY ("companyId","bookId") REFERENCES "AccountingBook"("companyId",id),
 CHECK ("validTo" IS NULL OR "validTo">="validFrom")
);
CREATE INDEX "BookAccountMapping_organizationId_companyId_bookId_eventType_validFrom_validTo_idx" ON "BookAccountMapping"("organizationId","companyId","bookId","eventType","validFrom","validTo");
