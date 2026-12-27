import { withWorkspace } from "@/modules/workspace/context";

export async function GET(request: Request) {
  return withWorkspace(request, async (_context, workspace) => Response.json({ organization: workspace.organization, user: workspace.user, companies: workspace.companies, companyId: workspace.companyId, branchId: workspace.branchId, bookId: workspace.bookId, navigation: workspace.navigation }, { headers: { "Cache-Control": "private, no-store" } }));
}
