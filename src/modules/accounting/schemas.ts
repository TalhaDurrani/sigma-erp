import { z } from "zod";

export const moneySchema = z.union([z.string(), z.number()]).refine(
  (value) => /^(?:\d{1,18})(?:\.\d{1,6})?$/.test(String(value)) && Number.isFinite(Number(value)) && !(typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value)),
  "Amount must be a non-negative decimal with at most 18 integer digits and six decimal places"
);

export const accountSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(2).max(120),
  type: z.enum(["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"]),
  notes: z.string().trim().max(500).optional(),
});

export const journalEntrySchema = z.object({
  journalId: z.string().uuid(),
  branchId: z.string().uuid().nullable().optional(),
  date: z.coerce.date(),
  description: z.string().trim().min(2).max(250),
  reference: z.string().trim().max(100).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
  lines: z.array(z.object({
    accountId: z.string().uuid(),
    debit: moneySchema.optional(),
    credit: moneySchema.optional(),
    label: z.string().trim().max(250).optional(),
  })).min(2).max(1000),
});
