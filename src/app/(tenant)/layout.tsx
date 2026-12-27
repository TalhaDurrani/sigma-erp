import { TenantShell } from "@/components/erp/tenant-shell";

interface TenantLayoutProps {
  children: React.ReactNode;
}

export default async function TenantLayout({ children }: TenantLayoutProps) {
  return (
    <TenantShell>{children}</TenantShell>
  );
}
