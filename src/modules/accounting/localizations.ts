import type { AccountType, AccountingJournalType } from "../../../prisma/generated/tenant";

export type LocalizationPack = {
  id: "generic-v1" | "pk-v1";
  countryCode: string;
  currency: string;
  accounts: Array<{ code: string; name: string; type: AccountType }>;
  journals: Array<{ code: string; name: string; type: AccountingJournalType }>;
};

const baseAccounts: LocalizationPack["accounts"] = [
  { code: "100000", name: "Cash on Hand", type: "ASSET" },
  { code: "101000", name: "Bank", type: "ASSET" },
  { code: "110000", name: "Accounts Receivable", type: "ASSET" },
  { code: "115000", name: "Input Tax", type: "ASSET" },
  { code: "200000", name: "Accounts Payable", type: "LIABILITY" },
  { code: "210000", name: "Employee Payable", type: "LIABILITY" },
  { code: "220000", name: "Output Tax / Withholding", type: "LIABILITY" },
  { code: "300000", name: "Owner Equity", type: "EQUITY" },
  { code: "310000", name: "Retained Earnings", type: "EQUITY" },
  { code: "400000", name: "Sales Revenue", type: "INCOME" },
  { code: "490000", name: "Foreign Exchange Gain", type: "INCOME" },
  { code: "500000", name: "General Expenses", type: "EXPENSE" },
  { code: "510000", name: "Travel Expenses", type: "EXPENSE" },
  { code: "520000", name: "Meals and Entertainment", type: "EXPENSE" },
  { code: "590000", name: "Foreign Exchange Loss", type: "EXPENSE" },
  { code: "599000", name: "Currency Rounding", type: "EXPENSE" },
];

const journals: LocalizationPack["journals"] = [
  { code: "MISC", name: "Miscellaneous Operations", type: "MISCELLANEOUS" },
  { code: "EXP", name: "Expenses", type: "PURCHASE" },
  { code: "SAL", name: "Sales", type: "SALES" },
  { code: "PUR", name: "Purchases", type: "PURCHASE" },
  { code: "BNK", name: "Bank", type: "BANK" },
  { code: "CSH", name: "Cash", type: "CASH" },
];

export const LOCALIZATION_PACKS: Record<LocalizationPack["id"], LocalizationPack> = {
  "generic-v1": { id: "generic-v1", countryCode: "ZZ", currency: "USD", accounts: baseAccounts, journals },
  "pk-v1": {
    id: "pk-v1",
    countryCode: "PK",
    currency: "PKR",
    accounts: [
      ...baseAccounts,
      { code: "221000", name: "Sales Tax Payable", type: "LIABILITY" },
      { code: "222000", name: "Withholding Tax Payable", type: "LIABILITY" },
      { code: "116000", name: "Advance / Withholding Tax Receivable", type: "ASSET" },
    ],
    journals,
  },
};

export function getLocalizationPack(id: string) {
  return LOCALIZATION_PACKS[id as LocalizationPack["id"]] ?? LOCALIZATION_PACKS["generic-v1"];
}
