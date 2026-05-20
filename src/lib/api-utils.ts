import { headers } from "next/headers";
import { masterPrisma } from "@/lib/prisma/master";

export async function getOrgContext() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const roleName = headersList.get("x-role-name");
  // Grabbing branchId from headers is useful if users switch branches contextually
  const branchId = headersList.get("x-branch-id"); 

  if (!orgId) return null;

  const org = await masterPrisma.organization.findUnique({ where: { id: orgId } });
  if (!org) return null;

  return { orgId, org, roleName, branchId };
}