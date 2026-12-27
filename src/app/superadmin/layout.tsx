import { cookies } from "next/headers";
import { verifySessionToken, COOKIE_NAME } from "@/lib/auth/session";
import { SuperAdminShell } from "@/components/erp/superadmin-shell";
import { redirect } from "next/navigation";

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  async function signOutAction() {
    "use server";
    const cookieStore = await cookies();
    cookieStore.delete(COOKIE_NAME);
    redirect("/superadmin/login");
  }

  return (
    session ? <SuperAdminShell signOutAction={signOutAction} adminId={session.adminId} name={session.name}>{children}</SuperAdminShell> : children
  );
}
