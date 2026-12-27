import { withWorkspace } from "@/modules/workspace/context";
import { workspaceRecords } from "@/modules/workspace/records";

export async function GET(request: Request) {
  return withWorkspace(request, async (context, workspace) => {
    const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (q.length < 2 || q.length > 80) return Response.json({ error: "Search must contain 2–80 characters" }, { status: 422 });
    return Response.json({ results: await workspaceRecords(context, workspace, { query: q }) }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
