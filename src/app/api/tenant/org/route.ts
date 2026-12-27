import { headers } from "next/headers";
import { getCachedOrganizationById } from "@/lib/master-data";

export async function GET() {
  try {
    const headersList = await headers();
    const orgId = headersList.get("x-organization-id");
    
    if (!orgId) {
      return Response.json({ error: "No organization context" }, { status: 400 });
    }

    const org = await getCachedOrganizationById(orgId);

    if (!org) {
      return Response.json({ error: "Organization not found" }, { status: 404 });
    }

    return Response.json({
      org: {
        id: org.id,
        name: org.name,
        subdomain: org.subdomain,
        activeModules: org.activeModules as string[],
        maxBranches: org.maxBranches,
        subscription: org.subscription,
      },
    });
  } catch (err) {
    console.error("Error fetching org:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
