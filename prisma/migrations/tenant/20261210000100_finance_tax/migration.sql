CREATE TABLE "FinanceTaxRule" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "direction" TEXT NOT NULL CHECK ("direction" IN ('SALE', 'PURCHASE')),
  "timing" TEXT NOT NULL CHECK ("timing" IN ('DOCUMENT', 'PAYMENT')),
  "effectiveFrom" DATE NOT NULL,
  "effectiveThrough" DATE CHECK ("effectiveThrough" >= "effectiveFrom"),
  "legs" JSONB NOT NULL CHECK (jsonb_typeof("legs") = 'array' AND "legs" <> '[]'::jsonb),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceTaxRule_company_fkey" FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FinanceTaxRule_version_key" ON "FinanceTaxRule"("companyId", "direction", "timing", "code", "effectiveFrom");
CREATE INDEX "FinanceTaxRule_scope_idx" ON "FinanceTaxRule"("organizationId", "companyId", "direction", "timing", "code");

CREATE TABLE "FinanceTaxDocument" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "accountingDate" DATE NOT NULL,
  "requestKey" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'POSTED', 'REVERSED', 'CANCELLED')),
  "preparedById" TEXT NOT NULL,
  "approvedById" TEXT CHECK ("approvedById" <> "preparedById"),
  "rejectionReason" TEXT,
  "postedEntryId" TEXT REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reversalDate" DATE CHECK ("reversalDate" >= "accountingDate"),
  "reversalReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "FinanceTaxDocument_company_fkey" FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinanceTaxDocument_posted_check" CHECK (("status" IN ('POSTED', 'REVERSED')) = ("postedEntryId" IS NOT NULL)),
  CONSTRAINT "FinanceTaxDocument_approval_check" CHECK (("status" IN ('APPROVED', 'POSTED', 'REVERSED')) = ("approvedById" IS NOT NULL)),
  CONSTRAINT "FinanceTaxDocument_reversal_check" CHECK (("status" = 'REVERSED') = ("reversalDate" IS NOT NULL AND "reversalReason" IS NOT NULL))
);
CREATE UNIQUE INDEX "FinanceTaxDocument_postedEntryId_key" ON "FinanceTaxDocument"("postedEntryId");
CREATE UNIQUE INDEX "FinanceTaxDocument_companyId_requestKey_key" ON "FinanceTaxDocument"("companyId", "requestKey");
CREATE INDEX "FinanceTaxDocument_scope_idx" ON "FinanceTaxDocument"("organizationId", "companyId", "branchId", "accountingDate");

CREATE TABLE "PostedTaxDetail" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "branchId" TEXT REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "journalEntryId" TEXT NOT NULL REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "ruleId" TEXT NOT NULL REFERENCES "FinanceTaxRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "ruleCode" TEXT NOT NULL,
  "legCode" TEXT NOT NULL,
  "lineNumber" INTEGER NOT NULL CHECK ("lineNumber" > 0),
  "direction" TEXT NOT NULL CHECK ("direction" IN ('SALE', 'PURCHASE')),
  "taxKind" TEXT NOT NULL CHECK ("taxKind" IN ('VAT', 'GST', 'SALES_TAX', 'WITHHOLDING')),
  "accountingDate" DATE NOT NULL,
  "currency" TEXT NOT NULL CHECK ("currency" ~ '^[A-Z]{3}$'),
  "functionalCurrency" TEXT NOT NULL CHECK ("functionalCurrency" ~ '^[A-Z]{3}$'),
  "exchangeRate" DECIMAL(28,12) NOT NULL CHECK ("exchangeRate" > 0),
  "ratePercent" DECIMAL(28,12) NOT NULL CHECK ("ratePercent" BETWEEN 0 AND 100),
  "recoverablePercent" DECIMAL(28,12) NOT NULL CHECK ("recoverablePercent" BETWEEN 0 AND 100),
  "taxableBase" DECIMAL(24,6) NOT NULL,
  "tax" DECIMAL(24,6) NOT NULL,
  "recoverable" DECIMAL(24,6) NOT NULL,
  "functionalBase" DECIMAL(24,6) NOT NULL,
  "functionalTax" DECIMAL(24,6) NOT NULL,
  "functionalRecovery" DECIMAL(24,6) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PostedTaxDetail_company_fkey" FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PostedTaxDetail_book_fkey" FOREIGN KEY ("companyId", "bookId") REFERENCES "AccountingBook"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PostedTaxDetail_entry_line_leg_key" ON "PostedTaxDetail"("journalEntryId", "lineNumber", "legCode");
