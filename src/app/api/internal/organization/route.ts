import { NextRequest, NextResponse } from "next/server";
import { getCachedOrganizationBySubdomain } from "@/lib/master-data";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const subdomain = searchParams.get("subdomain");
  const secret = request.headers.get("x-internal-secret");

  // Simple secret validation
  if (secret !== (process.env.INTERNAL_API_SECRET || "dev-secret")) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (!subdomain) {
    return new NextResponse("Missing subdomain", { status: 400 });
  }

  const org = await getCachedOrganizationBySubdomain(subdomain);

  if (!org) {
    return new NextResponse("Organization not found", { status: 404 });
  }

  if (org.status !== "ACTIVE") {
    return new NextResponse(`Organization ${org.status.toLowerCase()}`, { status: 403 });
  }

  if (org.provisionStatus !== "READY") {
    return new NextResponse("Organization is not ready", { status: 503 });
  }

  if (org.subscription && new Date(org.subscription.expiresAt) < new Date()) {
    return new NextResponse("Subscription expired", { status: 403 });
  }

  return NextResponse.json({
    id: org.id,
    subdomain: org.subdomain,
    activeModules: org.activeModules,
    maxBranches: org.maxBranches,
  });
}
