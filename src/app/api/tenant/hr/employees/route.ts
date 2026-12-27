import bcrypt from "bcryptjs";
import { Prisma } from "../../../../../../prisma/generated/tenant";
import { moneySchema } from "@/modules/accounting/schemas";
import { tenantHasPermission } from "@/lib/api-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { createTenantClient } from "@/lib/prisma/tenant";
import { isStrongEnoughPassword, normalizeEmail } from "@/lib/validation";
import {
  getCachedEmployees,
  invalidateTenantHrReferenceCache,
} from "@/lib/tenant-data";

export async function GET() {
  const context = await tenantHasPermission(PERMISSIONS.HR_EMPLOYEES_VIEW);
  if (!context) return Response.json({ error: "Forbidden" }, { status: 403 });

  if (context.roleName !== "Admin" && !context.branchId) {
    return Response.json({ error: "No branch assigned" }, { status: 403 });
  }

  try {
    const employees = await getCachedEmployees(
      context.org.dbUrl,
      context.orgId,
      context.roleName === "Admin" ? null : context.branchId
    );

    return Response.json({ employees });
  } catch (error) {
    console.error("Error fetching employees:", error);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const context = await tenantHasPermission(PERMISSIONS.HR_EMPLOYEES_MANAGE);
  if (!context) return Response.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json();
  const {
    name,
    email,
    password,
    branchId,
    departmentId,
    designationId,
    salary,
    joiningDate,
    employeeType,
  } = body;

  const normalizedEmail = normalizeEmail(email);
  const salaryInput = moneySchema.safeParse(salary);
  const parsedSalary = salaryInput.success ? new Prisma.Decimal(salaryInput.data) : null;
  const parsedJoiningDate = new Date(joiningDate);

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    !normalizedEmail ||
    !isStrongEnoughPassword(password) ||
    typeof branchId !== "string" ||
    !branchId ||
    !parsedSalary ||
    Number.isNaN(parsedJoiningDate.getTime())
  ) {
    return Response.json({ error: "Invalid or missing employee fields" }, { status: 400 });
  }

  if (context.roleName !== "Admin" && context.branchId !== branchId) {
    return Response.json({ error: "You can only manage your assigned branch" }, { status: 403 });
  }

  const tenantPrisma = createTenantClient(context.org.dbUrl);
  try {
    const [branch, department, designation, existingUser] = await Promise.all([
      tenantPrisma.branch.findFirst({
        where: { id: branchId, organizationId: context.orgId, status: "ACTIVE" },
      }),
      departmentId
        ? tenantPrisma.department.findFirst({
            where: { id: departmentId, organizationId: context.orgId },
          })
        : null,
      designationId
        ? tenantPrisma.designation.findFirst({
            where: { id: designationId, organizationId: context.orgId },
          })
        : null,
      tenantPrisma.user.findFirst({
        where: { organizationId: context.orgId, email: normalizedEmail, deletedAt: null },
      }),
    ]);

    if (!branch) return Response.json({ error: "Branch not found" }, { status: 404 });
    if (departmentId && (!department || (department.branchId && department.branchId !== branchId))) {
      return Response.json({ error: "Department is not available for this branch" }, { status: 400 });
    }
    if (designationId && (!designation || (designation.branchId && designation.branchId !== branchId))) {
      return Response.json({ error: "Designation is not available for this branch" }, { status: 400 });
    }
    if (existingUser) return Response.json({ error: "Email already in use" }, { status: 409 });

    let employeeRole = await tenantPrisma.role.findFirst({
      where: { organizationId: context.orgId, branchId: null, name: "Employee" },
    });

    if (!employeeRole) {
      employeeRole = await tenantPrisma.role.create({
        data: {
          organizationId: context.orgId,
          name: "Employee",
          permissions: {
            [PERMISSIONS.HR_LEAVE_VIEW]: true,
          },
          isSystem: true,
        },
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const employee = await tenantPrisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId: context.orgId,
          branchId,
          name: name.trim(),
          email: normalizedEmail,
          passwordHash,
          roleId: employeeRole.id,
          status: "ACTIVE",
          companyMemberships: { create: { organizationId: context.orgId, companyId: branch.companyId } },
        },
      });

      return await tx.employeeProfile.create({
        data: {
          organizationId: context.orgId,
          branchId,
          userId: user.id,
          departmentId: departmentId || null,
          designationId: designationId || null,
          salary: parsedSalary,
          joiningDate: parsedJoiningDate,
          employeeType: typeof employeeType === "string" ? employeeType : "FULL_TIME",
          status: "ACTIVE",
        },
        include: {
          user: { select: { id: true, name: true, email: true, status: true } },
          branch: true,
          departmentLookup: true,
          designationLookup: true,
        },
      });
    });

    invalidateTenantHrReferenceCache(context.orgId);
    return Response.json({ employee }, { status: 201 });
  } catch (error) {
    console.error("Error creating employee:", error);
    return Response.json({ error: "Server error" }, { status: 500 });
  } finally {
    await tenantPrisma.$disconnect();
  }
}
