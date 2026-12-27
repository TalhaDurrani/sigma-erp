-- Add company boundaries without deleting existing tenant records.
CREATE TYPE "AccountingBasis" AS ENUM ('IFRS', 'US_GAAP');
CREATE TYPE "CompanyStatus" AS ENUM ('DRAFT', 'ACTIVE');
CREATE TABLE "Company" (
  "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "code" TEXT NOT NULL, "name" TEXT NOT NULL, "countryCode" TEXT,
  "functionalCurrency" TEXT NOT NULL, "reportingCurrency" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en', "timezone" TEXT NOT NULL DEFAULT 'UTC',
  "fiscalYearStartMonth" INTEGER NOT NULL DEFAULT 1 CHECK ("fiscalYearStartMonth" BETWEEN 1 AND 12),
  "fiscalYearStartDay" INTEGER NOT NULL DEFAULT 1 CHECK ("fiscalYearStartDay" BETWEEN 1 AND 28),
  "primaryBasis" "AccountingBasis" NOT NULL DEFAULT 'IFRS', "status" "CompanyStatus" NOT NULL DEFAULT 'DRAFT',
  "isDefault" BOOLEAN NOT NULL DEFAULT FALSE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Company_organizationId_code_key" ON "Company"("organizationId", "code");
CREATE UNIQUE INDEX "Company_organizationId_id_key" ON "Company"("organizationId", "id");
CREATE UNIQUE INDEX "Company_one_default_per_org" ON "Company"("organizationId") WHERE "isDefault";
CREATE TABLE "AccountingBook" (
  "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "companyId" TEXT NOT NULL REFERENCES "Company"("id") ON DELETE RESTRICT,
  "code" TEXT NOT NULL, "name" TEXT NOT NULL, "basis" "AccountingBasis" NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT FALSE, "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id")
);
CREATE UNIQUE INDEX "AccountingBook_companyId_code_key" ON "AccountingBook"("companyId", "code");
CREATE UNIQUE INDEX "AccountingBook_companyId_id_key" ON "AccountingBook"("companyId", "id");
CREATE UNIQUE INDEX "AccountingBook_one_primary" ON "AccountingBook"("companyId") WHERE "isPrimary";
CREATE TABLE "CompanyMembership" (
  "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "permissions" JSONB NOT NULL DEFAULT '{}', "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id")
);
CREATE UNIQUE INDEX "CompanyMembership_companyId_userId_key" ON "CompanyMembership"("companyId", "userId");
CREATE INDEX "CompanyMembership_organizationId_userId_isActive_idx" ON "CompanyMembership"("organizationId", "userId", "isActive");
INSERT INTO "Company" ("id", "organizationId", "code", "name", "countryCode", "functionalCurrency", "reportingCurrency", "fiscalYearStartMonth", "fiscalYearStartDay", "status", "isDefault")
SELECT md5(o.id || ':default-company')::uuid::text, o.id, 'DEFAULT', o.name, s."countryCode",
COALESCE(s."baseCurrency",o.currency), COALESCE(s."baseCurrency",o.currency), COALESCE(s."fiscalYearStartMonth",1), COALESCE(s."fiscalYearStartDay",1),
CASE WHEN s.id IS NULL THEN 'DRAFT'::"CompanyStatus" ELSE 'ACTIVE'::"CompanyStatus" END, TRUE
FROM "Organization" o LEFT JOIN "AccountingSettings" s ON s."organizationId"=o.id;
INSERT INTO "AccountingBook" ("id", "organizationId", "companyId", "code", "name", "basis", "isPrimary")
SELECT md5(id || ':primary-book')::uuid::text, "organizationId", id, 'IFRS', 'Primary IFRS book', 'IFRS', TRUE FROM "Company";
INSERT INTO "CompanyMembership" ("id", "organizationId", "companyId", "userId")
SELECT md5(u.id || ':' || c.id)::uuid::text, u."organizationId", c.id, u.id FROM "User" u JOIN "Company" c ON c."organizationId"=u."organizationId" AND c."isDefault";
ALTER TABLE "Branch" ADD COLUMN "companyId" TEXT;
ALTER TABLE "Account" ADD COLUMN "companyId" TEXT;
ALTER TABLE "JournalEntry" ADD COLUMN "companyId" TEXT, ADD COLUMN "bookId" TEXT;
ALTER TABLE "AccountingSettings" ADD COLUMN "companyId" TEXT;
ALTER TABLE "AccountingJournal" ADD COLUMN "companyId" TEXT;
ALTER TABLE "FiscalPeriod" ADD COLUMN "companyId" TEXT, ADD COLUMN "bookId" TEXT;
DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['Branch','Account','JournalEntry','AccountingSettings','AccountingJournal','FiscalPeriod'] LOOP
    EXECUTE format('UPDATE %I t SET "companyId"=c.id FROM "Company" c WHERE c."organizationId"=t."organizationId" AND c."isDefault"', t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN "companyId" SET NOT NULL',t);
    EXECUTE format('ALTER TABLE %I ADD FOREIGN KEY ("companyId") REFERENCES "Company"(id) ON DELETE RESTRICT',t);
    EXECUTE format('ALTER TABLE %I ADD FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id)',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['JournalEntry','FiscalPeriod'] LOOP
    EXECUTE format('UPDATE %I t SET "bookId"=b.id FROM "AccountingBook" b WHERE b."companyId"=t."companyId" AND b."isPrimary"',t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN "bookId" SET NOT NULL',t);
    EXECUTE format('ALTER TABLE %I ADD FOREIGN KEY ("bookId") REFERENCES "AccountingBook"(id) ON DELETE RESTRICT',t);
    EXECUTE format('ALTER TABLE %I ADD FOREIGN KEY ("companyId","bookId") REFERENCES "AccountingBook"("companyId",id)',t);
  END LOOP;
END $$;
DROP INDEX "Branch_organizationId_name_key";
CREATE UNIQUE INDEX "Branch_companyId_name_key" ON "Branch"("companyId", "name");
DROP INDEX "Account_organizationId_branchId_code_key";
DROP INDEX "Account_organizationId_branchId_name_key";
CREATE UNIQUE INDEX "Account_companyId_code_key" ON "Account"("companyId", "code");
CREATE UNIQUE INDEX "Account_companyId_name_key" ON "Account"("companyId", "name");
DROP INDEX "JournalEntry_organizationId_entryNumber_key";
DROP INDEX "JournalEntry_organizationId_idempotencyKey_key";
CREATE UNIQUE INDEX "JournalEntry_companyId_bookId_entryNumber_key" ON "JournalEntry"("companyId", "bookId", "entryNumber");
CREATE UNIQUE INDEX "JournalEntry_companyId_bookId_idempotencyKey_key" ON "JournalEntry"("companyId", "bookId", "idempotencyKey");
CREATE UNIQUE INDEX "JournalEntry_companyId_bookId_sourceType_sourceId_key" ON "JournalEntry"("companyId", "bookId", "sourceType", "sourceId");
DROP INDEX "AccountingSettings_organizationId_key";
CREATE UNIQUE INDEX "AccountingSettings_companyId_key" ON "AccountingSettings"("companyId");
DROP INDEX "AccountingJournal_organizationId_code_key";
CREATE UNIQUE INDEX "AccountingJournal_companyId_code_key" ON "AccountingJournal"("companyId", "code");
DROP INDEX "FiscalPeriod_organizationId_name_key";
CREATE UNIQUE INDEX "FiscalPeriod_companyId_bookId_name_key" ON "FiscalPeriod"("companyId", "bookId", "name");
CREATE INDEX "JournalEntry_companyId_bookId_date_idx" ON "JournalEntry"("companyId", "bookId", "date");
-- Continue pre-existing journal numbers in the default primary book.
INSERT INTO "DocumentSequence" (id,"organizationId",key,prefix,"nextNumber",padding,"createdAt","updatedAt")
SELECT md5(s.id || ':company-sequence')::uuid::text,s."organizationId",'JE:' || c.id || ':' || b.id || ':' || substring(s.key FROM 4),s.prefix,s."nextNumber",s.padding,s."createdAt",s."updatedAt"
FROM "DocumentSequence" s JOIN "Company" c ON c."organizationId"=s."organizationId" AND c."isDefault" JOIN "AccountingBook" b ON b."companyId"=c.id AND b."isPrimary" WHERE s.key LIKE 'JE:%';
