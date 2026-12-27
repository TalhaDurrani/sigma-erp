import { z } from "zod";
import { withTenantRoute } from "@/lib/api-utils";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { companySchema, createCompany } from "@/modules/accounting/companies";
import { AccountingError } from "@/modules/accounting/service";

export async function GET(request: Request) {
  return withTenantRoute(request, { module: "accounting", permission: PERMISSIONS.ACCOUNTING_VIEW }, async ({ tenantPrisma, orgId, currentUser, session }) => {
    const companies = await tenantPrisma.company.findMany({ where: { organizationId: orgId, memberships: { some: { userId: currentUser.id, organizationId: orgId, isActive: true } } },
      select: { id: true, code: true, name: true, countryCode: true, functionalCurrency: true, reportingCurrency: true, locale: true, timezone: true, primaryBasis: true, fiscalYearStartMonth: true, fiscalYearStartDay: true, status: true, isDefault: true,
        books: { where: { isActive: true }, select: { id: true, code: true, name: true, basis: true, isPrimary: true } },
        branches: { where: { status: "ACTIVE", ...(currentUser.roleName === "Admin" ? {} : { id: currentUser.branchId ?? "" }) }, select: { id: true, name: true } } }, orderBy: { code: "asc" } });
    const canManage = currentUser.roleName === "Admin" || hasPermission(currentUser.permissions, PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE);
    return Response.json({ companies, selectedCompanyId: session.companyId ?? companies.find(c => c.isDefault)?.id, selectedBookId: session.bookId, canManage });
  });
}

export async function PUT(request: Request) {
  return withTenantRoute(request, { module: "accounting", permission: PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, currentUser }) => {
    const parsed = companySchema.extend({ companyId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid company configuration", issues: parsed.error.flatten() }, { status: 422 });
    const { companyId, ...input } = parsed.data;
    try {
      const saved = await tenantPrisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${orgId}, 0))::text`;
        const current = await tx.company.findFirst({ where: { organizationId: orgId, id: companyId, memberships: { some: { organizationId: orgId, userId: currentUser.id, isActive: true } } } });
        if (!current) throw new AccountingError("Company access denied", 403);
        const own = await tx.companyMembership.findUniqueOrThrow({ where: { companyId_userId: { companyId, userId: currentUser.id } } });
        const limits = own.permissions as Record<string, boolean>;
        if (limits[PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE] === false || limits["*"] === false) throw new AccountingError("Company management permission denied", 403);
        if (await tx.company.findFirst({ where: { organizationId: orgId, code: input.code, id: { not: companyId } } })) throw new AccountingError("Company code already exists", 409);
        const posted = await tx.journalEntry.count({ where: { organizationId: orgId, companyId, status: { in: ["POSTED", "REVERSED"] } } });
        if (posted && (input.functionalCurrency !== current.functionalCurrency || input.countryCode !== current.countryCode || input.primaryBasis !== current.primaryBasis || input.fiscalYearStartMonth !== current.fiscalYearStartMonth || input.fiscalYearStartDay !== current.fiscalYearStartDay)) throw new AccountingError("Country, functional currency, primary basis and fiscal calendar cannot change after posting", 409);
        if (!posted) {
          await tx.accountingBook.updateMany({ where: { companyId }, data: { isPrimary: false } });
          for (const basis of ["IFRS", "US_GAAP"] as const) await tx.accountingBook.upsert({ where: { companyId_code: { companyId, code: basis } }, update: { isPrimary: input.primaryBasis === basis }, create: { organizationId: orgId, companyId, code: basis, name: `${basis === "IFRS" ? "IFRS" : "US GAAP"} book`, basis, isPrimary: input.primaryBasis === basis } });
        }
        await tx.accountingSettings.updateMany({ where: { organizationId: orgId, companyId }, data: { baseCurrency: input.functionalCurrency, countryCode: input.countryCode, fiscalYearStartMonth: input.fiscalYearStartMonth, fiscalYearStartDay: input.fiscalYearStartDay } });
        const company = await tx.company.update({ where: { id: companyId }, data: input });
        await tx.auditLog.create({ data: { organizationId: orgId, actorUserId: currentUser.id, entityType: "Company", entityId: companyId, action: "UPDATE", payload: { code: company.code, primaryBasis: company.primaryBasis } } });
        return company;
      });
      return Response.json(saved);
    } catch (error) { if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status }); throw error; }
  });
}

export async function POST(request: Request) {
  return withTenantRoute(request, { module: "accounting", permission: PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, currentUser, org }) => {
    const parsed = companySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid company configuration", issues: parsed.error.flatten() }, { status: 422 });
    try {
      const company = await tenantPrisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${orgId}, 0))::text`;
        if (await tx.branch.count({ where: { organizationId: orgId, status: "ACTIVE" } }) >= org.maxBranches) throw new AccountingError("The tenant branch allowance must accommodate the new company's Head Office", 409);
        return createCompany(tx, orgId, parsed.data, currentUser.id);
      });
      return Response.json(company, { status: 201 });
    } catch (error) { if (error instanceof AccountingError) return Response.json({ error: error.message }, { status: error.status }); throw error; }
  });
}

const membershipSchema = z.object({ companyId: z.string().uuid(), userId: z.string().uuid(), isActive: z.boolean(), permissions: z.record(z.string(), z.boolean()).optional() });
export async function PATCH(request: Request) {
  return withTenantRoute(request, { module: "accounting", permission: PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE, mutation: true }, async ({ tenantPrisma, orgId, currentUser }) => {
    const parsed = membershipSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid membership" }, { status: 422 });
    const input = parsed.data;
    // Membership management itself requires membership of the target company.
    const [own, user] = await Promise.all([
      tenantPrisma.companyMembership.findFirst({ where: { organizationId: orgId, companyId: input.companyId, userId: currentUser.id, isActive: true } }),
      tenantPrisma.user.findFirst({ where: { organizationId: orgId, id: input.userId, deletedAt: null }, select: { id: true, branch: { select: { companyId: true } } } }),
    ]);
    if (!own || !user) return Response.json({ error: "Company or user not available" }, { status: 404 });
    const limits = own.permissions as Record<string, boolean>;
    if (limits[PERMISSIONS.ACCOUNTING_COMPANIES_MANAGE] === false || limits["*"] === false) return Response.json({ error: "Company management permission denied" }, { status: 403 });
    if (input.userId === currentUser.id) return Response.json({ error: "Another authorized administrator must change your membership" }, { status: 409 });
    const membership = await tenantPrisma.$transaction(async tx => {
      const saved = await tx.companyMembership.upsert({ where: { companyId_userId: { companyId: input.companyId, userId: input.userId } }, update: { isActive: input.isActive, permissions: input.permissions ?? {} }, create: { organizationId: orgId, ...input } });
      await tx.auditLog.create({ data: { organizationId: orgId, actorUserId: currentUser.id, entityType: "CompanyMembership", entityId: saved.id, action: "UPDATE", payload: { companyId: input.companyId, userId: input.userId, isActive: input.isActive } } });
      return saved;
    });
    return Response.json(membership);
  });
}
