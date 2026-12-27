// src/lib/audit-logger.ts
import { createTenantClient } from "@/lib/prisma/tenant";

export type AuditLogInput = {
  dbUrl: string;
  organizationId: string;
  branchId?: string | null;
  actorUserId?: string | null;
  action: "CREATE" | "UPDATE" | "DELETE" | "APPROVE" | "REJECT" | "LOGIN" | string;
  entityType: string; // e.g., "Invoice", "EmployeeProfile", "User"
  entityId?: string | null;
  payload?: unknown; // The actual data changes (old vs new)
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function logAuditAction(input: AuditLogInput) {
  const tenantPrisma = createTenantClient(input.dbUrl);
  
  try {
    await tenantPrisma.auditLog.create({
      data: {
        organizationId: input.organizationId,
        branchId: input.branchId || null,
        actorUserId: input.actorUserId || null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || null,
        payload: input.payload ? JSON.parse(JSON.stringify(input.payload)) : null,
        ipAddress: input.ipAddress || null,
        userAgent: input.userAgent || null,
      },
    });
  } catch (error) {
    // We log to console so it doesn't crash the main API request if audit fails
    console.error("Failed to insert audit log:", error);
  } finally {
    await tenantPrisma.$disconnect();
  }
}
