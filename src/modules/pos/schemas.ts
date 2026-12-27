import { z } from "zod";
import { D } from "./money";
const id = z.string().uuid();
export const amount = z.string().regex(/^\d{1,16}(?:\.\d{1,6})?$/);
const positive = amount.pipe(z.string().refine(v => new D(v).gt(0), "Must be positive"));
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80), warehouseId: id, journalId: id,
  cashAccountId: id, cardAccountId: id, revenueAccountId: id, taxAccountId: id,
  inventoryAccountId: id, cogsAccountId: id, varianceAccountId: id,
  cardMode: z.enum(["DISABLED", "EXTERNAL"]).default("DISABLED"),
  fiscalMode: z.enum(["DISABLED", "EXTERNAL"]).default("DISABLED"),
}).strict();
export const checkoutSchema = z.object({
  action: z.literal("checkout"), shiftId: id, requestKey: z.string().uuid(),
  lines: z.array(z.object({ productId: id, quantity: positive, unitPrice: amount.optional(), discount: amount.default("0") }).strict()).min(1).max(100),
  tenders: z.array(z.object({ method: z.enum(["CASH", "CARD"]), amount: positive, received: amount.optional(), reference: z.string().trim().min(2).max(120).optional() }).strict()).min(1).max(8),
  reason: z.string().trim().min(3).max(300).optional(), fiscalReference: z.string().trim().min(2).max(120).optional(),
}).strict();
export const commandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("register"), ...registerSchema.shape }).strict(),
  z.object({ action: z.literal("open"), registerId: id, openingCash: amount }).strict(),
  z.object({ action: z.literal("close"), shiftId: id, countedCash: amount, note: z.string().trim().max(500).default("") }).strict(),
  z.object({ action: z.literal("reconcile"), shiftId: id, note: z.string().trim().min(3).max(500) }).strict(),
  checkoutSchema,
  checkoutSchema.omit({ tenders: true }).extend({ action: z.literal("quote") }),
  z.object({ action: z.enum(["return", "void"]), shiftId: id, ticketId: id, requestKey: id, reason: z.string().trim().min(3).max(300), cardRefundReference: z.string().trim().min(2).max(120).optional(), fiscalReference: z.string().trim().min(2).max(120).optional() }).strict(),
]);
export type Command = z.infer<typeof commandSchema>;
export type RegisterConfig = z.infer<typeof registerSchema>;
