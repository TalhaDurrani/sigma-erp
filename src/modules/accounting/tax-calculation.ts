import { z } from "zod";
import { Prisma } from "../../../prisma/generated/tenant";
import { AccountingDecimal as TaxDecimal, currencyPrecision } from "@/modules/accounting/precision";

export { TaxDecimal };
const zero = new TaxDecimal(0);
const hundred = new TaxDecimal(100);
export const accountingDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, "Use a valid accounting date");
export const taxCode = z.string().trim().regex(/^[A-Z][A-Z0-9_-]{0,39}$/);
export const taxDirection = z.enum(["PURCHASE", "SALE"]);
export const taxTiming = z.enum(["DOCUMENT", "PAYMENT"]);
export const isoCurrency = z.string().refine(value => /^[A-Z]{3}$/.test(value) && Intl.supportedValuesOf("currency").includes(value), "Use a supported ISO currency");
export const taxAmount = z.string().refine(value => /^\d{1,18}(?:\.\d{1,6})?$/.test(value) && new TaxDecimal(value).gt(0), "Enter a positive decimal amount");
const percent = z.string().refine(value => /^\d{1,3}(?:\.\d{1,12})?$/.test(value) && new TaxDecimal(value).lte(hundred), "Rate must be between 0% and 100%");
export const taxLegSchema = z.object({
  code: taxCode,
  kind: z.enum(["VAT", "GST", "SALES_TAX", "WITHHOLDING"]),
  ratePercent: percent,
  recoverablePercent: percent,
  inclusive: z.boolean(),
  compound: z.boolean(),
  accountId: z.string().uuid().nullable(),
});
export const taxRuleSchema = z.object({
  code: taxCode,
  name: z.string().trim().min(2).max(120),
  direction: taxDirection,
  timing: taxTiming,
  effectiveFrom: accountingDay,
  effectiveThrough: accountingDay.nullable(),
  legs: z.array(taxLegSchema).min(1).max(20),
}).superRefine((rule, ctx) => {
  if (rule.effectiveThrough && rule.effectiveThrough < rule.effectiveFrom) {
    ctx.addIssue({ code: "custom", path: ["effectiveThrough"], message: "Effective end precedes start" });
  }
  if (new Set(rule.legs.map(leg => leg.code)).size !== rule.legs.length) {
    ctx.addIssue({ code: "custom", path: ["legs"], message: "Leg codes must be unique within a rule" });
  }
  for (const [index, leg] of rule.legs.entries()) {
    if (!percent.safeParse(leg.ratePercent).success || !percent.safeParse(leg.recoverablePercent).success) continue;
    const withholding = leg.kind === "WITHHOLDING";
    const needsAccount = new TaxDecimal(leg.ratePercent).gt(0)
      && (rule.direction === "SALE" || withholding || new TaxDecimal(leg.recoverablePercent).gt(0));
    if ((withholding && leg.inclusive) || (rule.timing === "PAYMENT" && !withholding)) {
      ctx.addIssue({ code: "custom", path: ["legs", index], message: "Withholding is deducted separately and payment rules contain only withholding" });
    }
    if (new TaxDecimal(leg.recoverablePercent).gt(0) && (rule.direction === "SALE" || withholding)) {
      ctx.addIssue({ code: "custom", path: ["legs", index], message: "Recovery applies only to purchase VAT, GST or sales tax" });
    }
    if (needsAccount && !leg.accountId) {
      ctx.addIssue({ code: "custom", path: ["legs", index, "accountId"], message: "This tax leg requires a posting account" });
    }
  }
});

export type TaxLeg = z.infer<typeof taxLegSchema>;
export type TaxDirection = z.infer<typeof taxDirection>;
export type TaxTiming = z.infer<typeof taxTiming>;
export type TaxRuleInput = z.infer<typeof taxRuleSchema>;
export type TaxCalculation = ReturnType<typeof calculateTax> & { ruleId: string; ruleCode: string };

