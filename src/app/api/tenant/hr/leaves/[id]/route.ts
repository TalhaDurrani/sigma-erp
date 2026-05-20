import { NextRequest, NextResponse } from "next/server";
import { getOrgContext } from "@/lib/api-utils";
import { createTenantClient } from "@/lib/prisma/tenant";
import { verifyTenantToken, TENANT_COOKIE_NAME } from "@/lib/auth/tenant-session";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getOrgContext();
    if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const body = await request.json();
    const { status, rejectionNote } = body; // status should be 'APPROVED' or 'REJECTED'

    if (!["APPROVED", "REJECTED", "CANCELLED"].includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const token = request.cookies.get(TENANT_COOKIE_NAME)?.value;
    const session = token ? await verifyTenantToken(token) : null;
    const approvedById = session?.userId;

    const tenantPrisma = createTenantClient(context.org.dbUrl);

    const leave = await tenantPrisma.leaveRequest.update({
      where: { id, organizationId: context.orgId },
      data: {
        status,
        rejectionNote: rejectionNote || null,
        approvedById: status === "APPROVED" ? approvedById : null,
      },
    });

    await tenantPrisma.$disconnect();
    return NextResponse.json({ leave });
  } catch (error: any) {
    console.error("Error updating leave:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}