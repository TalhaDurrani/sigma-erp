import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { AccountingError, postOperationalEntries } from "@/modules/accounting/service";

export async function submitExpenseReport(
  client: PrismaClient,
  input: { organizationId: string; companyId: string; reportId: string; actorUserId: string; isAdmin: boolean }
) {
  return client.$transaction(async (tx) => {
    const report = await tx.expenseReport.findFirst({
      where: { id: input.reportId, organizationId: input.organizationId },
      include: { expenses: true },
    });
    if (!report || !report.branchId || !await tx.branch.findFirst({ where: { id: report.branchId, organizationId: input.organizationId, companyId: input.companyId } })) throw new AccountingError("Expense report not found", 404);
    if (!["DRAFT", "REFUSED"].includes(report.status)) throw new AccountingError("Only draft or refused reports can be submitted", 409);
    if (!input.isAdmin && report.employeeUserId !== input.actorUserId) throw new AccountingError("Forbidden", 403);
    if (report.expenses.length === 0) throw new AccountingError("Expense report has no lines", 422);

    let responsibleId = report.responsibleId;
    if (!responsibleId) {
      const employee = await tx.employeeProfile.findUnique({
        where: { userId: report.employeeUserId },
        select: { managerId: true, departmentLookup: { select: { headId: true } } },
      });
      responsibleId = employee?.managerId ?? employee?.departmentLookup?.headId ?? null;
    }
    if (!responsibleId) throw new AccountingError("Assign a responsible approver before submitting", 422);
    if (responsibleId === report.employeeUserId) throw new AccountingError("Assign a separate approver before submitting", 409);
    if (!await tx.companyMembership.findFirst({ where: { organizationId: input.organizationId, companyId: input.companyId, userId: responsibleId, isActive: true, user: { status: "ACTIVE", deletedAt: null } } })) throw new AccountingError("Approver has no active company membership", 422);

    const saved = await tx.expenseReport.update({
      where: { id: report.id },
      data: { status: "SUBMITTED", responsibleId, submittedAt: new Date(), rejectionNote: null },
    });
    await tx.expense.updateMany({ where: { reportId: report.id }, data: { status: "SUBMITTED", responsibleId } });
    await audit(tx, input.organizationId, report.branchId, input.actorUserId, "SUBMIT", report.id);
    return saved;
  });
}

export async function decideExpenseReport(
  client: PrismaClient,
  input: { organizationId: string; companyId: string; reportId: string; actorUserId: string; isAdmin: boolean; approve: boolean; reason?: string }
) {
  return client.$transaction(async (tx) => {
    const report = await tx.expenseReport.findFirst({ where: { id: input.reportId, organizationId: input.organizationId } });
    if (!report || !report.branchId || !await tx.branch.findFirst({ where: { id: report.branchId, organizationId: input.organizationId, companyId: input.companyId } })) throw new AccountingError("Expense report not found", 404);
    if (report.employeeUserId === input.actorUserId && input.approve) throw new AccountingError("You cannot approve your own expense report", 409);
    if (report.status !== "SUBMITTED") throw new AccountingError("Only submitted reports can be reviewed", 409);
    if (!input.isAdmin && report.responsibleId !== input.actorUserId) throw new AccountingError("Only the responsible approver can review this report", 403);

    const status = input.approve ? "APPROVED" : "REFUSED";
    const saved = await tx.expenseReport.update({
      where: { id: report.id },
      data: { status, approvedAt: input.approve ? new Date() : null, rejectionNote: input.approve ? null : input.reason },
    });
    await tx.expense.updateMany({
      where: { reportId: report.id },
      data: input.approve
        ? { status: "APPROVED", approvedAt: new Date(), approvedById: input.actorUserId, rejectionNote: null }
        : { status: "REJECTED", rejectedAt: new Date(), rejectedById: input.actorUserId, rejectionNote: input.reason },
    });
    await audit(tx, input.organizationId, report.branchId, input.actorUserId, input.approve ? "APPROVE" : "REJECT", report.id, input.reason);
    return saved;
  });
}

