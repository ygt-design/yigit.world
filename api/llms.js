// Backup for /llms.txt: normally the file saved at build time is served (see
// llmsFile in server/vitePlugins.js), and this only runs if it is missing.
import { cacheControl, loadProjects } from "../server/arena.js";
import { llmsTxt } from "../server/describe.js";

export async function GET() {
  try {
    const { projects, complete } = await loadProjects();
    return new Response(llmsTxt(projects), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": cacheControl(complete, 3600),
      },
    });
  } catch (err) {
    console.error("[api/llms]", err.message);
    return new Response("Temporarily unavailable", { status: 503 });
  }
}
