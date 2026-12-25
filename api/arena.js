// Vercel function that talks to Are.na so the API key never reaches the
// browser. The dev server runs this same file (see vite.config.js).
//
//   GET /api/arena?path=/groups/<group>/contents
//   GET /api/arena?path=/channels/<slug>/contents&page=1&per=100
//
// The key can also read private channels, so this is not an open proxy: it
// only serves the ‡ project channels and the project order from "Layout".
import { CHANNEL_PREFIX, LAYOUT_CHANNEL_SLUG } from "../src/arena/constants.js";

const ARENA_URL = "https://api.are.na/v3";
const MAX_PER = 100;

// Shared by all visitors on Vercel's CDN, which also keeps traffic spikes from
// using up the key's Are.na rate limit.
const CACHE_CONTROL = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";

const PROJECTS_TTL = 60 * 1000;
// Lets a project added moments ago through without waiting out the TTL, while
// limiting how often unknown slugs can trigger a refetch.
const PROJECTS_MIN_AGE = 5 * 1000;

const json = (body, { status = 200, cache = "no-store" } = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": cache } });

async function arena(path, params = {}) {
  const key = process.env.ARENA_API_KEY;
  if (!key) throw new Error("ARENA_API_KEY is not set");

  const url = new URL(`${ARENA_URL}${path}`);
  Object.entries(params).forEach(([name, value]) => {
    if (value != null) url.searchParams.set(name, value);
  });

  const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) {
    const err = new Error(`Are.na responded ${res.status} for ${path}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function fetchProjects(group) {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await arena(`/groups/${encodeURIComponent(group)}/contents`, {
      type: "Channel",
      page,
      per: MAX_PER,
    });
    all.push(...res.data);
    if (!res.meta.has_more_pages) break;
  }
  return all.filter((ch) => ch.title?.startsWith(CHANNEL_PREFIX));
}

let projects = null; // { at, promise }, shared by concurrent requests

function getProjects(group, maxAge = PROJECTS_TTL) {
  if (!projects || Date.now() - projects.at > maxAge) {
    const entry = { at: Date.now(), promise: fetchProjects(group) };
    entry.promise.catch(() => {
      if (projects === entry) projects = null;
    });
    projects = entry;
  }
  return projects.promise;
}

async function isProject(group, slug) {
  const has = (list) => list.some((ch) => ch.slug === slug);
  return (
    has(await getProjects(group)) ||
    has(await getProjects(group, PROJECTS_MIN_AGE))
  );
}

const positiveInt = (value, fallback, max = Infinity) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
};

async function load(searchParams) {
  const group = process.env.VITE_GROUP_SLUG;
  if (!group) throw new Error("VITE_GROUP_SLUG is not set");

  const [, kind, slug] =
    searchParams.get("path")?.match(/^\/(groups|channels)\/([\w-]+)\/contents$/) ?? [];

  if (kind === "groups" && slug === group) {
    // Already every page, so the client never needs to ask for a second one.
    return { data: await getProjects(group, 0), meta: { has_more_pages: false } };
  }

  if (kind !== "channels") return null;

  const isLayout = slug === LAYOUT_CHANNEL_SLUG;
  if (!isLayout && !(await isProject(group, slug))) return null;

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
