import { z } from "zod";
import { Prisma } from "../../../prisma/generated/tenant";
import { currencyPrecision } from "@/modules/accounting/precision";
import { AccountingError } from "@/modules/accounting/service";

export const settlementDecimal = Prisma.Decimal.clone({ precision: 60, rounding: Prisma.Decimal.ROUND_HALF_UP });
export const settlementMoney = z.string().trim().regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,6})?$/).refine(value => new settlementDecimal(value).gt(0));
export const settlementDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value);
export const settlementCurrency = z.string().refine(value => Intl.supportedValuesOf("currency").includes(value));
const allocation = z.object({ installmentId: z.string().uuid(), amount: settlementMoney }).strict();
const currency = z.object({ currency: settlementCurrency, amount: settlementMoney });
const base = {
  ...currency.shape,
  date: settlementDate,
  journalId: z.string().uuid(),
  reference: z.string().trim().min(1).max(150),
  side: z.enum(["RECEIVABLE", "PAYABLE"]),
};
export const settlementInput = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("OPENING"), partyRef: z.string().trim().regex(/^[A-Za-z0-9][-A-Za-z0-9_.]{0,79}$/).transform(s => s.toUpperCase()), partyName: z.string().trim().min(1).max(160), termId: z.string().uuid().optional(), termStart: settlementDate.optional(), dueDate: settlementDate.optional(), equityAccountId: z.string().uuid(), isCredit: z.boolean().default(false) }).strict()
    .refine(value => Boolean(value.termId) !== Boolean(value.dueDate), { message: "Choose a payment term or enter a due date" }),
  z.object({ ...base, kind: z.literal("PAYMENT"), counterpartyItemId: z.string().uuid(), cashAccountId: z.string().uuid(), allocations: z.array(allocation).max(100), withholdingCode: z.string().trim().min(1).max(60).optional() }).strict(),
  z.object({ ...base, kind: z.literal("REFUND"), counterpartyItemId: z.string().uuid(), cashAccountId: z.string().uuid(), allocations: z.array(allocation).min(1).max(100) }).strict(),
  z.object({ ...base, kind: z.literal("OFFSET"), counterpartyItemId: z.string().uuid(), allocations: z.array(allocation).min(2).max(100) }).strict(),
]);
export const settlementTermInput = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).transform(value => value.toUpperCase()),
  name: z.string().trim().min(1).max(120),
  schedule: z.array(z.object({ days: z.number().int().min(0).max(3660), weight: z.number().int().min(1).max(10000) }).strict()).min(1).max(24)
    .refine(rows => rows.every((row, i) => i === 0 || rows[i - 1].days < row.days), "Due days must be distinct and increasing")
    .refine(rows => rows.reduce((sum, row) => sum + row.weight, 0) === 10000, "Payment term shares must total 100%"),
}).strict();
export type SettlementInput = z.infer<typeof settlementInput>;
export type SettlementTermInput = z.infer<typeof settlementTermInput>;
export type SettlementScope = { organizationId: string; companyId: string; bookId: string; branchId: string | null; actorUserId: string };
export type SettlementRow = { amount: string; dueDate: string; number: number };
export type SettlementCommand = z.infer<typeof settlementCommandSchema>;
export const settlementCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["preview", "submit", "approve", "post", "cancel"]), id: z.string().uuid() }).strict(),
  z.object({ action: z.literal("reverse"), id: z.string().uuid(), date: settlementDate, reason: z.string().trim().min(10).max(500) }).strict(),
]);

export function settlementRound(amount: Prisma.Decimal.Value, currency: string) {
  return new settlementDecimal(amount).toDecimalPlaces(currencyPrecision(currency));
}

export function splitSettlement(amount: string, date: string, currency: string, schedule: SettlementTermInput["schedule"]): SettlementRow[] {
  const total = new settlementDecimal(amount);
  let cumulative = 0;
  let previous = new settlementDecimal(0);
  return schedule.map((row, i) => {
    cumulative += row.weight;
    const roundedCumulative = settlementRound(total.mul(cumulative).div(10000), currency);
    const share = roundedCumulative.minus(previous);
    previous = roundedCumulative;
    if (share.lte(0)) throw new AccountingError("Amount is too small for all installments in this payment term", 422);
    const dueDate = new Date(date);
    dueDate.setUTCDate(dueDate.getUTCDate() + row.days);
    if (dueDate.getUTCFullYear() > 9999) throw new AccountingError("Payment term exceeds the supported accounting year", 422);
    return { amount: share.toFixed(), dueDate: dueDate.toISOString().slice(0, 10), number: i + 1 };
  });
}

export function settlementCarrying(remaining: Prisma.Decimal.Value, remainingCarrying: Prisma.Decimal.Value, allocation: Prisma.Decimal.Value, currency: string) {
  const remainingAmount = new settlementDecimal(remaining);
  const value = new settlementDecimal(remainingCarrying);
  if (remainingAmount.eq(allocation)) return value;
  return settlementRound(value.mul(allocation).div(remainingAmount), currency);
}
