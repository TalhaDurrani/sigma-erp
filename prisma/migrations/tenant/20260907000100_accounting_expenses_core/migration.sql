-- Extend existing enums without removing legacy values.
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'POSTED';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_PAID';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TYPE "JournalEntryStatus" ADD VALUE IF NOT EXISTS 'REVERSED';

CREATE TYPE "ExpenseReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REFUSED', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');
CREATE TYPE "AccountingJournalType" AS ENUM ('SALES', 'PURCHASE', 'BANK', 'CASH', 'CREDIT_CARD', 'MISCELLANEOUS');
CREATE TYPE "FiscalPeriodStatus" AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE "AccountingPaymentType" AS ENUM ('CUSTOMER_RECEIPT', 'VENDOR_PAYMENT', 'EMPLOYEE_REIMBURSEMENT', 'INTERNAL_TRANSFER');
CREATE TYPE "AccountingPaymentStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- Store money as exact numerics. Existing values are rounded to four decimal places.
ALTER TABLE "Account"
  ALTER COLUMN "balance" TYPE DECIMAL(19,4) USING ROUND("balance"::numeric, 4),
  ALTER COLUMN "openingBalance" TYPE DECIMAL(19,4) USING ROUND("openingBalance"::numeric, 4);
ALTER TABLE "Expense" ALTER COLUMN "amount" TYPE DECIMAL(19,4) USING ROUND("amount"::numeric, 4);
ALTER TABLE "Budget"
  ALTER COLUMN "totalAmount" TYPE DECIMAL(19,4) USING ROUND("totalAmount"::numeric, 4);
ALTER TABLE "BudgetLine"
  ALTER COLUMN "plannedAmount" TYPE DECIMAL(19,4) USING ROUND("plannedAmount"::numeric, 4),
  ALTER COLUMN "actualAmount" TYPE DECIMAL(19,4) USING ROUND("actualAmount"::numeric, 4);
ALTER TABLE "TaxRate" ALTER COLUMN "rate" TYPE DECIMAL(19,8) USING ROUND("rate"::numeric, 8);
ALTER TABLE "ExchangeRate" ALTER COLUMN "rate" TYPE DECIMAL(19,8) USING ROUND("rate"::numeric, 8);
ALTER TABLE "BankStatement" ALTER COLUMN "amount" TYPE DECIMAL(19,4) USING ROUND("amount"::numeric, 4);
ALTER TABLE "BankReconciliation" ALTER COLUMN "closingBalance" TYPE DECIMAL(19,4) USING ROUND("closingBalance"::numeric, 4);
ALTER TABLE "JournalItem"
  ALTER COLUMN "debit" TYPE DECIMAL(19,4) USING ROUND("debit"::numeric, 4),
  ALTER COLUMN "credit" TYPE DECIMAL(19,4) USING ROUND("credit"::numeric, 4);

CREATE TABLE "AccountingSettings" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "baseCurrency" TEXT NOT NULL,
  "countryCode" TEXT NOT NULL,
  "localizationPack" TEXT NOT NULL,
  "localizationVersion" INTEGER NOT NULL DEFAULT 1,
  "fiscalYearStartMonth" INTEGER NOT NULL DEFAULT 1,
  "fiscalYearStartDay" INTEGER NOT NULL DEFAULT 1,
  "lockDate" TIMESTAMP(3),
  "defaultReceivableId" TEXT,
  "defaultPayableId" TEXT,
  "employeePayableId" TEXT,
  "exchangeGainAccountId" TEXT,
  "exchangeLossAccountId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AccountingSettings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountingSettings_organizationId_key" ON "AccountingSettings"("organizationId");

CREATE TABLE "AccountingJournal" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "branchId" TEXT,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "type" "AccountingJournalType" NOT NULL,
  "currency" TEXT,
  "defaultDebitAccountId" TEXT,
  "defaultCreditAccountId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AccountingJournal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountingJournal_organizationId_code_key" ON "AccountingJournal"("organizationId", "code");
