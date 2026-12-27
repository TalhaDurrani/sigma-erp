import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import type { OrgStatus } from "../../prisma/generated/master";
import { masterPrisma } from "@/lib/prisma/master";

const MASTER_ORGANIZATIONS_TAG = "master-organizations";
const MASTER_CACHE_SECONDS = 30;

export const getCachedOrganizationBySubdomain = unstable_cache(
  async (subdomain: string) =>
    masterPrisma.organization.findUnique({
      where: { subdomain },
      include: { subscription: true },
    }),
  ["master-organization-by-subdomain-v1"],
  { tags: [MASTER_ORGANIZATIONS_TAG], revalidate: MASTER_CACHE_SECONDS }
);

export const getCachedOrganizationById = unstable_cache(
  async (id: string) =>
    masterPrisma.organization.findUnique({
      where: { id },
      include: { subscription: true },
    }),
  ["master-organization-by-id-v1"],
  { tags: [MASTER_ORGANIZATIONS_TAG], revalidate: MASTER_CACHE_SECONDS }
);

export const getCachedOrganizations = unstable_cache(
  async (status: OrgStatus | null, search: string) =>
    masterPrisma.organization.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}),
      },
      include: { subscription: true },
      orderBy: { createdAt: "desc" },
    }),
  ["master-organizations-list-v1"],
  { tags: [MASTER_ORGANIZATIONS_TAG], revalidate: MASTER_CACHE_SECONDS }
);

export const getCachedDashboardStats = unstable_cache(
  async () => {
    const [total, active, suspended, expired, recentOrgs] = await Promise.all([
      masterPrisma.organization.count(),
      masterPrisma.organization.count({ where: { status: "ACTIVE" } }),
      masterPrisma.organization.count({ where: { status: "SUSPENDED" } }),
      masterPrisma.organization.count({ where: { status: "EXPIRED" } }),
      masterPrisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { subscription: true },
      }),
    ]);

    return { total, active, suspended, expired, recentOrgs };
  },
  ["master-dashboard-stats-v1"],
  { tags: [MASTER_ORGANIZATIONS_TAG], revalidate: MASTER_CACHE_SECONDS }
);

export function invalidateMasterOrganizationCache() {
  revalidateTag(MASTER_ORGANIZATIONS_TAG, { expire: 0 });
  revalidatePath("/superadmin/dashboard");
  revalidatePath("/superadmin/organizations");
}
