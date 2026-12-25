// Serves /sitemap.xml (see the rewrite in vercel.json), always up to date with Are.na.
import { cacheControl, loadProjects } from "../server/arena.js";
import { sitemapXml } from "../server/describe.js";

export async function GET() {
  try {
    const { projects, complete } = await loadProjects();
    return new Response(sitemapXml(projects), {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": cacheControl(complete, 3600),
      },
    });
  } catch (err) {
    console.error("[api/sitemap]", err.message);
    return new Response("Temporarily unavailable", { status: 503 });
  }
}