CREATE INDEX "PostedTaxDetail_scope_date_idx" ON "PostedTaxDetail"("organizationId", "companyId", "bookId", "branchId", "accountingDate");
CREATE INDEX "PostedTaxDetail_source_idx" ON "PostedTaxDetail"("organizationId", "companyId", "sourceType", "sourceId");

CREATE FUNCTION "sigma_validate_tax_history"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'PostedTaxDetail' AND TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Posted tax detail is immutable';
  END IF;
  IF TG_TABLE_NAME = 'PostedTaxDetail' THEN
    IF NOT EXISTS (
      SELECT 1 FROM "JournalEntry" e JOIN "FinanceTaxRule" r ON r."id" = NEW."ruleId"
      WHERE e."id" = NEW."journalEntryId" AND e."organizationId" = NEW."organizationId"
        AND e."companyId" = NEW."companyId" AND e."bookId" = NEW."bookId"
        AND e."branchId" IS NOT DISTINCT FROM NEW."branchId"
        AND e."date"::date = NEW."accountingDate" AND e."status" = 'POSTED'
        AND r."organizationId" = NEW."organizationId" AND r."companyId" = NEW."companyId"
        AND r."code" = NEW."ruleCode" AND r."direction" = NEW."direction"
    ) THEN
      RAISE EXCEPTION 'Tax detail must match the posted entry and rule scope';
    END IF;
  ELSIF TG_TABLE_NAME = 'FinanceTaxDocument' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Tax documents must be retained';
    END IF;
    IF NEW."branchId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "Branch" WHERE "id" = NEW."branchId" AND "companyId" = NEW."companyId" AND "organizationId" = NEW."organizationId"
    ) THEN
      RAISE EXCEPTION 'Tax document branch is outside its company';
    END IF;
    IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - ARRAY['status', 'approvedById', 'rejectionReason', 'postedEntryId', 'reversalDate', 'reversalReason', 'updatedAt'])
       <> (to_jsonb(OLD) - ARRAY['status', 'approvedById', 'rejectionReason', 'postedEntryId', 'reversalDate', 'reversalReason', 'updatedAt']) THEN
      RAISE EXCEPTION 'Tax document posting data is immutable';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD."status" IN ('POSTED', 'REVERSED') AND (
      OLD."status" = 'REVERSED' OR NEW."status" <> 'REVERSED'
      OR NEW."approvedById" IS DISTINCT FROM OLD."approvedById"
      OR NEW."postedEntryId" IS DISTINCT FROM OLD."postedEntryId"
      OR NEW."rejectionReason" IS DISTINCT FROM OLD."rejectionReason"
    ) THEN
      RAISE EXCEPTION 'Posted tax documents may transition only to reversed';
    END IF;
  ELSIF TG_TABLE_NAME = 'FinanceTaxRule' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Tax rules must be retained';
    END IF;
    IF TG_OP = 'UPDATE' AND ((to_jsonb(NEW) - 'effectiveThrough') <> (to_jsonb(OLD) - 'effectiveThrough')
      OR NEW."effectiveThrough" IS NULL OR (OLD."effectiveThrough" IS NOT NULL AND NEW."effectiveThrough" > OLD."effectiveThrough")
      OR EXISTS (SELECT 1 FROM "PostedTaxDetail" WHERE "ruleId" = OLD."id" AND "accountingDate" > NEW."effectiveThrough" AND "tax" >= 0)
    ) THEN
      RAISE EXCEPTION 'Tax rule revisions must preserve posted history';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PostedTaxDetail_history" BEFORE INSERT OR UPDATE OR DELETE ON "PostedTaxDetail" FOR EACH ROW EXECUTE FUNCTION "sigma_validate_tax_history"();
CREATE TRIGGER "FinanceTaxDocument_history" BEFORE INSERT OR UPDATE OR DELETE ON "FinanceTaxDocument" FOR EACH ROW EXECUTE FUNCTION "sigma_validate_tax_history"();
CREATE TRIGGER "FinanceTaxRule_history" BEFORE UPDATE OR DELETE ON "FinanceTaxRule" FOR EACH ROW EXECUTE FUNCTION "sigma_validate_tax_history"();
