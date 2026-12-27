import { tenantHasPermission } from "@/lib/api-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { createTenantClient } from "@/lib/prisma/tenant";
import {
  getCachedDepartments,
  invalidateTenantHrReferenceCache,
} from "@/lib/tenant-data";

export async function GET() {
  const context = await tenantHasPermission(PERMISSIONS.HR_DEPARTMENTS_VIEW);
  if (!context) return Response.json({ error: "Forbidden" }, { status: 403 });

  if (context.roleName !== "Admin" && !context.branchId) {
    return Response.json({ error: "No branch assigned" }, { status: 403 });
  }

  try {
    const departments = await getCachedDepartments(
      context.org.dbUrl,
      context.orgId,
      context.roleName === "Admin" ? null : context.branchId
    );

    return Response.json({ departments });
  } catch (error) {
    console.error("Error fetching departments:", error);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const context = await tenantHasPermission(PERMISSIONS.HR_DEPARTMENTS_MANAGE);
  if (!context) return Response.json({ error: "Forbidden" }, { status: 403 });

  const { name, branchId, headId } = await request.json();
  const normalizedName = typeof name === "string" ? name.trim() : "";

  if (normalizedName.length < 2) {
    return Response.json({ error: "A valid department name is required" }, { status: 400 });
  }

  const targetBranchId = branchId || context.branchId;
  if (!targetBranchId) {
    return Response.json({ error: "A branch is required" }, { status: 400 });
  }

  if (context.roleName !== "Admin" && context.branchId !== targetBranchId) {
    return Response.json({ error: "You can only manage your assigned branch" }, { status: 403 });
  }

  const tenantPrisma = createTenantClient(context.org.dbUrl);
  try {
    const [branch, head] = await Promise.all([
      tenantPrisma.branch.findFirst({
        where: { id: targetBranchId, organizationId: context.orgId, status: "ACTIVE" },
      }),
      headId
        ? tenantPrisma.user.findFirst({
            where: {
              id: headId,
              organizationId: context.orgId,
              branchId: targetBranchId,
              status: "ACTIVE",
              deletedAt: null,
            },
          })
        : null,
    ]);

    if (!branch) return Response.json({ error: "Branch not found" }, { status: 404 });
    if (headId && !head) {
      return Response.json({ error: "Department head is not an active user in this branch" }, { status: 400 });
    }

    const existing = await tenantPrisma.department.findFirst({
      where: {
        organizationId: context.orgId,
        branchId: targetBranchId,
        name: { equals: normalizedName, mode: "insensitive" },
      },
    });
    if (existing) {
      return Response.json({ error: "Department already exists in this branch" }, { status: 409 });
    }

    const department = await tenantPrisma.department.create({
      data: {
        organizationId: context.orgId,
        branchId: targetBranchId,
        name: normalizedName,
        headId: headId || null,
      },
      include: {
        branch: true,
        head: { select: { id: true, name: true, email: true } },
        _count: { select: { employees: true } },
      },
    });

    invalidateTenantHrReferenceCache(context.orgId);
    return Response.json({ department }, { status: 201 });
  } catch (error) {
    console.error("Error creating department:", error);
    return Response.json({ error: "Server error" }, { status: 500 });
  } finally {
    await tenantPrisma.$disconnect();
  }
}
