import { headers } from "next/headers";
import { notFound } from "next/navigation";

interface TenantLayoutProps {
  children: React.ReactNode;
}

export default async function TenantLayout({ children }: TenantLayoutProps) {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  
  // If no org context, this isn't a tenant subdomain
  if (!orgId && process.env.NODE_ENV === "production") {
    notFound();
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {children}
    </div>
  );
}
