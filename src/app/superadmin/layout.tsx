import { cookies } from "next/headers";
import { verifySessionToken, COOKIE_NAME } from "@/lib/auth/session";
import SuperAdminSidebar from "./SuperAdminSidebar.client";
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
    <div className="flex min-h-screen">
      {session && <SuperAdminSidebar signOutAction={signOutAction} />}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-8">
          <div className="w-full">{children}</div>
        </div>
      </main>
    </div>
  );
}
