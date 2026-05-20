import { NextRequest, NextResponse } from "next/server";
import { verifyTenantToken, TENANT_COOKIE_NAME } from "@/lib/auth/tenant-session";
import { verifySessionToken, COOKIE_NAME as SUPERADMIN_COOKIE } from "@/lib/auth/session";
import { getRequiredPermissionsForRoute } from "@/lib/permissions";

const SUPERADMIN_PATHS = ["/superadmin", "/api/superadmin"];
const TENANT_PUBLIC_PATHS = ["/login", "/api/auth/login", "/tenant/login"];
const SUPERADMIN_PUBLIC_PATHS = ["/superadmin/login", "/api/superadmin/auth/login", "/api/superadmin/setup"];

function getSubdomain(hostname: string): string | null {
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

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostHeader = request.headers.get("host");
  const hostname = hostHeader ? hostHeader.split(":")[0] : request.nextUrl.hostname;

  const querySubdomain = request.nextUrl.searchParams.get("subdomain");
  const subdomain = querySubdomain || getSubdomain(hostname);

  if (SUPERADMIN_PATHS.some((path) => pathname.startsWith(path))) {
    const isPublic = SUPERADMIN_PUBLIC_PATHS.some((path) => pathname.startsWith(path));
    if (isPublic) return NextResponse.next();

    const token = request.cookies.get(SUPERADMIN_COOKIE)?.value;
    if (!token) return NextResponse.redirect(new URL("/superadmin/login", request.url));

    const verified = await verifySessionToken(token);
    if (!verified) return NextResponse.redirect(new URL("/superadmin/login", request.url));

    return NextResponse.next();
  }

  if (!subdomain) {
    if (pathname === "/login" || pathname === "/api/auth/login") {
      return NextResponse.redirect(new URL("/superadmin/login", request.url));
    }
    if (pathname.startsWith("/dashboard") || pathname.startsWith("/api/tenant")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  const orgResponse = await fetch(`${request.nextUrl.origin}/api/internal/organization?subdomain=${subdomain}`, {
    headers: { 'x-internal-secret': process.env.INTERNAL_API_SECRET || 'dev-secret' }
  });

  if (!orgResponse.ok) {
    if (orgResponse.status === 404) return new NextResponse("Organization not found", { status: 404 });
    return new NextResponse("Error fetching organization", { status: orgResponse.status });
  }

  const org = await orgResponse.json();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-organization-id", org.id);
  requestHeaders.set("x-subdomain", subdomain);
  requestHeaders.set("x-active-modules", JSON.stringify(org.activeModules));
  requestHeaders.set("x-max-branches", org.maxBranches.toString());

  if (TENANT_PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const token = request.cookies.get(TENANT_COOKIE_NAME)?.value;
  if (!token) return NextResponse.redirect(new URL("/login", request.url));

  const session = await verifyTenantToken(token);
  if (!session || session.organizationId !== org.id) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // ─── ROBUST SCREEN ACCESS CHECK (NEW) ─────────────────────────────────
  const requiredPerms = getRequiredPermissionsForRoute(pathname);
  
  if (requiredPerms && requiredPerms.length > 0) {
    if (session.roleName !== "Admin") {
      const userPermissions = session.permissions || {};
      
      // User must have all required permissions for this screen
      const hasAccess = requiredPerms.every(perm => userPermissions[perm] === true);
      
      if (!hasAccess) {
        if (pathname.startsWith("/api/")) {
            return new NextResponse(JSON.stringify({ error: "Forbidden - Missing Permissions" }), { status: 403, headers: { 'content-type': 'application/json' } });
        }
        // Redirect unauthorized users to the dashboard root
        return NextResponse.redirect(new URL("/dashboard", request.url)); 
      }
    }
  }
  // ─────────────────────────────────────────────────────────────────────

  requestHeaders.set("x-user-id", session.userId);
  requestHeaders.set("x-branch-id", session.branchId || "");
  requestHeaders.set("x-role-id", session.roleId);
  requestHeaders.set("x-role-name", session.roleName);

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/internal|superadmin/login|api/superadmin/auth/login|api/superadmin/setup|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};