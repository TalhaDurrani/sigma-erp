import { masterPrisma } from "@/lib/prisma/master";
import {
  getCachedOrganizationById,
  invalidateMasterOrganizationCache,
} from "@/lib/master-data";
import { OrgStatus } from "../../../../../../prisma/generated/master";
import { normalizeModules } from "@/lib/modules";
import { normalizePositiveInteger } from "@/lib/validation";

const ORG_STATUSES = new Set<string>(Object.values(OrgStatus));

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const org = await getCachedOrganizationById(id);
  if (!org) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(org);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, dbUrl, maxBranches, activeModules, status, subscription } = body;
    const nextStatus =
      typeof status === "string" && ORG_STATUSES.has(status) ? (status as OrgStatus) : undefined;

    const org = await masterPrisma.organization.update({
      where: { id },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(dbUrl ? { dbUrl } : {}),
        ...(maxBranches != null
          ? { maxBranches: normalizePositiveInteger(maxBranches, 1) }
          : {}),
        ...(activeModules !== undefined ? { activeModules: normalizeModules(activeModules) } : {}),
        ...(nextStatus
          ? {
              status: nextStatus,
              archivedAt: nextStatus === "ARCHIVED" ? new Date() : null,
            }
          : {}),
        ...(subscription
          ? {
              subscription: {
                upsert: {
                  create: {
                    plan: subscription.plan,
                    expiresAt: new Date(subscription.expiresAt),
                    status: subscription.status ?? "ACTIVE",
                  },
                  update: {
                    plan: subscription.plan,
                    expiresAt: new Date(subscription.expiresAt),
                    status: subscription.status ?? "ACTIVE",
                  },
                },
              },
            }
          : {}),
      },
      include: { subscription: true },
    });
    invalidateMasterOrganizationCache();
    return Response.json(org);
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    // Soft-delete via status change (archive)
    const org = await masterPrisma.organization.update({
      where: { id },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    invalidateMasterOrganizationCache();
    return Response.json(org);
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
