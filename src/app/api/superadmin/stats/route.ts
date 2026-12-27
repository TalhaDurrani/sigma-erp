import { getCachedDashboardStats } from "@/lib/master-data";

export async function GET() {
  try {
    return Response.json(await getCachedDashboardStats());
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
