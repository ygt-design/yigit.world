// Serves /llms.txt (see the rewrite in vercel.json), always up to date with Are.na.
import { loadProjects } from "../server/arena.js";
import { llmsTxt } from "../server/describe.js";

export async function GET() {
  try {
    return new Response(llmsTxt(await loadProjects()), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    console.error("[api/llms]", err.message);
    return new Response("Temporarily unavailable", { status: 503 });
  }
}
