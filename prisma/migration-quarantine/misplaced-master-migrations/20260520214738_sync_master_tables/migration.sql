/*
  Warnings:

  - You are about to drop the column `currency` on the `Organization` table. All the data in the column will be lost.
  - You are about to drop the column `fiscalYearEnd` on the `Organization` table. All the data in the column will be lost.
  - You are about to drop the column `fiscalYearStart` on the `Organization` table. All the data in the column will be lost.
  - You are about to drop the column `logoUrl` on the `Organization` table. All the data in the column will be lost.
  - You are about to drop the `Account` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Asset` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `AssetAssignment` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `AssetDocument` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `AssetTransfer` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `AssetType` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Attendance` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `AttendancePolicy` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `AuditLog` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `BankAccount` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `BankReconciliation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `BankStatement` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Branch` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Budget` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `BudgetLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CrmActivity` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CrmLead` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CrmPipeline` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CrmStage` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CustomField` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CustomFieldValue` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Customer` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Department` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `DepartmentMoveHistory` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `DepreciationEntry` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Designation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `DocumentTemplate` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `EmployeeNote` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `EmployeePayrollConfig` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `EmployeeProfile` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ExchangeRate` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Expense` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ExpenseCategory` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ExpenseComment` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ExpenseResponsibilityHistory` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `FleetContract` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `FleetFuelLog` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `FleetServiceLog` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `FleetVehicle` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `GoodsReceipt` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `GoodsReceiptLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Holiday` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `InventoryAdjustment` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `InventoryAdjustmentLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Invitation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Invoice` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `InvoiceLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `JournalEntry` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `JournalItem` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LeaveBalance` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LeavePolicy` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LeaveRequest` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LeaveWorkflow` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Loan` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LoanRepayment` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `MaintenanceRecord` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Notification` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `NotificationSetting` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OnboardingChecklist` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OnboardingChecklistItem` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OrgSetting` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OvertimeRequest` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PayrollComponent` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PayrollRun` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Payslip` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PayslipLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PerformanceGoal` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PerformanceReview` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Product` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ProductCategory` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Project` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ProjectMilestone` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ProjectTask` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ProjectTimesheet` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PurchaseOrder` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PurchaseOrderLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RecruitmentApplication` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RecruitmentInterview` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RecruitmentJob` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RecruitmentStage` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Role` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `SalaryHistory` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `SalesOrder` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `SalesOrderLine` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Shift` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ShiftAssignment` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `StockMove` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `StockValuation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `TaxRate` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `User` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Vendor` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `VendorPriceList` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Warehouse` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `WarehouseLocation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `_ComponentConfig` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `_LocationProducts` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `dbUrl` to the `Organization` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "OrgStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ProvisionStatus" AS ENUM ('PENDING', 'PROVISIONING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "SubStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'SUSPENDED');

-- DropForeignKey
ALTER TABLE "Account" DROP CONSTRAINT "Account_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Account" DROP CONSTRAINT "Account_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Account" DROP CONSTRAINT "Account_parentId_fkey";

-- DropForeignKey
ALTER TABLE "Asset" DROP CONSTRAINT "Asset_assetTypeId_fkey";

-- DropForeignKey
ALTER TABLE "Asset" DROP CONSTRAINT "Asset_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Asset" DROP CONSTRAINT "Asset_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AssetAssignment" DROP CONSTRAINT "AssetAssignment_assetId_fkey";

-- DropForeignKey
ALTER TABLE "AssetAssignment" DROP CONSTRAINT "AssetAssignment_branchId_fkey";

-- DropForeignKey
ALTER TABLE "AssetAssignment" DROP CONSTRAINT "AssetAssignment_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "AssetAssignment" DROP CONSTRAINT "AssetAssignment_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AssetDocument" DROP CONSTRAINT "AssetDocument_assetId_fkey";

-- DropForeignKey
ALTER TABLE "AssetDocument" DROP CONSTRAINT "AssetDocument_branchId_fkey";

-- DropForeignKey
ALTER TABLE "AssetDocument" DROP CONSTRAINT "AssetDocument_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AssetTransfer" DROP CONSTRAINT "AssetTransfer_assetId_fkey";

-- DropForeignKey
ALTER TABLE "AssetTransfer" DROP CONSTRAINT "AssetTransfer_fromBranchId_fkey";

-- DropForeignKey
ALTER TABLE "AssetTransfer" DROP CONSTRAINT "AssetTransfer_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AssetTransfer" DROP CONSTRAINT "AssetTransfer_toBranchId_fkey";

-- DropForeignKey
ALTER TABLE "AssetType" DROP CONSTRAINT "AssetType_branchId_fkey";

-- DropForeignKey
ALTER TABLE "AssetType" DROP CONSTRAINT "AssetType_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Attendance" DROP CONSTRAINT "Attendance_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Attendance" DROP CONSTRAINT "Attendance_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "Attendance" DROP CONSTRAINT "Attendance_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AttendancePolicy" DROP CONSTRAINT "AttendancePolicy_branchId_fkey";

-- DropForeignKey
ALTER TABLE "AttendancePolicy" DROP CONSTRAINT "AttendancePolicy_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_actorUserId_fkey";

-- DropForeignKey
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_branchId_fkey";

-- DropForeignKey
ALTER TABLE "BankAccount" DROP CONSTRAINT "BankAccount_accountId_fkey";

-- DropForeignKey
ALTER TABLE "BankAccount" DROP CONSTRAINT "BankAccount_branchId_fkey";

-- DropForeignKey
ALTER TABLE "BankAccount" DROP CONSTRAINT "BankAccount_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "BankReconciliation" DROP CONSTRAINT "BankReconciliation_branchId_fkey";

-- DropForeignKey
ALTER TABLE "BankReconciliation" DROP CONSTRAINT "BankReconciliation_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "BankStatement" DROP CONSTRAINT "BankStatement_bankAccountId_fkey";

-- DropForeignKey
ALTER TABLE "BankStatement" DROP CONSTRAINT "BankStatement_branchId_fkey";

-- DropForeignKey
ALTER TABLE "BankStatement" DROP CONSTRAINT "BankStatement_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "BankStatement" DROP CONSTRAINT "BankStatement_reconciliationId_fkey";

-- DropForeignKey
ALTER TABLE "Branch" DROP CONSTRAINT "Branch_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Budget" DROP CONSTRAINT "Budget_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Budget" DROP CONSTRAINT "Budget_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "BudgetLine" DROP CONSTRAINT "BudgetLine_accountId_fkey";

-- DropForeignKey
ALTER TABLE "BudgetLine" DROP CONSTRAINT "BudgetLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "BudgetLine" DROP CONSTRAINT "BudgetLine_budgetId_fkey";

-- DropForeignKey
ALTER TABLE "BudgetLine" DROP CONSTRAINT "BudgetLine_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "BudgetLine" DROP CONSTRAINT "BudgetLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "CrmActivity" DROP CONSTRAINT "CrmActivity_assignedToId_fkey";

-- DropForeignKey
ALTER TABLE "CrmActivity" DROP CONSTRAINT "CrmActivity_branchId_fkey";

-- DropForeignKey
ALTER TABLE "CrmActivity" DROP CONSTRAINT "CrmActivity_leadId_fkey";

-- DropForeignKey
ALTER TABLE "CrmActivity" DROP CONSTRAINT "CrmActivity_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "CrmLead" DROP CONSTRAINT "CrmLead_assignedToId_fkey";

-- DropForeignKey
ALTER TABLE "CrmLead" DROP CONSTRAINT "CrmLead_branchId_fkey";

-- DropForeignKey
ALTER TABLE "CrmLead" DROP CONSTRAINT "CrmLead_customerId_fkey";

-- DropForeignKey
ALTER TABLE "CrmLead" DROP CONSTRAINT "CrmLead_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "CrmLead" DROP CONSTRAINT "CrmLead_pipelineId_fkey";

-- DropForeignKey
ALTER TABLE "CrmLead" DROP CONSTRAINT "CrmLead_stageId_fkey";

-- DropForeignKey
ALTER TABLE "CrmPipeline" DROP CONSTRAINT "CrmPipeline_branchId_fkey";

-- DropForeignKey
ALTER TABLE "CrmPipeline" DROP CONSTRAINT "CrmPipeline_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "CrmStage" DROP CONSTRAINT "CrmStage_branchId_fkey";

-- DropForeignKey
ALTER TABLE "CrmStage" DROP CONSTRAINT "CrmStage_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "CrmStage" DROP CONSTRAINT "CrmStage_pipelineId_fkey";

-- DropForeignKey
ALTER TABLE "CustomField" DROP CONSTRAINT "CustomField_branchId_fkey";

-- DropForeignKey
ALTER TABLE "CustomField" DROP CONSTRAINT "CustomField_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "CustomFieldValue" DROP CONSTRAINT "CustomFieldValue_branchId_fkey";

-- DropForeignKey
ALTER TABLE "CustomFieldValue" DROP CONSTRAINT "CustomFieldValue_fieldId_fkey";

-- DropForeignKey
ALTER TABLE "CustomFieldValue" DROP CONSTRAINT "CustomFieldValue_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Customer" DROP CONSTRAINT "Customer_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Customer" DROP CONSTRAINT "Customer_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Department" DROP CONSTRAINT "Department_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Department" DROP CONSTRAINT "Department_headId_fkey";

-- DropForeignKey
ALTER TABLE "Department" DROP CONSTRAINT "Department_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_branchId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_newDepartmentId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_newDesignationId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_previousDepartmentId_fkey";

-- DropForeignKey
ALTER TABLE "DepartmentMoveHistory" DROP CONSTRAINT "DepartmentMoveHistory_previousDesignationId_fkey";

-- DropForeignKey
ALTER TABLE "DepreciationEntry" DROP CONSTRAINT "DepreciationEntry_assetId_fkey";

-- DropForeignKey
ALTER TABLE "DepreciationEntry" DROP CONSTRAINT "DepreciationEntry_branchId_fkey";

-- DropForeignKey
ALTER TABLE "DepreciationEntry" DROP CONSTRAINT "DepreciationEntry_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Designation" DROP CONSTRAINT "Designation_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Designation" DROP CONSTRAINT "Designation_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "DocumentTemplate" DROP CONSTRAINT "DocumentTemplate_branchId_fkey";

-- DropForeignKey
ALTER TABLE "DocumentTemplate" DROP CONSTRAINT "DocumentTemplate_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeNote" DROP CONSTRAINT "EmployeeNote_authorId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeNote" DROP CONSTRAINT "EmployeeNote_branchId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeNote" DROP CONSTRAINT "EmployeeNote_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeNote" DROP CONSTRAINT "EmployeeNote_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeePayrollConfig" DROP CONSTRAINT "EmployeePayrollConfig_branchId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeePayrollConfig" DROP CONSTRAINT "EmployeePayrollConfig_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeePayrollConfig" DROP CONSTRAINT "EmployeePayrollConfig_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeProfile" DROP CONSTRAINT "EmployeeProfile_branchId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeProfile" DROP CONSTRAINT "EmployeeProfile_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeProfile" DROP CONSTRAINT "EmployeeProfile_designationId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeProfile" DROP CONSTRAINT "EmployeeProfile_managerId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeProfile" DROP CONSTRAINT "EmployeeProfile_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeProfile" DROP CONSTRAINT "EmployeeProfile_userId_fkey";

-- DropForeignKey
ALTER TABLE "ExchangeRate" DROP CONSTRAINT "ExchangeRate_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ExchangeRate" DROP CONSTRAINT "ExchangeRate_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_approvedById_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_assetId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_createdById_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_creditAccountId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_maintenanceRecordId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_paidById_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_rejectedById_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_responsibleId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_spentById_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_taxRateId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseCategory" DROP CONSTRAINT "ExpenseCategory_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseCategory" DROP CONSTRAINT "ExpenseCategory_debitAccountId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseCategory" DROP CONSTRAINT "ExpenseCategory_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseComment" DROP CONSTRAINT "ExpenseComment_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseComment" DROP CONSTRAINT "ExpenseComment_expenseId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseComment" DROP CONSTRAINT "ExpenseComment_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseComment" DROP CONSTRAINT "ExpenseComment_userId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseResponsibilityHistory" DROP CONSTRAINT "ExpenseResponsibilityHistory_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseResponsibilityHistory" DROP CONSTRAINT "ExpenseResponsibilityHistory_changedById_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseResponsibilityHistory" DROP CONSTRAINT "ExpenseResponsibilityHistory_expenseId_fkey";

-- DropForeignKey
ALTER TABLE "ExpenseResponsibilityHistory" DROP CONSTRAINT "ExpenseResponsibilityHistory_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "FleetContract" DROP CONSTRAINT "FleetContract_branchId_fkey";

-- DropForeignKey
ALTER TABLE "FleetContract" DROP CONSTRAINT "FleetContract_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "FleetContract" DROP CONSTRAINT "FleetContract_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "FleetContract" DROP CONSTRAINT "FleetContract_vehicleId_fkey";

-- DropForeignKey
ALTER TABLE "FleetFuelLog" DROP CONSTRAINT "FleetFuelLog_branchId_fkey";

-- DropForeignKey
ALTER TABLE "FleetFuelLog" DROP CONSTRAINT "FleetFuelLog_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "FleetFuelLog" DROP CONSTRAINT "FleetFuelLog_vehicleId_fkey";

-- DropForeignKey
ALTER TABLE "FleetServiceLog" DROP CONSTRAINT "FleetServiceLog_branchId_fkey";

-- DropForeignKey
ALTER TABLE "FleetServiceLog" DROP CONSTRAINT "FleetServiceLog_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "FleetServiceLog" DROP CONSTRAINT "FleetServiceLog_vehicleId_fkey";

-- DropForeignKey
ALTER TABLE "FleetVehicle" DROP CONSTRAINT "FleetVehicle_branchId_fkey";

-- DropForeignKey
ALTER TABLE "FleetVehicle" DROP CONSTRAINT "FleetVehicle_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceipt" DROP CONSTRAINT "GoodsReceipt_branchId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceipt" DROP CONSTRAINT "GoodsReceipt_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceipt" DROP CONSTRAINT "GoodsReceipt_purchaseOrderId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceiptLine" DROP CONSTRAINT "GoodsReceiptLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceiptLine" DROP CONSTRAINT "GoodsReceiptLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceiptLine" DROP CONSTRAINT "GoodsReceiptLine_productId_fkey";

-- DropForeignKey
ALTER TABLE "GoodsReceiptLine" DROP CONSTRAINT "GoodsReceiptLine_receiptId_fkey";

-- DropForeignKey
ALTER TABLE "Holiday" DROP CONSTRAINT "Holiday_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Holiday" DROP CONSTRAINT "Holiday_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustment" DROP CONSTRAINT "InventoryAdjustment_branchId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustment" DROP CONSTRAINT "InventoryAdjustment_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustment" DROP CONSTRAINT "InventoryAdjustment_warehouseId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustmentLine" DROP CONSTRAINT "InventoryAdjustmentLine_adjustmentId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustmentLine" DROP CONSTRAINT "InventoryAdjustmentLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustmentLine" DROP CONSTRAINT "InventoryAdjustmentLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "InventoryAdjustmentLine" DROP CONSTRAINT "InventoryAdjustmentLine_productId_fkey";

-- DropForeignKey
ALTER TABLE "Invitation" DROP CONSTRAINT "Invitation_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Invitation" DROP CONSTRAINT "Invitation_invitedById_fkey";

-- DropForeignKey
ALTER TABLE "Invitation" DROP CONSTRAINT "Invitation_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_createdById_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_customerId_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_salesOrderId_fkey";

-- DropForeignKey
ALTER TABLE "InvoiceLine" DROP CONSTRAINT "InvoiceLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "InvoiceLine" DROP CONSTRAINT "InvoiceLine_invoiceId_fkey";

-- DropForeignKey
ALTER TABLE "InvoiceLine" DROP CONSTRAINT "InvoiceLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "InvoiceLine" DROP CONSTRAINT "InvoiceLine_productId_fkey";

-- DropForeignKey
ALTER TABLE "InvoiceLine" DROP CONSTRAINT "InvoiceLine_taxRateId_fkey";

-- DropForeignKey
ALTER TABLE "JournalEntry" DROP CONSTRAINT "JournalEntry_branchId_fkey";

-- DropForeignKey
ALTER TABLE "JournalEntry" DROP CONSTRAINT "JournalEntry_createdById_fkey";

-- DropForeignKey
ALTER TABLE "JournalEntry" DROP CONSTRAINT "JournalEntry_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "JournalEntry" DROP CONSTRAINT "JournalEntry_updatedById_fkey";

-- DropForeignKey
ALTER TABLE "JournalItem" DROP CONSTRAINT "JournalItem_accountId_fkey";

-- DropForeignKey
ALTER TABLE "JournalItem" DROP CONSTRAINT "JournalItem_branchId_fkey";

-- DropForeignKey
ALTER TABLE "JournalItem" DROP CONSTRAINT "JournalItem_journalEntryId_fkey";

-- DropForeignKey
ALTER TABLE "JournalItem" DROP CONSTRAINT "JournalItem_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveBalance" DROP CONSTRAINT "LeaveBalance_branchId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveBalance" DROP CONSTRAINT "LeaveBalance_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveBalance" DROP CONSTRAINT "LeaveBalance_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveBalance" DROP CONSTRAINT "LeaveBalance_policyId_fkey";

-- DropForeignKey
ALTER TABLE "LeavePolicy" DROP CONSTRAINT "LeavePolicy_branchId_fkey";

-- DropForeignKey
ALTER TABLE "LeavePolicy" DROP CONSTRAINT "LeavePolicy_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_approvedById_fkey";

-- DropForeignKey
ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_branchId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_workflowId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveWorkflow" DROP CONSTRAINT "LeaveWorkflow_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "LeaveWorkflow" DROP CONSTRAINT "LeaveWorkflow_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Loan" DROP CONSTRAINT "Loan_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Loan" DROP CONSTRAINT "Loan_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "Loan" DROP CONSTRAINT "Loan_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "LoanRepayment" DROP CONSTRAINT "LoanRepayment_branchId_fkey";

-- DropForeignKey
ALTER TABLE "LoanRepayment" DROP CONSTRAINT "LoanRepayment_loanId_fkey";

-- DropForeignKey
ALTER TABLE "LoanRepayment" DROP CONSTRAINT "LoanRepayment_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "MaintenanceRecord" DROP CONSTRAINT "MaintenanceRecord_assetId_fkey";

-- DropForeignKey
ALTER TABLE "MaintenanceRecord" DROP CONSTRAINT "MaintenanceRecord_branchId_fkey";

-- DropForeignKey
ALTER TABLE "MaintenanceRecord" DROP CONSTRAINT "MaintenanceRecord_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_userId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationSetting" DROP CONSTRAINT "NotificationSetting_branchId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationSetting" DROP CONSTRAINT "NotificationSetting_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationSetting" DROP CONSTRAINT "NotificationSetting_userId_fkey";

-- DropForeignKey
ALTER TABLE "OnboardingChecklist" DROP CONSTRAINT "OnboardingChecklist_branchId_fkey";

-- DropForeignKey
ALTER TABLE "OnboardingChecklist" DROP CONSTRAINT "OnboardingChecklist_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "OnboardingChecklist" DROP CONSTRAINT "OnboardingChecklist_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "OnboardingChecklistItem" DROP CONSTRAINT "OnboardingChecklistItem_branchId_fkey";

-- DropForeignKey
ALTER TABLE "OnboardingChecklistItem" DROP CONSTRAINT "OnboardingChecklistItem_checklistId_fkey";

-- DropForeignKey
ALTER TABLE "OnboardingChecklistItem" DROP CONSTRAINT "OnboardingChecklistItem_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "OrgSetting" DROP CONSTRAINT "OrgSetting_branchId_fkey";

-- DropForeignKey
ALTER TABLE "OrgSetting" DROP CONSTRAINT "OrgSetting_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "OvertimeRequest" DROP CONSTRAINT "OvertimeRequest_approvedById_fkey";

-- DropForeignKey
ALTER TABLE "OvertimeRequest" DROP CONSTRAINT "OvertimeRequest_branchId_fkey";

-- DropForeignKey
ALTER TABLE "OvertimeRequest" DROP CONSTRAINT "OvertimeRequest_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "OvertimeRequest" DROP CONSTRAINT "OvertimeRequest_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PayrollComponent" DROP CONSTRAINT "PayrollComponent_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PayrollComponent" DROP CONSTRAINT "PayrollComponent_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PayrollRun" DROP CONSTRAINT "PayrollRun_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PayrollRun" DROP CONSTRAINT "PayrollRun_createdById_fkey";

-- DropForeignKey
ALTER TABLE "PayrollRun" DROP CONSTRAINT "PayrollRun_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "PayrollRun" DROP CONSTRAINT "PayrollRun_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Payslip" DROP CONSTRAINT "Payslip_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Payslip" DROP CONSTRAINT "Payslip_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "Payslip" DROP CONSTRAINT "Payslip_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Payslip" DROP CONSTRAINT "Payslip_payrollRunId_fkey";

-- DropForeignKey
ALTER TABLE "PayslipLine" DROP CONSTRAINT "PayslipLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PayslipLine" DROP CONSTRAINT "PayslipLine_componentId_fkey";

-- DropForeignKey
ALTER TABLE "PayslipLine" DROP CONSTRAINT "PayslipLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PayslipLine" DROP CONSTRAINT "PayslipLine_payslipId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceGoal" DROP CONSTRAINT "PerformanceGoal_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceGoal" DROP CONSTRAINT "PerformanceGoal_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceGoal" DROP CONSTRAINT "PerformanceGoal_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceGoal" DROP CONSTRAINT "PerformanceGoal_reviewId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceReview" DROP CONSTRAINT "PerformanceReview_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceReview" DROP CONSTRAINT "PerformanceReview_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceReview" DROP CONSTRAINT "PerformanceReview_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceReview" DROP CONSTRAINT "PerformanceReview_reviewedById_fkey";

-- DropForeignKey
ALTER TABLE "Product" DROP CONSTRAINT "Product_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Product" DROP CONSTRAINT "Product_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "Product" DROP CONSTRAINT "Product_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ProductCategory" DROP CONSTRAINT "ProductCategory_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ProductCategory" DROP CONSTRAINT "ProductCategory_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ProductCategory" DROP CONSTRAINT "ProductCategory_parentId_fkey";

-- DropForeignKey
ALTER TABLE "Project" DROP CONSTRAINT "Project_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Project" DROP CONSTRAINT "Project_managerId_fkey";

-- DropForeignKey
ALTER TABLE "Project" DROP CONSTRAINT "Project_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectMilestone" DROP CONSTRAINT "ProjectMilestone_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectMilestone" DROP CONSTRAINT "ProjectMilestone_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectMilestone" DROP CONSTRAINT "ProjectMilestone_projectId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTask" DROP CONSTRAINT "ProjectTask_assigneeId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTask" DROP CONSTRAINT "ProjectTask_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTask" DROP CONSTRAINT "ProjectTask_milestoneId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTask" DROP CONSTRAINT "ProjectTask_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTask" DROP CONSTRAINT "ProjectTask_parentId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTask" DROP CONSTRAINT "ProjectTask_projectId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTimesheet" DROP CONSTRAINT "ProjectTimesheet_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTimesheet" DROP CONSTRAINT "ProjectTimesheet_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTimesheet" DROP CONSTRAINT "ProjectTimesheet_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTimesheet" DROP CONSTRAINT "ProjectTimesheet_projectId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTimesheet" DROP CONSTRAINT "ProjectTimesheet_taskId_fkey";

-- DropForeignKey
ALTER TABLE "ProjectTimesheet" DROP CONSTRAINT "ProjectTimesheet_userId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT "PurchaseOrder_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT "PurchaseOrder_createdById_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT "PurchaseOrder_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT "PurchaseOrder_vendorId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrderLine" DROP CONSTRAINT "PurchaseOrderLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrderLine" DROP CONSTRAINT "PurchaseOrderLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrderLine" DROP CONSTRAINT "PurchaseOrderLine_productId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrderLine" DROP CONSTRAINT "PurchaseOrderLine_purchaseOrderId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseOrderLine" DROP CONSTRAINT "PurchaseOrderLine_taxRateId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentApplication" DROP CONSTRAINT "RecruitmentApplication_branchId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentApplication" DROP CONSTRAINT "RecruitmentApplication_hiredEmployeeId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentApplication" DROP CONSTRAINT "RecruitmentApplication_jobId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentApplication" DROP CONSTRAINT "RecruitmentApplication_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentApplication" DROP CONSTRAINT "RecruitmentApplication_stageId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentInterview" DROP CONSTRAINT "RecruitmentInterview_applicationId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentInterview" DROP CONSTRAINT "RecruitmentInterview_branchId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentInterview" DROP CONSTRAINT "RecruitmentInterview_interviewerId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentInterview" DROP CONSTRAINT "RecruitmentInterview_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentJob" DROP CONSTRAINT "RecruitmentJob_branchId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentJob" DROP CONSTRAINT "RecruitmentJob_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentStage" DROP CONSTRAINT "RecruitmentStage_branchId_fkey";

-- DropForeignKey
ALTER TABLE "RecruitmentStage" DROP CONSTRAINT "RecruitmentStage_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Role" DROP CONSTRAINT "Role_branchId_fkey";

-- DropForeignKey
ALTER TABLE "SalaryHistory" DROP CONSTRAINT "SalaryHistory_branchId_fkey";

-- DropForeignKey
ALTER TABLE "SalaryHistory" DROP CONSTRAINT "SalaryHistory_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "SalaryHistory" DROP CONSTRAINT "SalaryHistory_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrder" DROP CONSTRAINT "SalesOrder_branchId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrder" DROP CONSTRAINT "SalesOrder_createdById_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrder" DROP CONSTRAINT "SalesOrder_customerId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrder" DROP CONSTRAINT "SalesOrder_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrderLine" DROP CONSTRAINT "SalesOrderLine_branchId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrderLine" DROP CONSTRAINT "SalesOrderLine_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrderLine" DROP CONSTRAINT "SalesOrderLine_productId_fkey";

-- DropForeignKey
ALTER TABLE "SalesOrderLine" DROP CONSTRAINT "SalesOrderLine_salesOrderId_fkey";

-- DropForeignKey
ALTER TABLE "Shift" DROP CONSTRAINT "Shift_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Shift" DROP CONSTRAINT "Shift_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ShiftAssignment" DROP CONSTRAINT "ShiftAssignment_branchId_fkey";

-- DropForeignKey
ALTER TABLE "ShiftAssignment" DROP CONSTRAINT "ShiftAssignment_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "ShiftAssignment" DROP CONSTRAINT "ShiftAssignment_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ShiftAssignment" DROP CONSTRAINT "ShiftAssignment_shiftId_fkey";

-- DropForeignKey
ALTER TABLE "StockMove" DROP CONSTRAINT "StockMove_branchId_fkey";

-- DropForeignKey
ALTER TABLE "StockMove" DROP CONSTRAINT "StockMove_fromWarehouseId_fkey";

-- DropForeignKey
ALTER TABLE "StockMove" DROP CONSTRAINT "StockMove_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "StockMove" DROP CONSTRAINT "StockMove_productId_fkey";

-- DropForeignKey
ALTER TABLE "StockMove" DROP CONSTRAINT "StockMove_toWarehouseId_fkey";

-- DropForeignKey
ALTER TABLE "StockValuation" DROP CONSTRAINT "StockValuation_branchId_fkey";

-- DropForeignKey
ALTER TABLE "StockValuation" DROP CONSTRAINT "StockValuation_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "StockValuation" DROP CONSTRAINT "StockValuation_productId_fkey";

-- DropForeignKey
ALTER TABLE "TaxRate" DROP CONSTRAINT "TaxRate_branchId_fkey";

-- DropForeignKey
ALTER TABLE "TaxRate" DROP CONSTRAINT "TaxRate_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_branchId_fkey";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_roleId_fkey";

-- DropForeignKey
ALTER TABLE "Vendor" DROP CONSTRAINT "Vendor_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Vendor" DROP CONSTRAINT "Vendor_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "VendorPriceList" DROP CONSTRAINT "VendorPriceList_branchId_fkey";

-- DropForeignKey
ALTER TABLE "VendorPriceList" DROP CONSTRAINT "VendorPriceList_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "VendorPriceList" DROP CONSTRAINT "VendorPriceList_productId_fkey";

-- DropForeignKey
ALTER TABLE "VendorPriceList" DROP CONSTRAINT "VendorPriceList_vendorId_fkey";

-- DropForeignKey
ALTER TABLE "Warehouse" DROP CONSTRAINT "Warehouse_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Warehouse" DROP CONSTRAINT "Warehouse_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "WarehouseLocation" DROP CONSTRAINT "WarehouseLocation_branchId_fkey";

-- DropForeignKey
ALTER TABLE "WarehouseLocation" DROP CONSTRAINT "WarehouseLocation_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "WarehouseLocation" DROP CONSTRAINT "WarehouseLocation_warehouseId_fkey";

-- DropForeignKey
ALTER TABLE "_ComponentConfig" DROP CONSTRAINT "_ComponentConfig_A_fkey";

-- DropForeignKey
ALTER TABLE "_ComponentConfig" DROP CONSTRAINT "_ComponentConfig_B_fkey";

-- DropForeignKey
ALTER TABLE "_LocationProducts" DROP CONSTRAINT "_LocationProducts_A_fkey";

-- DropForeignKey
ALTER TABLE "_LocationProducts" DROP CONSTRAINT "_LocationProducts_B_fkey";

-- AlterTable
ALTER TABLE "Organization" DROP COLUMN "currency",
DROP COLUMN "fiscalYearEnd",
DROP COLUMN "fiscalYearStart",
DROP COLUMN "logoUrl",
ADD COLUMN     "activeModules" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "dbUrl" TEXT NOT NULL,
ADD COLUMN     "maxBranches" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "provisionError" TEXT,
ADD COLUMN     "provisionStatus" "ProvisionStatus" NOT NULL DEFAULT 'READY',
ADD COLUMN     "status" "OrgStatus" NOT NULL DEFAULT 'ACTIVE';

-- DropTable
DROP TABLE "Account";

-- DropTable
DROP TABLE "Asset";

-- DropTable
DROP TABLE "AssetAssignment";

-- DropTable
DROP TABLE "AssetDocument";

-- DropTable
DROP TABLE "AssetTransfer";

-- DropTable
DROP TABLE "AssetType";

-- DropTable
DROP TABLE "Attendance";

-- DropTable
DROP TABLE "AttendancePolicy";

-- DropTable
DROP TABLE "AuditLog";

-- DropTable
DROP TABLE "BankAccount";

-- DropTable
DROP TABLE "BankReconciliation";

-- DropTable
DROP TABLE "BankStatement";

-- DropTable
DROP TABLE "Branch";

-- DropTable
DROP TABLE "Budget";

-- DropTable
DROP TABLE "BudgetLine";

-- DropTable
DROP TABLE "CrmActivity";

-- DropTable
DROP TABLE "CrmLead";

-- DropTable
DROP TABLE "CrmPipeline";

-- DropTable
DROP TABLE "CrmStage";

-- DropTable
DROP TABLE "CustomField";

-- DropTable
DROP TABLE "CustomFieldValue";

-- DropTable
DROP TABLE "Customer";

-- DropTable
DROP TABLE "Department";

-- DropTable
DROP TABLE "DepartmentMoveHistory";

-- DropTable
DROP TABLE "DepreciationEntry";

-- DropTable
DROP TABLE "Designation";

-- DropTable
DROP TABLE "DocumentTemplate";

-- DropTable
DROP TABLE "EmployeeNote";

-- DropTable
DROP TABLE "EmployeePayrollConfig";

-- DropTable
DROP TABLE "EmployeeProfile";

-- DropTable
DROP TABLE "ExchangeRate";

-- DropTable
DROP TABLE "Expense";

-- DropTable
DROP TABLE "ExpenseCategory";

-- DropTable
DROP TABLE "ExpenseComment";

-- DropTable
DROP TABLE "ExpenseResponsibilityHistory";

-- DropTable
DROP TABLE "FleetContract";

-- DropTable
DROP TABLE "FleetFuelLog";

-- DropTable
DROP TABLE "FleetServiceLog";

-- DropTable
DROP TABLE "FleetVehicle";

-- DropTable
DROP TABLE "GoodsReceipt";

-- DropTable
DROP TABLE "GoodsReceiptLine";

-- DropTable
DROP TABLE "Holiday";

-- DropTable
DROP TABLE "InventoryAdjustment";

-- DropTable
DROP TABLE "InventoryAdjustmentLine";

-- DropTable
DROP TABLE "Invitation";

-- DropTable
DROP TABLE "Invoice";

-- DropTable
DROP TABLE "InvoiceLine";

-- DropTable
DROP TABLE "JournalEntry";

-- DropTable
DROP TABLE "JournalItem";

-- DropTable
DROP TABLE "LeaveBalance";

-- DropTable
DROP TABLE "LeavePolicy";

-- DropTable
DROP TABLE "LeaveRequest";

-- DropTable
DROP TABLE "LeaveWorkflow";

-- DropTable
DROP TABLE "Loan";

-- DropTable
DROP TABLE "LoanRepayment";

-- DropTable
DROP TABLE "MaintenanceRecord";

-- DropTable
DROP TABLE "Notification";

-- DropTable
DROP TABLE "NotificationSetting";

-- DropTable
DROP TABLE "OnboardingChecklist";

-- DropTable
DROP TABLE "OnboardingChecklistItem";

-- DropTable
DROP TABLE "OrgSetting";

-- DropTable
DROP TABLE "OvertimeRequest";

-- DropTable
DROP TABLE "PayrollComponent";

-- DropTable
DROP TABLE "PayrollRun";

-- DropTable
DROP TABLE "Payslip";

-- DropTable
DROP TABLE "PayslipLine";

-- DropTable
DROP TABLE "PerformanceGoal";

-- DropTable
DROP TABLE "PerformanceReview";

-- DropTable
DROP TABLE "Product";

-- DropTable
DROP TABLE "ProductCategory";

-- DropTable
DROP TABLE "Project";

-- DropTable
DROP TABLE "ProjectMilestone";

-- DropTable
DROP TABLE "ProjectTask";

-- DropTable
DROP TABLE "ProjectTimesheet";

-- DropTable
DROP TABLE "PurchaseOrder";

-- DropTable
DROP TABLE "PurchaseOrderLine";

-- DropTable
DROP TABLE "RecruitmentApplication";

-- DropTable
DROP TABLE "RecruitmentInterview";

-- DropTable
DROP TABLE "RecruitmentJob";

-- DropTable
DROP TABLE "RecruitmentStage";

-- DropTable
DROP TABLE "Role";

-- DropTable
DROP TABLE "SalaryHistory";

-- DropTable
DROP TABLE "SalesOrder";

-- DropTable
DROP TABLE "SalesOrderLine";

-- DropTable
DROP TABLE "Shift";

-- DropTable
DROP TABLE "ShiftAssignment";

-- DropTable
DROP TABLE "StockMove";

-- DropTable
DROP TABLE "StockValuation";

-- DropTable
DROP TABLE "TaxRate";

-- DropTable
DROP TABLE "User";

-- DropTable
DROP TABLE "Vendor";

-- DropTable
DROP TABLE "VendorPriceList";

-- DropTable
DROP TABLE "Warehouse";

-- DropTable
DROP TABLE "WarehouseLocation";

-- DropTable
DROP TABLE "_ComponentConfig";

-- DropTable
DROP TABLE "_LocationProducts";

-- DropEnum
DROP TYPE "AccountType";

-- DropEnum
DROP TYPE "ActivityStatus";

-- DropEnum
DROP TYPE "ActivityType";

-- DropEnum
DROP TYPE "AdjustmentStatus";

-- DropEnum
DROP TYPE "ApplicationStatus";

-- DropEnum
DROP TYPE "AssetStatus";

-- DropEnum
DROP TYPE "AttendanceSource";

-- DropEnum
DROP TYPE "BankTxType";

-- DropEnum
DROP TYPE "BranchStatus";

-- DropEnum
DROP TYPE "BudgetStatus";

-- DropEnum
DROP TYPE "CustomFieldType";

-- DropEnum
DROP TYPE "DepreciationMethod";

-- DropEnum
DROP TYPE "EmploymentStatus";

-- DropEnum
DROP TYPE "ExpenseStatus";

-- DropEnum
DROP TYPE "ExpenseType";

-- DropEnum
DROP TYPE "GoalStatus";

-- DropEnum
DROP TYPE "InterviewStatus";

-- DropEnum
DROP TYPE "InterviewType";

-- DropEnum
DROP TYPE "InvitationStatus";

-- DropEnum
DROP TYPE "InvoiceStatus";

-- DropEnum
DROP TYPE "InvoiceType";

-- DropEnum
DROP TYPE "JobStatus";

-- DropEnum
DROP TYPE "JournalEntryStatus";

-- DropEnum
DROP TYPE "LeadPriority";

-- DropEnum
DROP TYPE "LeadStatus";

-- DropEnum
DROP TYPE "LeaveAccrualType";

-- DropEnum
DROP TYPE "LeaveStatus";

-- DropEnum
DROP TYPE "LeaveType";

-- DropEnum
DROP TYPE "LoanStatus";

-- DropEnum
DROP TYPE "OnboardingStatus";

-- DropEnum
DROP TYPE "PayrollCalcType";

-- DropEnum
DROP TYPE "PayrollComponentType";

-- DropEnum
DROP TYPE "PayrollStatus";

-- DropEnum
DROP TYPE "PayslipStatus";

-- DropEnum
DROP TYPE "PhysicalCondition";

-- DropEnum
DROP TYPE "ProductType";

-- DropEnum
DROP TYPE "ProjectStatus";

-- DropEnum
DROP TYPE "PurchaseStatus";

-- DropEnum
DROP TYPE "ReconciliationStatus";

-- DropEnum
DROP TYPE "ReviewStatus";

-- DropEnum
DROP TYPE "SalesStatus";

-- DropEnum
DROP TYPE "StockMoveType";

-- DropEnum
DROP TYPE "TaskPriority";

-- DropEnum
DROP TYPE "TaskStatus";

-- DropEnum
DROP TYPE "UserStatus";

-- DropEnum
DROP TYPE "VehicleStatus";

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "status" "SubStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuperAdmin" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SuperAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_organizationId_key" ON "Subscription"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "SuperAdmin_email_key" ON "SuperAdmin"("email");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