export async function postExpenseReport(
  client: PrismaClient,
  input: { organizationId: string; companyId: string; reportId: string; journalId: string; actorUserId: string; currency: string; idempotencyKey?: string }
) {
  const report = await client.expenseReport.findFirst({
    where: { id: input.reportId, organizationId: input.organizationId },
    include: { expenses: { include: { expenseCategory: true } } },
  });
  if (!report || !report.branchId || !await client.branch.findFirst({ where: { id: report.branchId, organizationId: input.organizationId, companyId: input.companyId } })) throw new AccountingError("Expense report not found", 404);
  if (report.status !== "APPROVED" && report.status !== "POSTED") throw new AccountingError("Only approved reports can be posted", 409);
  if (report.status === "POSTED" && report.journalEntryId) {
    const existing = await client.journalEntry.findUniqueOrThrow({ where: { id: report.journalEntryId }, include: { journalItems: true } });
    if (existing.journalId !== input.journalId || existing.idempotencyKey !== (input.idempotencyKey ?? `expense:${report.id}`)) throw new AccountingError("Expense is already posted with a different request", 409);
    return existing;
  }

  const branch = report.branchId ? await client.branch.findFirst({ where: { id: report.branchId, organizationId: input.organizationId } }) : null;
  if (!branch) throw new AccountingError("Expense branch is unavailable", 422);
  const companyId = input.companyId;
  const settings = await client.accountingSettings.findUnique({ where: { companyId } });
  if (settings && report.currency !== settings.baseCurrency) throw new AccountingError("A configured FX conversion is required before posting a foreign-currency expense", 422);
  if (!settings?.employeePayableId) throw new AccountingError("Employee payable account is not configured", 409);
  const lines: Array<{ accountId: string; debit?: string; credit?: string; label?: string; branchId?: string | null }> = [];
  let reimbursement = new Prisma.Decimal(0);

  for (const expense of report.expenses) {
    if (!expense.expenseCategory?.debitAccountId) throw new AccountingError(`Expense category is missing an account: ${expense.title}`, 422);
    lines.push({ accountId: expense.expenseCategory.debitAccountId, debit: expense.amount.toString(), label: expense.title, branchId: expense.branchId });
    if (expense.expenseType === "REIMBURSEMENT") reimbursement = reimbursement.plus(expense.amount);
    else {
      if (!expense.creditAccountId) throw new AccountingError(`Company-paid expense needs a credit account: ${expense.title}`, 422);
      lines.push({ accountId: expense.creditAccountId, credit: expense.amount.toString(), label: expense.title, branchId: expense.branchId });
    }
  }
  if (!reimbursement.isZero()) lines.push({ accountId: settings.employeePayableId, credit: reimbursement.toString(), label: report.title, branchId: report.branchId });

  return postOperationalEntries(client, {
    organizationId: input.organizationId, companyId,
    branchId: report.branchId,
    journalId: input.journalId,
    date: new Date(),
    description: report.title,
    sourceType: "EXPENSE_REPORT",
    sourceId: report.id,
    idempotencyKey: input.idempotencyKey ?? `expense:${report.id}`,
    actorUserId: input.actorUserId,
    lines,
    afterPost: async (tx, entryId) => {
      const paid = reimbursement.isZero();
      await tx.expenseReport.update({ where: { id: report.id }, data: { status: paid ? "PAID" : "POSTED", postedAt: new Date(), paidAt: paid ? new Date() : null, journalEntryId: entryId } });
      await tx.expense.updateMany({ where: { reportId: report.id }, data: { status: paid ? "PAID" : "POSTED", paidAt: paid ? new Date() : null } });
    },
  });
}

