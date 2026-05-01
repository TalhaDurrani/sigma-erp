import { NextRequest, NextResponse } from "next/server";
import { verifyTenantToken, TENANT_COOKIE_NAME } from "@/lib/auth/tenant-session";
import { verifySessionToken, COOKIE_NAME as SUPERADMIN_COOKIE } from "@/lib/auth/session";
import { masterPrisma } from "@/lib/prisma/master";

const SUPERADMIN_PATHS = ["/superadmin", "/api/superadmin"];
const TENANT_PUBLIC_PATHS = ["/login", "/api/auth/login"];
const SUPERADMIN_PUBLIC_PATHS = ["/superadmin/login", "/api/superadmin/auth/login", "/api/superadmin/setup"];

function getSubdomain(hostname: string): string | null {
  // localhost:3000 → no subdomain
  // acme.localhost:3000 → acme
  // acme.sigma-erp.com → acme
  if (hostname.includes("localhost")) {
    const parts = hostname.split(".");
    if (parts.length > 1 && parts[0] !== "www") {
      return parts[0];
    }
    return null;
  }
  const parts = hostname.split(".");
  if (parts.length >= 3 && parts[0] !== "www") {
    return parts[0];
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname, hostname } = request.nextUrl;

  // Handle superadmin routes
  if (SUPERADMIN_PATHS.some((p) => pathname.startsWith(p))) {
    const isPublic = SUPERADMIN_PUBLIC_PATHS.some((p) => pathname.startsWith(p));
    if (isPublic) return NextResponse.next();

    const token = request.cookies.get(SUPERADMIN_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/superadmin/login", request.url));
    }
    const verified = await verifySessionToken(token);
    if (!verified) {
      return NextResponse.redirect(new URL("/superadmin/login", request.url));
    }
    return NextResponse.next();
  }

  // Get subdomain (tenant identifier)
  const subdomain = getSubdomain(hostname);
  
  // No subdomain = probably root domain, serve landing or redirect
  if (!subdomain) {
    // Allow root paths, block tenant-only paths
    if (pathname.startsWith("/dashboard") || pathname.startsWith("/api/tenant")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  // Validate subdomain exists in master DB
  const org = await masterPrisma.organization.findUnique({
    where: { subdomain },
    include: { subscription: true },
  });

  if (!org) {
    return new NextResponse("Organization not found", { status: 404 });
  }

  if (org.status !== "ACTIVE") {
    return new NextResponse(`Organization ${org.status.toLowerCase()}`, { status: 403 });
  }

  // Check subscription expiry
  if (org.subscription && org.subscription.expiresAt < new Date()) {
    return new NextResponse("Subscription expired", { status: 403 });
  }

  // Attach org info to headers for downstream use
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-organization-id", org.id);
  requestHeaders.set("x-subdomain", subdomain);
  requestHeaders.set("x-active-modules", JSON.stringify(org.activeModules));
  requestHeaders.set("x-max-branches", org.maxBranches.toString());

  // Public tenant paths don't need auth
  if (TENANT_PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  // Verify tenant session for protected routes
  const token = request.cookies.get(TENANT_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const session = await verifyTenantToken(token);
  if (!session || session.organizationId !== org.id) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Add user context to headers
  requestHeaders.set("x-user-id", session.userId);
  requestHeaders.set("x-branch-id", session.branchId || "");
  requestHeaders.set("x-role-id", session.roleId);

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