export function calculateTax(input: { currency: string; amount: string; direction: TaxDirection; legs: TaxLeg[] }) {
  const places = currencyPrecision(input.currency);
  const round = (value: Prisma.Decimal) => value.toDecimalPlaces(places, Prisma.Decimal.ROUND_HALF_UP);
  const entered = new TaxDecimal(input.amount);
  if (!entered.isFinite() || entered.lte(0) || !entered.equals(round(entered))) {
    throw new Error(`Enter a positive amount at the precision of ${input.currency}`);
  }

  // Compute each tax as a proportion of the net base. Compounding uses earlier
  // consumption taxes. Withholding never increases the base for later legs.
  let priorRatio = zero;
  let includedRatio = zero;
  const factors = input.legs.map(leg => {
    const basis = leg.compound ? priorRatio.plus(1) : new TaxDecimal(1);
    const factor = new TaxDecimal(leg.ratePercent).div(hundred).times(basis);
    if (leg.inclusive) includedRatio = includedRatio.plus(factor);
    if (leg.kind !== "WITHHOLDING") priorRatio = priorRatio.plus(factor);
    return { basis, factor };
  });
  const exactNet = entered.div(includedRatio.plus(1));
  const exactTaxes = factors.map(({ factor }) => exactNet.times(factor));
  const minorUnit = new TaxDecimal(10).pow(-places);
  const inclusiveRemainders = input.legs.flatMap((leg, index) => {
    if (!leg.inclusive) return [];
    const roundedDown = exactTaxes[index].toDecimalPlaces(places, Prisma.Decimal.ROUND_DOWN);
    return [{ index, roundedDown, remainder: exactTaxes[index].minus(roundedDown) }];
  }).sort((a, b) => b.remainder.comparedTo(a.remainder));
  const includedTotal = round(entered.minus(exactNet));
  const floorTotal = inclusiveRemainders.reduce((total, leg) => total.plus(leg.roundedDown), zero);
  const unitsToDistribute = includedTotal.minus(floorTotal).div(minorUnit).toNumber();
  // Apportion the rounded included total by largest remainder so the entered
  // gross stays exact even when several inclusive legs share one minor unit.
  const includedTaxes = new Map(inclusiveRemainders.map((leg, rank) => [
    leg.index, rank < unitsToDistribute ? leg.roundedDown.plus(minorUnit) : leg.roundedDown,
  ]));
  let included = zero;
  let added = zero;
  let recovery = zero;
  let withheld = zero;
  const legs = input.legs.map((leg, index) => {
    const { basis } = factors[index];
    const tax = includedTaxes.get(index) ?? round(exactTaxes[index]);
    const recoverable = round(tax.times(new TaxDecimal(leg.recoverablePercent).div(hundred)));
    if (leg.kind === "WITHHOLDING") withheld = withheld.plus(tax);
    else if (leg.inclusive) included = included.plus(tax);
    else added = added.plus(tax);
    recovery = recovery.plus(recoverable);
    return { ...leg, taxableBase: round(exactNet.times(basis)).toString(), tax: tax.toString(), recoverable: recoverable.toString() };
  });

  const net = entered.minus(included);
  const gross = entered.plus(added);
  const due = gross.minus(withheld);
  if (net.isNegative() || due.isNegative()) throw new Error("Configured taxes exceed the available transaction amount");
  if (gross.gte("1000000000000000000") || withheld.gte("1000000000000000000")
    || legs.some(leg => new TaxDecimal(leg.taxableBase).gte("1000000000000000000"))) {
    throw new Error("Calculated amount exceeds the ledger amount limit");
  }
  const tax = included.plus(added);
  const nonrecoverable = input.direction === "PURCHASE" ? tax.minus(recovery) : zero;
  return {
    currency: input.currency, direction: input.direction, entered: entered.toString(),
    net: net.toString(), gross: gross.toString(), due: due.toString(), tax: tax.toString(),
    recovery: recovery.toString(), withheld: withheld.toString(), nonrecoverable: nonrecoverable.toString(),
    legs,
  };
}

export function taxJournalAmounts(calculation: ReturnType<typeof calculateTax>) {
  const purchase = calculation.direction === "PURCHASE";
  return {
    basis: new TaxDecimal(calculation.net).plus(calculation.nonrecoverable).toString(),
    counterparty: calculation.due,
    lines: calculation.legs.flatMap(leg => {
      const withholding = leg.kind === "WITHHOLDING";
      const amount = purchase && !withholding ? leg.recoverable : leg.tax;
      if (new TaxDecimal(amount).isZero()) return [];
      if (!leg.accountId) throw new Error("Tax leg is missing a required posting account");
      const debit = purchase ? !withholding : withholding;
      return [{
        accountId: leg.accountId,
        label: leg.code,
        debit: debit ? amount : "0",
        credit: debit ? "0" : amount,
      }];
    }),
  };
}
