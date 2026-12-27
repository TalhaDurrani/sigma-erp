CREATE TYPE "FinanceFxRateKind" AS ENUM ('SPOT', 'CLOSING');
CREATE TYPE "FinanceFxRunStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'POSTED', 'REVERSED');

CREATE TABLE "FinanceFxRate" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "functionalCurrency" TEXT NOT NULL,
  "kind" "FinanceFxRateKind" NOT NULL,
  "effectiveDate" DATE NOT NULL,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "rate" DECIMAL(28,12) NOT NULL CHECK ("rate" > 0 AND "rate" < 'Infinity'::numeric),
  "source" TEXT NOT NULL CHECK (length(btrim("source")) > 0),
  "reason" TEXT NOT NULL CHECK (length(btrim("reason")) >= 10),
  "requestKey" TEXT NOT NULL,
  "requestFingerprint" TEXT NOT NULL,
  "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE RESTRICT,
  CHECK ("currency" ~ '^[A-Z]{3}$' AND "functionalCurrency" ~ '^[A-Z]{3}$' AND "currency" <> "functionalCurrency")
);

CREATE UNIQUE INDEX "FinanceFxRate_companyId_requestKey_key" ON "FinanceFxRate"("companyId", "requestKey");
CREATE UNIQUE INDEX "FinanceFxRate_quote_revision_key"
  ON "FinanceFxRate"("companyId", "currency", "functionalCurrency", "kind", "effectiveDate", "revision");

CREATE FUNCTION sigma_finance_fx_quote_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rate versions are immutable; record a later revision';
END;
$$;

CREATE TRIGGER "FinanceFxRate_immutable"
  BEFORE UPDATE OR DELETE ON "FinanceFxRate" FOR EACH ROW EXECUTE FUNCTION sigma_finance_fx_quote_immutable();

CREATE TABLE "FinanceFxPolicy" (
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "bookId" TEXT PRIMARY KEY,
  "realizedGainAccountId" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE RESTRICT,
  "realizedLossAccountId" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE RESTRICT,
  "unrealizedGainAccountId" TEXT REFERENCES "Account"("id") ON DELETE RESTRICT,
  "unrealizedLossAccountId" TEXT REFERENCES "Account"("id") ON DELETE RESTRICT,
  "assetAdjustmentAccountId" TEXT REFERENCES "Account"("id") ON DELETE RESTRICT,
  "liabilityAdjustmentAccountId" TEXT REFERENCES "Account"("id") ON DELETE RESTRICT,
  "monetaryAccountIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("companyId", "bookId") REFERENCES "AccountingBook"("companyId", "id") ON DELETE RESTRICT,
  CHECK (
    num_nonnulls("unrealizedGainAccountId", "unrealizedLossAccountId", "assetAdjustmentAccountId", "liabilityAdjustmentAccountId") = 4
    OR (num_nonnulls("unrealizedGainAccountId", "unrealizedLossAccountId", "assetAdjustmentAccountId", "liabilityAdjustmentAccountId") = 0
      AND cardinality("monetaryAccountIds") = 0)
  )
);

CREATE TABLE "FinanceFxRun" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT,
  "accountingDate" DATE NOT NULL,
  "status" "FinanceFxRunStatus" NOT NULL DEFAULT 'SUBMITTED',
  "requestKey" TEXT NOT NULL,
  "previewFingerprint" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "preparedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "approvedById" TEXT REFERENCES "User"("id") ON DELETE RESTRICT,
  "decisionAt" TIMESTAMPTZ(3),
  "decisionReason" TEXT,
  "postedEntryId" TEXT REFERENCES "JournalEntry"("id") ON DELETE RESTRICT,
  "reversalEntryId" TEXT REFERENCES "JournalEntry"("id") ON DELETE RESTRICT,
  "reversalDate" DATE,
  "reversalReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("companyId", "bookId") REFERENCES "AccountingBook"("companyId", "id") ON DELETE RESTRICT,
  CHECK ("approvedById" IS NULL OR "approvedById" <> "preparedById"),
  CHECK (("status" IN ('POSTED', 'REVERSED')) = ("postedEntryId" IS NOT NULL)),
  CHECK ("status" NOT IN ('APPROVED', 'REJECTED', 'POSTED', 'REVERSED') OR ("approvedById" IS NOT NULL AND "decisionAt" IS NOT NULL)),
  CHECK ("reversalDate" IS NULL OR "reversalDate" >= "accountingDate"),
  CHECK (("status" = 'REVERSED' AND num_nonnulls("reversalEntryId", "reversalDate", "reversalReason") = 3)
     OR ("status" <> 'REVERSED' AND num_nonnulls("reversalEntryId", "reversalDate", "reversalReason") = 0))
);

CREATE UNIQUE INDEX "FinanceFxRun_companyId_requestKey_key" ON "FinanceFxRun"("companyId", "requestKey");
CREATE UNIQUE INDEX "FinanceFxRun_postedEntryId_key" ON "FinanceFxRun"("postedEntryId");
CREATE UNIQUE INDEX "FinanceFxRun_reversalEntryId_key" ON "FinanceFxRun"("reversalEntryId");
CREATE UNIQUE INDEX "FinanceFxRun_open_valuation_key" ON "FinanceFxRun"("companyId", "bookId", "branchId")
  WHERE "status" IN ('SUBMITTED', 'APPROVED', 'POSTED');
CREATE INDEX "FinanceFxRun_workspace_date_idx" ON "FinanceFxRun"("organizationId", "companyId", "bookId", "branchId", "accountingDate");

CREATE FUNCTION sigma_finance_fx_run_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'FX run history cannot be deleted';
  END IF;
  IF (OLD."id", OLD."organizationId", OLD."companyId", OLD."bookId", OLD."branchId", OLD."accountingDate", OLD."requestKey",
      OLD."previewFingerprint", OLD."snapshot", OLD."preparedById", OLD."createdAt")
    IS DISTINCT FROM
    (NEW."id", NEW."organizationId", NEW."companyId", NEW."bookId", NEW."branchId", NEW."accountingDate", NEW."requestKey",
      NEW."previewFingerprint", NEW."snapshot", NEW."preparedById", NEW."createdAt")
    OR NOT (
      (OLD."status" = 'SUBMITTED' AND NEW."status" IN ('APPROVED', 'REJECTED', 'CANCELLED'))
      OR (OLD."status" = 'APPROVED' AND NEW."status" IN ('POSTED', 'CANCELLED'))
      OR (OLD."status" = 'POSTED' AND NEW."status" = 'REVERSED')
    )
    OR (OLD."postedEntryId" IS NOT NULL AND OLD."postedEntryId" IS DISTINCT FROM NEW."postedEntryId")
    OR (OLD."decisionAt" IS NOT NULL AND
      (OLD."approvedById", OLD."decisionAt", OLD."decisionReason") IS DISTINCT FROM (NEW."approvedById", NEW."decisionAt", NEW."decisionReason")) THEN
    RAISE EXCEPTION 'Invalid FX run lifecycle or historical change';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "FinanceFxRun_history" BEFORE UPDATE OR DELETE ON "FinanceFxRun"
  FOR EACH ROW EXECUTE FUNCTION sigma_finance_fx_run_history();
