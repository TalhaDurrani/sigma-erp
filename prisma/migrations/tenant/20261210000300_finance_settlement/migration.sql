CREATE TYPE "SettlementSide" AS ENUM ('RECEIVABLE', 'PAYABLE');
CREATE TYPE "SettlementKind" AS ENUM ('OPENING', 'PAYMENT', 'REFUND', 'OFFSET');
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'POSTED', 'REVERSED', 'CANCELLED');

CREATE TABLE "SettlementTerm" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  schedule JSONB NOT NULL,
  "createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id),
  UNIQUE ("companyId",code)
);
CREATE TABLE "SettlementOperation" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL REFERENCES "Branch"(id) ON DELETE RESTRICT,
  kind "SettlementKind" NOT NULL,
  side "SettlementSide" NOT NULL,
  "partyRef" TEXT NOT NULL,
  "partyName" TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  date DATE NOT NULL,
  reference TEXT NOT NULL,
  "openingKey" TEXT,
  amount DECIMAL(24,6) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'),
  payload JSONB NOT NULL,
  "requestKey" TEXT NOT NULL,
  "requestFingerprint" TEXT NOT NULL,
  "previewFingerprint" TEXT,
  result JSONB,
  status "SettlementStatus" NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  "approvedById" TEXT REFERENCES "User"(id) ON DELETE RESTRICT,
  "postedById" TEXT REFERENCES "User"(id) ON DELETE RESTRICT,
  "reversedById" TEXT REFERENCES "User"(id) ON DELETE RESTRICT,
  "reversedOn" DATE,
  "reversalReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "postedAt" TIMESTAMPTZ(3),
  FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id),
  UNIQUE ("companyId","requestKey"),
  UNIQUE ("companyId","openingKey"),
  CHECK ("approvedById" IS NULL OR "approvedById" <> "createdById"),
  CHECK (("reversedOn" IS NOT NULL) = (status = 'REVERSED')),
  CHECK ("reversedOn" IS NULL OR "reversedOn" >= date)
);
CREATE INDEX "SettlementOperation_organizationId_companyId_branchId_date_idx"
  ON "SettlementOperation"("organizationId","companyId","branchId",date);
CREATE TABLE "SettlementOpenItem" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL REFERENCES "Branch"(id) ON DELETE RESTRICT,
  "operationId" TEXT NOT NULL UNIQUE REFERENCES "SettlementOperation"(id) ON DELETE RESTRICT,
  "isCredit" BOOLEAN NOT NULL DEFAULT FALSE,
  amount DECIMAL(24,6) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'),
  FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id)
);
CREATE INDEX "SettlementOpenItem_organizationId_companyId_branchId_idx"
  ON "SettlementOpenItem"("organizationId","companyId","branchId");
CREATE TABLE "SettlementInstallment" (
  id TEXT PRIMARY KEY,
  "openItemId" TEXT NOT NULL REFERENCES "SettlementOpenItem"(id) ON DELETE RESTRICT,
  number INTEGER NOT NULL CHECK (number > 0),
  "dueDate" DATE NOT NULL,
  amount DECIMAL(24,6) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'),
  UNIQUE ("openItemId",number)
);
CREATE INDEX "SettlementInstallment_dueDate_idx" ON "SettlementInstallment"("dueDate");
CREATE TABLE "SettlementInstallmentBook" (
  "installmentId" TEXT NOT NULL REFERENCES "SettlementInstallment"(id) ON DELETE RESTRICT,
  "bookId" TEXT NOT NULL REFERENCES "AccountingBook"(id) ON DELETE RESTRICT,
  "accountId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE RESTRICT,
  carrying DECIMAL(24,6) NOT NULL CHECK (carrying >= 0 AND carrying <> 'NaN'),
  PRIMARY KEY ("installmentId","bookId")
);
CREATE INDEX "SettlementInstallmentBook_bookId_accountId_idx"
  ON "SettlementInstallmentBook"("bookId","accountId");
CREATE TABLE "SettlementAllocation" (
  id TEXT PRIMARY KEY,
  "operationId" TEXT NOT NULL REFERENCES "SettlementOperation"(id) ON DELETE RESTRICT,
  "installmentId" TEXT NOT NULL REFERENCES "SettlementInstallment"(id) ON DELETE RESTRICT,
  amount DECIMAL(24,6) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'),
  UNIQUE ("operationId","installmentId")
);
CREATE INDEX "SettlementAllocation_installmentId_idx" ON "SettlementAllocation"("installmentId");
CREATE TABLE "SettlementAllocationBook" (
  "allocationId" TEXT NOT NULL REFERENCES "SettlementAllocation"(id) ON DELETE RESTRICT,
  "bookId" TEXT NOT NULL REFERENCES "AccountingBook"(id) ON DELETE RESTRICT,
  carrying DECIMAL(24,6) NOT NULL CHECK (carrying >= 0 AND carrying <> 'NaN'),
  PRIMARY KEY ("allocationId","bookId")
);
CREATE TABLE "SettlementLedgerLink" (
  "operationId" TEXT NOT NULL REFERENCES "SettlementOperation"(id) ON DELETE RESTRICT,
  "bookId" TEXT NOT NULL REFERENCES "AccountingBook"(id) ON DELETE RESTRICT,
  "entryId" TEXT NOT NULL UNIQUE REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  reversal BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY ("operationId","bookId",reversal)
);

CREATE FUNCTION sigma_settlement_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Settlement history is immutable';
  END IF;
  IF (OLD.status = 'POSTED' AND (
    NEW.status <> 'REVERSED'
    OR (to_jsonb(NEW) - ARRAY['status','reversedOn','reversedById','reversalReason'])
      IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','reversedOn','reversedById','reversalReason'])
  )) OR OLD.status = 'REVERSED' THEN
    RAISE EXCEPTION 'Posted settlement history is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "SettlementOperation_history_guard"
  BEFORE UPDATE OR DELETE ON "SettlementOperation"
  FOR EACH ROW EXECUTE FUNCTION sigma_settlement_guard();

CREATE FUNCTION sigma_settlement_snapshot_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Settlement snapshots are immutable';
END
$$;
CREATE TRIGGER "SettlementTerm_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementTerm" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
CREATE TRIGGER "SettlementOpenItem_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementOpenItem" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
CREATE TRIGGER "SettlementInstallment_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementInstallment" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
CREATE TRIGGER "SettlementInstallmentBook_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementInstallmentBook" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
CREATE TRIGGER "SettlementAllocation_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementAllocation" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
CREATE TRIGGER "SettlementAllocationBook_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementAllocationBook" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
CREATE TRIGGER "SettlementLedgerLink_snapshot_guard"
  BEFORE UPDATE OR DELETE ON "SettlementLedgerLink" FOR EACH ROW EXECUTE FUNCTION sigma_settlement_snapshot_guard();
