// Serves /sitemap.xml (see the rewrite in vercel.json), always up to date with Are.na.
import { loadProjects } from "../server/arena.js";
import { sitemapXml } from "../server/describe.js";

export async function GET() {
  try {
    return new Response(sitemapXml(await loadProjects()), {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    console.error("[api/sitemap]", err.message);
    return new Response("Temporarily unavailable", { status: 503 });
  }
}
