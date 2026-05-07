import { headers } from "next/headers";
import { masterPrisma } from "./prisma/master";

export async function getOrgContext() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const roleName = headersList.get("x-role-name");
  if (!orgId) return null;

  const org = await masterPrisma.organization.findUnique({
    where: { id: orgId },
  });

  if (!org) return null;
  return { orgId, org, roleName };
}
