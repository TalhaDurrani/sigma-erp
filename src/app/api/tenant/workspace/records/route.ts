import { z } from "zod";
import { withWorkspace } from "@/modules/workspace/context";
import { workspaceRecords } from "@/modules/workspace/records";

export async function GET(request: Request) {
  return withWorkspace(request, async (context, workspace) => {
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = z.object({ kind: z.enum(["employee", "journal", "expense"]), id: z.string().uuid() }).safeParse(query);
    if (!parsed.success) return Response.json({ error: "Invalid record link" }, { status: 422 });
    const [record] = await workspaceRecords(context, workspace, parsed.data);
    return record ? Response.json(record, { headers: { "Cache-Control": "private, no-store" } }) : Response.json({ error: "Record not found or access denied" }, { status: 404 });
  });
}