export async function payExpenseReport(
  client: PrismaClient,
  input: { organizationId: string; companyId: string; reportId: string; journalId: string; accountId: string; actorUserId: string; idempotencyKey?: string }
) {
  const report = await client.expenseReport.findFirst({
    where: { id: input.reportId, organizationId: input.organizationId },
    include: { expenses: true },
  });
  if (!report || !report.branchId || !await client.branch.findFirst({ where: { id: report.branchId, organizationId: input.organizationId, companyId: input.companyId } })) throw new AccountingError("Expense report not found", 404);
  if (report.status === "PAID") {
    const existing = await client.accountingPayment.findFirst({ where: { organizationId: input.organizationId, sourceType: "EXPENSE_REPORT", sourceId: report.id } });
    if (!existing || existing.journalId !== input.journalId || existing.accountId !== input.accountId || existing.idempotencyKey !== (input.idempotencyKey ?? `expense-payment:${report.id}`)) throw new AccountingError("Expense is already settled with a different payment request", 409);
    return existing;
  }
  if (report.status !== "POSTED") throw new AccountingError("Only posted reports can be reimbursed", 409);
  const amount = report.expenses.filter((expense) => expense.expenseType === "REIMBURSEMENT").reduce((sum, expense) => sum.plus(expense.amount), new Prisma.Decimal(0));
  if (amount.isZero()) throw new AccountingError("This report has no employee reimbursement", 409);
  const branch = report.branchId ? await client.branch.findFirst({ where: { id: report.branchId, organizationId: input.organizationId } }) : null;
  if (!branch) throw new AccountingError("Expense branch is unavailable", 422);
  const companyId = input.companyId;
  const settings = await client.accountingSettings.findUnique({ where: { companyId } });
  if (settings && report.currency !== settings.baseCurrency) throw new AccountingError("A configured FX conversion is required before posting a foreign-currency expense", 422);
  if (!settings?.employeePayableId) throw new AccountingError("Employee payable account is not configured", 409);
  const bankAccount = await client.account.findFirst({ where: { id: input.accountId, organizationId: input.organizationId, companyId, type: "ASSET", isActive: true } });
  if (!bankAccount) throw new AccountingError("Payment account not found", 422);

  return postOperationalEntries(client, {
    organizationId: input.organizationId, companyId, branchId: report.branchId, journalId: input.journalId, date: new Date(),
    description: `Reimbursement: ${report.title}`, sourceType: "EXPENSE_PAYMENT", sourceId: report.id,
    idempotencyKey: input.idempotencyKey ?? `expense-payment:${report.id}`, actorUserId: input.actorUserId,
    lines: [
      { accountId: settings.employeePayableId, debit: amount.toString(), label: report.title, branchId: report.branchId },
      { accountId: bankAccount.id, credit: amount.toString(), label: report.title, branchId: report.branchId },
    ],
    afterPost: async (tx, entryId) => {
      await tx.accountingPayment.create({
        data: {
          organizationId: input.organizationId, branchId: report.branchId, paymentNumber: `PAY-${entryId.slice(0, 8).toUpperCase()}`,
          type: "EMPLOYEE_REIMBURSEMENT", amount, currency: report.currency, paymentDate: new Date(),
          journalId: input.journalId, accountId: input.accountId, sourceType: "EXPENSE_REPORT", sourceId: report.id,
          journalEntryId: entryId, idempotencyKey: input.idempotencyKey ?? `expense-payment:${report.id}`,
        },
      });
      await tx.expenseReport.update({ where: { id: report.id }, data: { status: "PAID", paidAt: new Date() } });
      await tx.expense.updateMany({ where: { reportId: report.id, expenseType: "REIMBURSEMENT" }, data: { status: "PAID", paidAt: new Date(), paidById: input.actorUserId } });
    },
  });
}

async function audit(
  tx: Prisma.TransactionClient,
  organizationId: string,
  branchId: string | null,
  actorUserId: string,
  action: string,
  entityId: string,
  note?: string
) {
  await tx.auditLog.create({
    data: { organizationId, branchId, actorUserId, action, entityType: "ExpenseReport", entityId, payload: note ? { note } : undefined },
  });
}
