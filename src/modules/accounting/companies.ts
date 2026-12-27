import { z } from "zod";
import type { Prisma } from "../../../prisma/generated/tenant";
import { AccountingError } from "@/modules/accounting/service";

export const companySchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,20}$/),
  name: z.string().trim().min(2).max(150),
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  functionalCurrency: z.string().toUpperCase().refine(v => Intl.supportedValuesOf("currency").includes(v), "Unknown currency"),
  reportingCurrency: z.string().toUpperCase().refine(v => Intl.supportedValuesOf("currency").includes(v), "Unknown currency"),
  locale: z.string().max(40).refine(v => { try { new Intl.Locale(v); return true; } catch { return false; } }, "Invalid locale"),
  timezone: z.string().max(80).refine(v => { try { new Intl.DateTimeFormat("en", { timeZone: v }); return true; } catch { return false; } }, "Invalid timezone"),
  primaryBasis: z.enum(["IFRS", "US_GAAP"]),
  fiscalYearStartMonth: z.number().int().min(1).max(12),
  fiscalYearStartDay: z.number().int().min(1).max(28),
});

export async function createCompany(tx: Prisma.TransactionClient, organizationId: string, input: z.infer<typeof companySchema>, actorUserId?: string, isDefault = false) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId}, 0))::text`;
  if (await tx.company.findFirst({ where: { organizationId, code: input.code } })) throw new AccountingError("Company code already exists", 409);
  const company = await tx.company.create({ data: { organizationId, ...input, isDefault,
    books: { create: ["IFRS", "US_GAAP"].map(basis => ({ organizationId, code: basis, name: `${basis === "IFRS" ? "IFRS" : "US GAAP"} book`, basis: basis as "IFRS" | "US_GAAP", isPrimary: basis === input.primaryBasis })) },
    ...(actorUserId ? { memberships: { create: { organizationId, userId: actorUserId } } } : {}),
  }, include: { books: true } });
  const branch = await tx.branch.create({ data: { organizationId, companyId: company.id, name: "Head Office", isHeadOffice: true } });
  if (actorUserId) await tx.auditLog.create({ data: { organizationId, branchId: branch.id, actorUserId, action: "CREATE", entityType: "Company", entityId: company.id, payload: { code: company.code, primaryBasis: company.primaryBasis } } });
  return company;
}