CREATE INDEX "AccountingJournal_organizationId_branchId_type_isActive_idx" ON "AccountingJournal"("organizationId", "branchId", "type", "isActive");
ALTER TABLE "AccountingJournal" ADD CONSTRAINT "AccountingJournal_defaultDebitAccountId_fkey" FOREIGN KEY ("defaultDebitAccountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AccountingJournal" ADD CONSTRAINT "AccountingJournal_defaultCreditAccountId_fkey" FOREIGN KEY ("defaultCreditAccountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "DocumentSequence" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "prefix" TEXT NOT NULL,
  "nextNumber" INTEGER NOT NULL DEFAULT 1,
  "padding" INTEGER NOT NULL DEFAULT 6,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DocumentSequence_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DocumentSequence_organizationId_key_key" ON "DocumentSequence"("organizationId", "key");

CREATE TABLE "FiscalPeriod" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "status" "FiscalPeriodStatus" NOT NULL DEFAULT 'OPEN',
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FiscalPeriod_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FiscalPeriod_organizationId_name_key" ON "FiscalPeriod"("organizationId", "name");
CREATE INDEX "FiscalPeriod_organizationId_status_startsAt_endsAt_idx" ON "FiscalPeriod"("organizationId", "status", "startsAt", "endsAt");

ALTER TABLE "JournalEntry"
  ADD COLUMN "journalId" TEXT,
  ADD COLUMN "entryNumber" TEXT,
  ADD COLUMN "sourceType" TEXT,
  ADD COLUMN "sourceId" TEXT,
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "reversedEntryId" TEXT;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "AccountingJournal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_reversedEntryId_fkey" FOREIGN KEY ("reversedEntryId") REFERENCES "JournalEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "JournalEntry_reversedEntryId_key" ON "JournalEntry"("reversedEntryId");
CREATE UNIQUE INDEX "JournalEntry_organizationId_entryNumber_key" ON "JournalEntry"("organizationId", "entryNumber");
CREATE UNIQUE INDEX "JournalEntry_organizationId_idempotencyKey_key" ON "JournalEntry"("organizationId", "idempotencyKey");
CREATE INDEX "JournalEntry_organizationId_branchId_status_date_idx" ON "JournalEntry"("organizationId", "branchId", "status", "date");
CREATE INDEX "JournalEntry_organizationId_sourceType_sourceId_idx" ON "JournalEntry"("organizationId", "sourceType", "sourceId");

CREATE TABLE "ExpenseReport" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "branchId" TEXT,
  "title" TEXT NOT NULL,
  "employeeUserId" TEXT NOT NULL,
  "responsibleId" TEXT,
  "status" "ExpenseReportStatus" NOT NULL DEFAULT 'DRAFT',
  "currency" TEXT NOT NULL,
  "totalAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
  "rejectionNote" TEXT,
  "submittedAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "postedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "journalEntryId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExpenseReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ExpenseReport_journalEntryId_key" ON "ExpenseReport"("journalEntryId");
CREATE INDEX "ExpenseReport_organizationId_branchId_status_createdAt_idx" ON "ExpenseReport"("organizationId", "branchId", "status", "createdAt");
CREATE INDEX "ExpenseReport_organizationId_employeeUserId_status_idx" ON "ExpenseReport"("organizationId", "employeeUserId", "status");
CREATE INDEX "ExpenseReport_organizationId_responsibleId_status_idx" ON "ExpenseReport"("organizationId", "responsibleId", "status");
ALTER TABLE "ExpenseReport" ADD CONSTRAINT "ExpenseReport_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ExpenseCategory"
  ADD COLUMN "code" TEXT,
  ADD COLUMN "defaultTaxId" TEXT,
  ADD COLUMN "isReimbursable" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_defaultTaxId_fkey" FOREIGN KEY ("defaultTaxId") REFERENCES "TaxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Expense"
  ADD COLUMN "reportId" TEXT,
  ADD COLUMN "expenseDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "merchant" TEXT,
  ADD COLUMN "subtotal" DECIMAL(19,4) NOT NULL DEFAULT 0,
  ADD COLUMN "exchangeRate" DECIMAL(19,8) NOT NULL DEFAULT 1;
ALTER TABLE "Expense" ALTER COLUMN "taxAmount" TYPE DECIMAL(19,4) USING ROUND("taxAmount"::numeric, 4);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ExpenseReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Expense_organizationId_branchId_status_expenseDate_idx" ON "Expense"("organizationId", "branchId", "status", "expenseDate");
CREATE INDEX "Expense_organizationId_createdById_status_idx" ON "Expense"("organizationId", "createdById", "status");
CREATE INDEX "Account_organizationId_type_isActive_idx" ON "Account"("organizationId", "type", "isActive");

ALTER TABLE "JournalItem"
  ADD COLUMN "amountCurrency" DECIMAL(19,4),
  ADD COLUMN "exchangeRate" DECIMAL(19,8);
CREATE INDEX "JournalItem_organizationId_branchId_accountId_createdAt_idx" ON "JournalItem"("organizationId", "branchId", "accountId", "createdAt");

CREATE TABLE "AccountingPayment" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "branchId" TEXT,
  "paymentNumber" TEXT NOT NULL,
  "type" "AccountingPaymentType" NOT NULL,
  "status" "AccountingPaymentStatus" NOT NULL DEFAULT 'POSTED',
  "amount" DECIMAL(19,4) NOT NULL,
  "currency" TEXT NOT NULL,
  "paymentDate" TIMESTAMP(3) NOT NULL,
  "memo" TEXT,
  "journalId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "sourceType" TEXT,
  "sourceId" TEXT,
  "journalEntryId" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountingPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountingPayment_journalEntryId_key" ON "AccountingPayment"("journalEntryId");
CREATE UNIQUE INDEX "AccountingPayment_organizationId_paymentNumber_key" ON "AccountingPayment"("organizationId", "paymentNumber");
CREATE UNIQUE INDEX "AccountingPayment_organizationId_idempotencyKey_key" ON "AccountingPayment"("organizationId", "idempotencyKey");
CREATE INDEX "AccountingPayment_organizationId_branchId_paymentDate_idx" ON "AccountingPayment"("organizationId", "branchId", "paymentDate");
CREATE INDEX "AccountingPayment_organizationId_sourceType_sourceId_idx" ON "AccountingPayment"("organizationId", "sourceType", "sourceId");
ALTER TABLE "AccountingPayment" ADD CONSTRAINT "AccountingPayment_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "AccountingJournal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountingPayment" ADD CONSTRAINT "AccountingPayment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountingPayment" ADD CONSTRAINT "AccountingPayment_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
