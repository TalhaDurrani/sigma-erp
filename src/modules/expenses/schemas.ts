import { z } from "zod";
import { moneySchema } from "@/modules/accounting/schemas";

export const expenseCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().max(20).optional(),
  debitAccountId: z.string().uuid(),
  defaultTaxId: z.string().uuid().nullable().optional(),
  isReimbursable: z.boolean().default(true),
});

export const expenseReportSchema = z.object({
  title: z.string().trim().min(2).max(160),
  branchId: z.string().uuid().nullable().optional(),
  responsibleId: z.string().uuid().nullable().optional(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()),
  lines: z.array(z.object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1000).optional(),
    expenseDate: z.coerce.date(),
    merchant: z.string().trim().max(120).optional(),
    categoryId: z.string().uuid(),
    amount: moneySchema,
    taxAmount: moneySchema.optional(),
    expenseType: z.enum(["COMPANY_EXPENSE", "REIMBURSEMENT"]),
    creditAccountId: z.string().uuid().nullable().optional(),
    departmentId: z.string().uuid().nullable().optional(),
  })).min(1).max(100),
});

export const expenseActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("submit") }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("refuse"), reason: z.string().trim().min(2).max(500) }),
  z.object({ action: z.literal("reset") }),
  z.object({ action: z.literal("post"), journalId: z.string().uuid(), idempotencyKey: z.string().min(8).max(120).optional() }),
  z.object({ action: z.literal("pay"), journalId: z.string().uuid(), accountId: z.string().uuid(), idempotencyKey: z.string().min(8).max(120).optional() }),
]);
