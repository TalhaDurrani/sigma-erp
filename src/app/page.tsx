import { headers } from "next/headers";
import { redirect } from "next/navigation";

function extractSubdomain(host?: string | null): string | null {
  if (!host) return null;
  const hostname = host.split(":")[0];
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

export default async function Home() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const host = headersList.get("host");
  const subdomain = extractSubdomain(host);

  // If organization context exists or we are on a tenant host, redirect to tenant login
  if (orgId || subdomain) {
    redirect("/login");
  }

  // Otherwise redirect to superadmin login
  redirect("/superadmin/login");
}
