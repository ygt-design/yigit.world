// Vercel function that talks to Are.na so the API key never reaches the
// browser. The dev server runs this same file (see vite.config.js).
//
//   GET /api/arena?path=/projects                 everything the site shows
//   GET /api/arena?path=/groups/<group>/contents
//   GET /api/arena?path=/channels/<slug>/contents&page=1&per=100
//
// The key can also read private channels, so this is not an open proxy: it
// only serves the ‡ project channels and the project order from "Layout".
import { LAYOUT_CHANNEL_SLUG } from "../src/arena/constants.js";
import {
  arena,
  getProjectChannels,
  groupSlug,
  loadProjects,
  MAX_PER,
} from "../server/arena.js";

// Shared by all visitors on Vercel's CDN. After a minute a visit still gets the
// saved copy instantly while a fresh one is fetched for the next visit.
const CACHE_CONTROL = "public, max-age=0, s-maxage=60, stale-while-revalidate=86400";

// Lets a project added moments ago through without waiting out the shared
// list's TTL, while limiting how often unknown slugs can trigger a refetch.
const PROJECTS_MIN_AGE = 5 * 1000;

const json = (body, { status = 200, cache = "no-store" } = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": cache } });

async function isProject(slug) {
  const has = (list) => list.some((ch) => ch.slug === slug);
  return (
    has(await getProjectChannels()) ||
    has(await getProjectChannels(PROJECTS_MIN_AGE))
  );
}

const positiveInt = (value, fallback, max = Infinity) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
};

async function load(searchParams) {
  const path = searchParams.get("path") ?? "";
  if (path === "/projects") return { data: await loadProjects() };

  const [, kind, slug] =
    path.match(/^\/(groups|channels)\/([\w-]+)\/contents$/) ?? [];

  if (kind === "groups" && slug === groupSlug()) {
    // Already every page, so the client never needs to ask for a second one.
    return { data: await getProjectChannels(0), meta: { has_more_pages: false } };
  }

  if (kind !== "channels") return null;

  const isLayout = slug === LAYOUT_CHANNEL_SLUG;
  if (!isLayout && !(await isProject(slug))) return null;

  const contents = await arena(`/channels/${slug}/contents`, {
    page: positiveInt(searchParams.get("page"), 1),
    per: positiveInt(searchParams.get("per"), 24, MAX_PER),
    sort: searchParams.get("sort"),
  });
  if (!isLayout) return contents;

  // Layout is private: expose the order and nothing else about it.
  return {
    data: contents.data
      .filter((item) => item.type === "Channel")
      .map(({ id, type, connection }) => ({
        id,
        type,
        connection: { position: connection?.position },
      })),
    meta: { has_more_pages: contents.meta.has_more_pages },
  };
}

export async function GET(request) {
  try {
    const body = await load(new URL(request.url, "http://localhost").searchParams);
    return body
      ? json(body, { cache: CACHE_CONTROL })
      : json({ error: "Not found" }, { status: 404 });
  } catch (err) {
    console.error("[api/arena]", err.message);
    // Pass rate limiting through; everything else is our problem, not the visitor's.
    const status = err.status === 429 ? 429 : 502;
    return json({ error: "Couldn’t reach Are.na" }, { status });
  }
}
