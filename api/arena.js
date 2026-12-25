// Vercel function that talks to Are.na so the API key never reaches the
// browser. The dev server runs this same file (see vite.config.js).
//
//   GET /api/arena?path=/projects                 everything the site shows
//   GET /api/arena?path=/groups/<group>/contents  the project list
//   GET /api/arena?path=/channels/<slug>/contents one project's blocks
//
// The key can also read private channels, so this is not an open proxy: every
// answer comes from the same copy of the ‡ projects (see server/arena.js).
import { cacheControl, groupSlug, loadProjects } from "../server/arena.js";

const json = (body, { status = 200, cache = "no-store" } = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": cache } });

function pick(path, projects) {
  if (path === "/projects") return { data: projects };

  const [, kind, slug] =
    path.match(/^\/(groups|channels)\/([\w-]+)\/contents$/) ?? [];
  // Always the whole list, so the client never needs to ask for a second page.
  const page = (data) => ({ data, meta: { has_more_pages: false } });

  if (kind === "groups" && slug === groupSlug()) {
    return page(projects.map(({ id, slug, title }) => ({ id, type: "Channel", slug, title })));
  }
  const project = kind === "channels" && projects.find((p) => p.slug === slug);
  return project ? page(project.contents) : null;
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url, "http://localhost");
    const { projects, complete } = await loadProjects();
    const body = pick(searchParams.get("path") ?? "", projects);
    return body
      ? json(body, { cache: cacheControl(complete, 60) })
      : json({ error: "Not found" }, { status: 404 });
  } catch (err) {
    console.error("[api/arena]", err.message);
    // Pass rate limiting through; everything else is our problem, not the visitor's.
    const status = err.status === 429 ? 429 : 502;
    return json({ error: "Couldn’t reach Are.na" }, { status });
  }
}
