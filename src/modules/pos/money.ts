import { Prisma } from "../../../prisma/generated/tenant";
import { calculateTax } from "@/modules/accounting/tax-calculation";
import { currencyPrecision } from "@/modules/accounting/precision";

export const D = Prisma.Decimal.clone({ precision: 60, rounding: Prisma.Decimal.ROUND_HALF_UP });
export function money(value: Prisma.Decimal.Value, currency: string) {
  return new D(value).toDecimalPlaces(currencyPrecision(currency), D.ROUND_HALF_UP);
}
export type ReceiptLine = { productId: string; name: string; quantity: string; unitPrice: string; discount: string; costPrice: string; stockTracked?: boolean; taxPercent: string; net: string; tax: string; total: string };
export type Tender = { method: "CASH" | "CARD"; amount: string; received?: string; reference?: string };
export function priceLine(input: Omit<ReceiptLine, "net" | "tax" | "total">, currency: string): ReceiptLine {
  const gross = money(new D(input.quantity).times(input.unitPrice), currency);
  const discount = new D(input.discount);
  if (discount.isNegative() || discount.gt(gross) || !discount.equals(money(discount, currency))) throw new Error("Invalid discount");
  const net = gross.minus(discount);
  const tax = net.isZero() ? new D(0) : new D(calculateTax({ currency, amount: net.toString(), direction: "SALE", legs: [{ code: "POS", kind: "SALES_TAX", ratePercent: input.taxPercent, recoverablePercent: "0", inclusive: false, compound: false, accountId: null }] }).tax);
  const fixed = (v: Prisma.Decimal) => v.toFixed(currencyPrecision(currency));
  return { ...input, net: fixed(net), tax: fixed(tax), total: fixed(net.plus(tax)) };
}
export function tenderTotals(tenders: Tender[], total: string, currency: string) {
  let cash = new D(0), card = new D(0), change = new D(0);
  for (const tender of tenders) {
    const amount = new D(tender.amount);
    if (amount.lte(0) || !amount.equals(money(amount, currency))) throw new Error("Tender must be positive at currency precision");
    if (tender.method === "CASH") {
      const received = new D(tender.received ?? tender.amount);
      if (received.lt(amount) || !received.equals(money(received, currency))) throw new Error("Cash received is insufficient or has invalid precision");
      cash = cash.plus(amount); change = change.plus(received.minus(amount));
    } else { card = card.plus(amount); }
  }
  if (!cash.plus(card).equals(total)) throw new Error("Tenders must equal the total exactly");
  const fixed = (v: Prisma.Decimal) => v.toFixed(currencyPrecision(currency));
  return { cash: fixed(cash), card: fixed(card), change: fixed(change) };
}
