// Serves /llms.txt (see the rewrite in vercel.json), always up to date with Are.na.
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
