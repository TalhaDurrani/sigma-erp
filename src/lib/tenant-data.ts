import { revalidateTag, unstable_cache } from "next/cache";
import { createTenantClient } from "@/lib/prisma/tenant";

const TENANT_HR_REFERENCE_TAG = "tenant-hr-reference";
const tenantHrTag = (organizationId: string) => `tenant:${organizationId}:hr-reference`;

export async function getCachedEmployees(dbUrl: string, organizationId: string, branchId: string | null) {
  return unstable_cache(
    async () => {
    const tenantPrisma = createTenantClient(dbUrl);
    try {
      return await tenantPrisma.employeeProfile.findMany({
        where: {
          organizationId,
          deletedAt: null,
          ...(branchId ? { branchId } : {}),
        },
        include: {
          user: { select: { id: true, name: true, email: true, status: true } },
          departmentLookup: true,
          designationLookup: true,
          branch: { include: { company: { select: { functionalCurrency: true, locale: true } } } },
        },
        orderBy: { createdAt: "desc" },
      });
    } finally {
      await tenantPrisma.$disconnect();
    }
    },
    ["tenant-employees-v3", organizationId, branchId ?? "all"],
    { tags: [TENANT_HR_REFERENCE_TAG, tenantHrTag(organizationId)], revalidate: 15 }
  )();
}

export async function getCachedDepartments(dbUrl: string, organizationId: string, branchId: string | null) {
  return unstable_cache(
    async () => {
    const tenantPrisma = createTenantClient(dbUrl);
    try {
      return await tenantPrisma.department.findMany({
        where: {
          organizationId,
          ...(branchId ? { branchId } : {}),
        },
        include: {
          branch: true,
          head: { select: { id: true, name: true, email: true } },
          _count: { select: { employees: true } },
        },
        orderBy: { name: "asc" },
      });
    } finally {
      await tenantPrisma.$disconnect();
    }
    },
    ["tenant-departments-v2", organizationId, branchId ?? "all"],
    { tags: [TENANT_HR_REFERENCE_TAG, tenantHrTag(organizationId)], revalidate: 15 }
  )();
}

export function invalidateTenantHrReferenceCache(organizationId?: string) {
  revalidateTag(organizationId ? tenantHrTag(organizationId) : TENANT_HR_REFERENCE_TAG, { expire: 0 });
}
