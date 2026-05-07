import { OrgStatus } from "../../../../../prisma/generated/master";
import { masterPrisma } from "@/lib/prisma/master";
import { normalizeModules } from "@/lib/modules";
import { buildTenantDatabaseUrl, provisionTenant } from "@/lib/tenant-provisioning";
import {
  isStrongEnoughPassword,
  normalizeEmail,
  normalizePositiveInteger,
  normalizeSubdomain,
} from "@/lib/validation";

export const runtime = "nodejs";

const ORG_STATUSES = new Set<string>(Object.values(OrgStatus));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const search = searchParams.get("search") ?? "";
  const statusFilter = status && ORG_STATUSES.has(status) ? (status as OrgStatus) : undefined;

  const orgs = await masterPrisma.organization.findMany({
    where: {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    },
    include: { subscription: true },
    orderBy: { createdAt: "desc" },
  });
  return Response.json(orgs);
}

export async function POST(request: Request) {
  let createdOrgId: string | null = null;

  try {
    const body = await request.json();
    const {
      name,
      subdomain,
      dbUrl,
      maxBranches,
      activeModules,
      subscription,
      adminName,
      adminEmail,
      adminPassword,
      currency,
    } = body;

    const normalizedSubdomain = normalizeSubdomain(subdomain);
    const normalizedAdminEmail = normalizeEmail(adminEmail);

    if (!name || !normalizedSubdomain)
      return Response.json({ error: "name and subdomain required" }, { status: 400 });

    if (!adminName || !normalizedAdminEmail || !isStrongEnoughPassword(adminPassword))
      return Response.json(
        { error: "Valid adminName, adminEmail, and an 8+ character adminPassword required" },
        { status: 400 }
      );

    const existing = await masterPrisma.organization.findUnique({
      where: { subdomain: normalizedSubdomain },
    });
    if (existing)
      return Response.json({ error: "Subdomain already taken" }, { status: 409 });

    const tenantDbUrl = dbUrl || buildTenantDatabaseUrl(normalizedSubdomain);
    const modules = normalizeModules(activeModules);

    const org = await masterPrisma.organization.create({
      data: {
        name: String(name).trim(),
        subdomain: normalizedSubdomain,
        dbUrl: tenantDbUrl,
        maxBranches: normalizePositiveInteger(maxBranches, 1),
        activeModules: modules,
        provisionStatus: "PROVISIONING",
        ...(subscription
          ? {
              subscription: {
                create: {
                  plan: subscription.plan,
                  expiresAt: new Date(subscription.expiresAt),
                },
              },
            }
          : {}),
      },
      include: { subscription: true },
    });

    createdOrgId = org.id;

    await provisionTenant({
      organizationId: org.id,
      organizationName: org.name,
      subdomain: org.subdomain,
      dbUrl: tenantDbUrl,
      adminName: String(adminName).trim(),
      adminEmail: normalizedAdminEmail,
      adminPassword,
      currency,
    });

    const readyOrg = await masterPrisma.organization.update({
      where: { id: org.id },
      data: {
        provisionStatus: "READY",
        provisionError: null,
      },
      include: { subscription: true },
    });

    return Response.json(readyOrg, { status: 201 });
  } catch (err) {
    console.error(err);
    if (createdOrgId) {
      await masterPrisma.organization
        .update({
          where: { id: createdOrgId },
          data: {
            status: "SUSPENDED",
            provisionStatus: "FAILED",
            provisionError: err instanceof Error ? err.message : "Provisioning failed",
          },
        })
        .catch(console.error);
    }
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
