import { postingFingerprint as sharedFingerprint } from "./posting-fingerprint.cjs";
import { Prisma } from "../../../prisma/generated/tenant";

export const AccountingDecimal = Prisma.Decimal.clone({ precision: 60, rounding: Prisma.Decimal.ROUND_HALF_UP });

export function currencyPrecision(currency: string) {
  if (!Intl.supportedValuesOf("currency").includes(currency)) throw new Error("Unsupported ISO currency");
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function roundedMoney(amount: Prisma.Decimal.Value, currency: string) {
  return new AccountingDecimal(amount).toDecimalPlaces(currencyPrecision(currency), Prisma.Decimal.ROUND_HALF_UP);
}

type FingerprintInput = {
  journalId: string; date: Date; branchId?: string | null; description: string; reference?: string;
  lines: { accountId: string; debit?: string | number; credit?: string | number; branchId?: string | null; label?: string; currency?: string; amountCurrency?: string | number; exchangeRate?: string | number; skipBookMapping?: boolean }[];
};
export function postingFingerprint(input: FingerprintInput) {
  return sharedFingerprint(input);
}
