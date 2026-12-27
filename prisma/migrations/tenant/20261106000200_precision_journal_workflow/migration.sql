-- Validate numeric data before widening precision or converting financial floats.
-- Guard effective history against editing through an accidental future write path.
CREATE FUNCTION sigma_protect_ledger_lines() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE entry_status TEXT;
BEGIN
 SELECT status::text INTO entry_status FROM "JournalEntry" WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD."journalEntryId" ELSE NEW."journalEntryId" END;
 IF entry_status IN ('POSTED','REVERSED') THEN RAISE EXCEPTION 'Posted ledger lines are immutable; use a reversal'; END IF;
 IF TG_OP='UPDATE' THEN
  SELECT status::text INTO entry_status FROM "JournalEntry" WHERE id=OLD."journalEntryId";
  IF entry_status IN ('POSTED','REVERSED') THEN RAISE EXCEPTION 'Posted ledger lines cannot be moved'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER sigma_immutable_ledger_lines BEFORE INSERT OR UPDATE OR DELETE ON "JournalItem" FOR EACH ROW EXECUTE FUNCTION sigma_protect_ledger_lines();
CREATE FUNCTION sigma_protect_ledger_entries() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE total_debit NUMERIC; total_credit NUMERIC; line_count INTEGER;
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status::text IN ('POSTED','REVERSED') THEN RAISE EXCEPTION 'Posted journal entries cannot be deleted'; END IF; RETURN OLD;
 END IF;
 IF OLD.status::text IN ('POSTED','REVERSED') THEN
  IF (to_jsonb(NEW)-ARRAY['status','reversedEntryId','updatedAt','updatedById']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','reversedEntryId','updatedAt','updatedById']) THEN RAISE EXCEPTION 'Posted journal entries are immutable'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status::text='POSTED' AND NEW.status::text='REVERSED' AND NEW."reversedEntryId" IS NOT NULL) THEN RAISE EXCEPTION 'Invalid posted journal transition'; END IF;
  IF OLD."reversedEntryId" IS NOT NULL AND NEW."reversedEntryId" IS DISTINCT FROM OLD."reversedEntryId" THEN RAISE EXCEPTION 'Reversal links are immutable'; END IF;
 END IF;
 IF OLD.status::text='DRAFT' AND NEW.status::text='POSTED' THEN
  SELECT COALESCE(SUM(debit),0),COALESCE(SUM(credit),0),COUNT(*) INTO total_debit,total_credit,line_count FROM "JournalItem" WHERE "journalEntryId"=NEW.id;
  IF line_count<2 OR total_debit<=0 OR total_debit<>total_credit THEN RAISE EXCEPTION 'Cannot post an unbalanced journal'; END IF;
  IF EXISTS(SELECT 1 FROM "JournalItem" i JOIN "Account" a ON a.id=i."accountId" WHERE i."journalEntryId"=NEW.id AND
   (i.debit<0 OR i.credit<0 OR (i.debit>0 AND i.credit>0) OR i."organizationId"<>NEW."organizationId" OR a."companyId"<>NEW."companyId"
   OR (a."branchId" IS NOT NULL AND a."branchId" IS DISTINCT FROM i."branchId") OR (NEW."branchId" IS NOT NULL AND NEW."branchId" IS DISTINCT FROM i."branchId"))) THEN RAISE EXCEPTION 'Invalid journal company, branch or amounts'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sigma_immutable_ledger_entries BEFORE UPDATE OR DELETE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION sigma_protect_ledger_entries();
-- Float conversion uses PostgreSQL numeric conversion, then the explicit target scale.
ALTER TABLE "JournalEntry" ADD COLUMN "requestFingerprint" TEXT;
ALTER TABLE "AccountingSettings" ADD COLUMN "requireJournalApproval" BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN "roundingAccountId" TEXT REFERENCES "Account"(id) ON DELETE RESTRICT;
ALTER TABLE "AccountingSettings" ALTER COLUMN "requireJournalApproval" SET DEFAULT TRUE;
CREATE TYPE "JournalDraftStatus" AS ENUM ('DRAFT','SUBMITTED','APPROVED','REJECTED','POSTED','CANCELLED');
CREATE TABLE "JournalDraft" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "companyId" TEXT NOT NULL, "bookId" TEXT NOT NULL,
 "branchId" TEXT REFERENCES "Branch"(id) ON DELETE RESTRICT, "kind" TEXT NOT NULL DEFAULT 'MANUAL',
 "status" "JournalDraftStatus" NOT NULL DEFAULT 'DRAFT', "payload" JSONB NOT NULL, "fingerprint" TEXT NOT NULL,
 "preparedById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 "approvedById" TEXT REFERENCES "User"(id) ON DELETE RESTRICT,
 "submittedAt" TIMESTAMP(3), "approvedAt" TIMESTAMP(3),
 "postedEntryId" TEXT REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
 "rejectionReason" TEXT, "revision" INTEGER NOT NULL DEFAULT 1,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id),
 FOREIGN KEY ("companyId","bookId") REFERENCES "AccountingBook"("companyId",id),
 CHECK ("approvedById" IS NULL OR "approvedById" <> "preparedById")
);
CREATE UNIQUE INDEX "JournalDraft_postedEntryId_key" ON "JournalDraft"("postedEntryId");
CREATE INDEX "JournalDraft_organizationId_companyId_bookId_status_createdAt_idx" ON "JournalDraft"("organizationId","companyId","bookId",status,"createdAt");
CREATE TYPE "FinanceJobStatus" AS ENUM ('PENDING','RUNNING','SUCCEEDED','FAILED','UNCONFIGURED');
CREATE TABLE "FinanceJob" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "companyId" TEXT NOT NULL,
 "bookId" TEXT, "branchId" TEXT REFERENCES "Branch"(id) ON DELETE RESTRICT,
 "kind" TEXT NOT NULL, "deduplicationKey" TEXT NOT NULL, "payload" JSONB NOT NULL,
 "status" "FinanceJobStatus" NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0,
 "maxAttempts" INTEGER NOT NULL DEFAULT 5, "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "leasedUntil" TIMESTAMP(3), "leaseToken" TEXT, "lastError" TEXT, "completedAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","companyId") REFERENCES "Company"("organizationId",id),
 FOREIGN KEY ("companyId","bookId") REFERENCES "AccountingBook"("companyId",id),
 CHECK (attempts >= 0 AND "maxAttempts" BETWEEN 1 AND 20)
);
CREATE UNIQUE INDEX "FinanceJob_organizationId_companyId_deduplicationKey_key" ON "FinanceJob"("organizationId","companyId","deduplicationKey");
CREATE INDEX "FinanceJob_status_availableAt_leasedUntil_idx" ON "FinanceJob"(status,"availableAt","leasedUntil");
CREATE TABLE "FinanceJobAttempt" (
 "id" TEXT PRIMARY KEY, "jobId" TEXT NOT NULL REFERENCES "FinanceJob"(id) ON DELETE RESTRICT,
 "attempt" INTEGER NOT NULL, "leaseToken" TEXT NOT NULL, "status" TEXT NOT NULL,
 "error" TEXT, "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "finishedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "FinanceJobAttempt_jobId_attempt_key" ON "FinanceJobAttempt"("jobId",attempt);
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "EmployeeProfile" WHERE "salary"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in EmployeeProfile.salary; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "EmployeeProfile" ALTER COLUMN "salary" TYPE DECIMAL(24, 6) USING "salary"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalaryHistory" WHERE "previousSalary"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalaryHistory.previousSalary; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalaryHistory" ALTER COLUMN "previousSalary" TYPE DECIMAL(24, 6) USING "previousSalary"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalaryHistory" WHERE "newSalary"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalaryHistory.newSalary; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalaryHistory" ALTER COLUMN "newSalary" TYPE DECIMAL(24, 6) USING "newSalary"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Asset" WHERE "totalValue"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Asset.totalValue; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Asset" ALTER COLUMN "totalValue" TYPE DECIMAL(24, 6) USING "totalValue"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Asset" WHERE "currentValue"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Asset.currentValue; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Asset" ALTER COLUMN "currentValue" TYPE DECIMAL(24, 6) USING "currentValue"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Asset" WHERE "purchaseCost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Asset.purchaseCost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Asset" ALTER COLUMN "purchaseCost" TYPE DECIMAL(24, 6) USING "purchaseCost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Asset" WHERE "salvageValue"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Asset.salvageValue; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Asset" ALTER COLUMN "salvageValue" TYPE DECIMAL(24, 6) USING "salvageValue"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "DepreciationEntry" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in DepreciationEntry.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "DepreciationEntry" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "DepreciationEntry" WHERE "bookValue"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in DepreciationEntry.bookValue; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "DepreciationEntry" ALTER COLUMN "bookValue" TYPE DECIMAL(24, 6) USING "bookValue"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "MaintenanceRecord" WHERE "cost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in MaintenanceRecord.cost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "MaintenanceRecord" ALTER COLUMN "cost" TYPE DECIMAL(24, 6) USING "cost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Account" WHERE "balance"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Account.balance; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Account" ALTER COLUMN "balance" TYPE DECIMAL(24, 6) USING "balance"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Account" WHERE "openingBalance"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Account.openingBalance; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Account" ALTER COLUMN "openingBalance" TYPE DECIMAL(24, 6) USING "openingBalance"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Expense" WHERE "subtotal"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Expense.subtotal; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Expense" ALTER COLUMN "subtotal" TYPE DECIMAL(24, 6) USING "subtotal"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Expense" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Expense.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Expense" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Expense" WHERE "exchangeRate"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Expense.exchangeRate; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Expense" ALTER COLUMN "exchangeRate" TYPE DECIMAL(28, 12) USING "exchangeRate"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Expense" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Expense.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Expense" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "ExpenseReport" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in ExpenseReport.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "ExpenseReport" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Budget" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Budget.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Budget" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "BudgetLine" WHERE "plannedAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in BudgetLine.plannedAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "BudgetLine" ALTER COLUMN "plannedAmount" TYPE DECIMAL(24, 6) USING "plannedAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "BudgetLine" WHERE "actualAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in BudgetLine.actualAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "BudgetLine" ALTER COLUMN "actualAmount" TYPE DECIMAL(24, 6) USING "actualAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "TaxRate" WHERE "rate"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in TaxRate.rate; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "TaxRate" ALTER COLUMN "rate" TYPE DECIMAL(28, 12) USING "rate"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "ExchangeRate" WHERE "rate"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in ExchangeRate.rate; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "ExchangeRate" ALTER COLUMN "rate" TYPE DECIMAL(28, 12) USING "rate"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "BankStatement" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in BankStatement.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "BankStatement" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "BankReconciliation" WHERE "closingBalance"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in BankReconciliation.closingBalance; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "BankReconciliation" ALTER COLUMN "closingBalance" TYPE DECIMAL(24, 6) USING "closingBalance"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "JournalItem" WHERE "debit"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in JournalItem.debit; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "JournalItem" ALTER COLUMN "debit" TYPE DECIMAL(24, 6) USING "debit"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "JournalItem" WHERE "credit"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in JournalItem.credit; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "JournalItem" ALTER COLUMN "credit" TYPE DECIMAL(24, 6) USING "credit"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "JournalItem" WHERE "amountCurrency"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in JournalItem.amountCurrency; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "JournalItem" ALTER COLUMN "amountCurrency" TYPE DECIMAL(24, 6) USING "amountCurrency"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "JournalItem" WHERE "exchangeRate"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in JournalItem.exchangeRate; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "JournalItem" ALTER COLUMN "exchangeRate" TYPE DECIMAL(28, 12) USING "exchangeRate"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "AccountingPayment" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in AccountingPayment.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "AccountingPayment" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PayrollComponent" WHERE "value"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PayrollComponent.value; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PayrollComponent" ALTER COLUMN "value" TYPE DECIMAL(28, 12) USING "value"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PayrollRun" WHERE "totalGross"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PayrollRun.totalGross; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PayrollRun" ALTER COLUMN "totalGross" TYPE DECIMAL(24, 6) USING "totalGross"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PayrollRun" WHERE "totalDeductions"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PayrollRun.totalDeductions; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PayrollRun" ALTER COLUMN "totalDeductions" TYPE DECIMAL(24, 6) USING "totalDeductions"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PayrollRun" WHERE "totalNet"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PayrollRun.totalNet; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PayrollRun" ALTER COLUMN "totalNet" TYPE DECIMAL(24, 6) USING "totalNet"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Payslip" WHERE "grossSalary"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Payslip.grossSalary; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Payslip" ALTER COLUMN "grossSalary" TYPE DECIMAL(24, 6) USING "grossSalary"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Payslip" WHERE "totalDeductions"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Payslip.totalDeductions; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Payslip" ALTER COLUMN "totalDeductions" TYPE DECIMAL(24, 6) USING "totalDeductions"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Payslip" WHERE "netSalary"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Payslip.netSalary; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Payslip" ALTER COLUMN "netSalary" TYPE DECIMAL(24, 6) USING "netSalary"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PayslipLine" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PayslipLine.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PayslipLine" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Loan" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Loan.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Loan" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Loan" WHERE "remainingAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Loan.remainingAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Loan" ALTER COLUMN "remainingAmount" TYPE DECIMAL(24, 6) USING "remainingAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Loan" WHERE "monthlyInstallment"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Loan.monthlyInstallment; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Loan" ALTER COLUMN "monthlyInstallment" TYPE DECIMAL(24, 6) USING "monthlyInstallment"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "LoanRepayment" WHERE "amount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in LoanRepayment.amount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "LoanRepayment" ALTER COLUMN "amount" TYPE DECIMAL(24, 6) USING "amount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "RecruitmentApplication" WHERE "expectedSalary"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in RecruitmentApplication.expectedSalary; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "RecruitmentApplication" ALTER COLUMN "expectedSalary" TYPE DECIMAL(24, 6) USING "expectedSalary"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Product" WHERE "costPrice"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Product.costPrice; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Product" ALTER COLUMN "costPrice" TYPE DECIMAL(28, 8) USING "costPrice"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Product" WHERE "salePrice"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Product.salePrice; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Product" ALTER COLUMN "salePrice" TYPE DECIMAL(28, 8) USING "salePrice"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Product" WHERE "minStockLevel"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Product.minStockLevel; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Product" ALTER COLUMN "minStockLevel" TYPE DECIMAL(28, 8) USING "minStockLevel"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Product" WHERE "maxStockLevel"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Product.maxStockLevel; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Product" ALTER COLUMN "maxStockLevel" TYPE DECIMAL(28, 8) USING "maxStockLevel"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Product" WHERE "reorderPoint"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Product.reorderPoint; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Product" ALTER COLUMN "reorderPoint" TYPE DECIMAL(28, 8) USING "reorderPoint"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "StockMove" WHERE "quantity"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in StockMove.quantity; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "StockMove" ALTER COLUMN "quantity" TYPE DECIMAL(28, 8) USING "quantity"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "StockMove" WHERE "unitCost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in StockMove.unitCost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "StockMove" ALTER COLUMN "unitCost" TYPE DECIMAL(28, 8) USING "unitCost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "StockValuation" WHERE "quantity"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in StockValuation.quantity; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "StockValuation" ALTER COLUMN "quantity" TYPE DECIMAL(28, 8) USING "quantity"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "StockValuation" WHERE "unitCost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in StockValuation.unitCost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "StockValuation" ALTER COLUMN "unitCost" TYPE DECIMAL(28, 8) USING "unitCost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "StockValuation" WHERE "totalValue"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in StockValuation.totalValue; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "StockValuation" ALTER COLUMN "totalValue" TYPE DECIMAL(24, 6) USING "totalValue"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InventoryAdjustmentLine" WHERE "expectedQty"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InventoryAdjustmentLine.expectedQty; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InventoryAdjustmentLine" ALTER COLUMN "expectedQty" TYPE DECIMAL(28, 8) USING "expectedQty"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InventoryAdjustmentLine" WHERE "actualQty"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InventoryAdjustmentLine.actualQty; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InventoryAdjustmentLine" ALTER COLUMN "actualQty" TYPE DECIMAL(28, 8) USING "actualQty"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InventoryAdjustmentLine" WHERE "difference"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InventoryAdjustmentLine.difference; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InventoryAdjustmentLine" ALTER COLUMN "difference" TYPE DECIMAL(28, 8) USING "difference"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "VendorPriceList" WHERE "unitPrice"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in VendorPriceList.unitPrice; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "VendorPriceList" ALTER COLUMN "unitPrice" TYPE DECIMAL(28, 8) USING "unitPrice"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "VendorPriceList" WHERE "minQty"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in VendorPriceList.minQty; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "VendorPriceList" ALTER COLUMN "minQty" TYPE DECIMAL(28, 8) USING "minQty"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrder" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrder.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrder" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrder.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrder" WHERE "discountAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrder.discountAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "discountAmount" TYPE DECIMAL(24, 6) USING "discountAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrderLine" WHERE "quantity"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrderLine.quantity; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrderLine" ALTER COLUMN "quantity" TYPE DECIMAL(28, 8) USING "quantity"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrderLine" WHERE "unitPrice"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrderLine.unitPrice; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrderLine" ALTER COLUMN "unitPrice" TYPE DECIMAL(28, 8) USING "unitPrice"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrderLine" WHERE "discount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrderLine.discount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrderLine" ALTER COLUMN "discount" TYPE DECIMAL(24, 6) USING "discount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrderLine" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrderLine.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrderLine" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrderLine" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrderLine.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrderLine" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "PurchaseOrderLine" WHERE "receivedQty"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in PurchaseOrderLine.receivedQty; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "PurchaseOrderLine" ALTER COLUMN "receivedQty" TYPE DECIMAL(28, 8) USING "receivedQty"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "GoodsReceiptLine" WHERE "quantity"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in GoodsReceiptLine.quantity; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "GoodsReceiptLine" ALTER COLUMN "quantity" TYPE DECIMAL(28, 8) USING "quantity"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "GoodsReceiptLine" WHERE "unitCost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in GoodsReceiptLine.unitCost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "GoodsReceiptLine" ALTER COLUMN "unitCost" TYPE DECIMAL(28, 8) USING "unitCost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Customer" WHERE "creditLimit"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Customer.creditLimit; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Customer" ALTER COLUMN "creditLimit" TYPE DECIMAL(24, 6) USING "creditLimit"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrder" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrder.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrder" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrder" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrder.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrder" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrder" WHERE "discountAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrder.discountAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrder" ALTER COLUMN "discountAmount" TYPE DECIMAL(24, 6) USING "discountAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "quantity"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.quantity; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "quantity" TYPE DECIMAL(28, 8) USING "quantity"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "unitPrice"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.unitPrice; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "unitPrice" TYPE DECIMAL(28, 8) USING "unitPrice"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "discount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.discount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "discount" TYPE DECIMAL(24, 6) USING "discount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "deliveredQty"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.deliveredQty; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "deliveredQty" TYPE DECIMAL(28, 8) USING "deliveredQty"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "SalesOrderLine" WHERE "invoicedQty"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in SalesOrderLine.invoicedQty; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "SalesOrderLine" ALTER COLUMN "invoicedQty" TYPE DECIMAL(28, 8) USING "invoicedQty"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Invoice" WHERE "subtotal"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Invoice.subtotal; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Invoice" ALTER COLUMN "subtotal" TYPE DECIMAL(24, 6) USING "subtotal"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Invoice" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Invoice.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Invoice" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Invoice" WHERE "discountAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Invoice.discountAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Invoice" ALTER COLUMN "discountAmount" TYPE DECIMAL(24, 6) USING "discountAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Invoice" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Invoice.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Invoice" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Invoice" WHERE "paidAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Invoice.paidAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Invoice" ALTER COLUMN "paidAmount" TYPE DECIMAL(24, 6) USING "paidAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InvoiceLine" WHERE "quantity"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InvoiceLine.quantity; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InvoiceLine" ALTER COLUMN "quantity" TYPE DECIMAL(28, 8) USING "quantity"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InvoiceLine" WHERE "unitPrice"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InvoiceLine.unitPrice; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InvoiceLine" ALTER COLUMN "unitPrice" TYPE DECIMAL(28, 8) USING "unitPrice"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InvoiceLine" WHERE "discount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InvoiceLine.discount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InvoiceLine" ALTER COLUMN "discount" TYPE DECIMAL(24, 6) USING "discount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InvoiceLine" WHERE "taxAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InvoiceLine.taxAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InvoiceLine" ALTER COLUMN "taxAmount" TYPE DECIMAL(24, 6) USING "taxAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "InvoiceLine" WHERE "totalAmount"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in InvoiceLine.totalAmount; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "InvoiceLine" ALTER COLUMN "totalAmount" TYPE DECIMAL(24, 6) USING "totalAmount"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "CrmLead" WHERE "expectedRevenue"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in CrmLead.expectedRevenue; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "CrmLead" ALTER COLUMN "expectedRevenue" TYPE DECIMAL(24, 6) USING "expectedRevenue"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "Project" WHERE "budget"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in Project.budget; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "Project" ALTER COLUMN "budget" TYPE DECIMAL(24, 6) USING "budget"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "ProjectTimesheet" WHERE "hours"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in ProjectTimesheet.hours; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "ProjectTimesheet" ALTER COLUMN "hours" TYPE DECIMAL(28, 8) USING "hours"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetVehicle" WHERE "purchaseCost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetVehicle.purchaseCost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetVehicle" ALTER COLUMN "purchaseCost" TYPE DECIMAL(24, 6) USING "purchaseCost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetContract" WHERE "dailyAllowance"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetContract.dailyAllowance; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetContract" ALTER COLUMN "dailyAllowance" TYPE DECIMAL(24, 6) USING "dailyAllowance"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetFuelLog" WHERE "liters"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetFuelLog.liters; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetFuelLog" ALTER COLUMN "liters" TYPE DECIMAL(28, 8) USING "liters"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetFuelLog" WHERE "costPerLiter"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetFuelLog.costPerLiter; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetFuelLog" ALTER COLUMN "costPerLiter" TYPE DECIMAL(28, 8) USING "costPerLiter"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetFuelLog" WHERE "totalCost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetFuelLog.totalCost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetFuelLog" ALTER COLUMN "totalCost" TYPE DECIMAL(24, 6) USING "totalCost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetServiceLog" WHERE "cost"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetServiceLog.cost; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetServiceLog" ALTER COLUMN "cost" TYPE DECIMAL(24, 6) USING "cost"::numeric;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "FleetServiceLog" WHERE "odometer"::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Non-finite value in FleetServiceLog.odometer; repair explicitly before migration'; END IF; END $$;
ALTER TABLE "FleetServiceLog" ALTER COLUMN "odometer" TYPE DECIMAL(24, 6) USING "odometer"::numeric;
