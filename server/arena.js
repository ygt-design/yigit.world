// Server-side access to Are.na. Holds the API key, so nothing in src/ that
// reaches the browser may import this file.
import { CHANNEL_PREFIX, LAYOUT_CHANNEL_SLUG } from "../src/arena/constants.js";

const ARENA_URL = "https://api.are.na/v3";
const PER = 100;
const TIMEOUT_MS = 4000;
const ATTEMPTS = 2;

async function arenaOnce(path, params) {
  const key = process.env.ARENA_API_KEY;
  if (!key) throw new Error("ARENA_API_KEY is not set");

  const url = new URL(`${ARENA_URL}${path}`);
  Object.entries(params).forEach(([name, value]) => url.searchParams.set(name, value));

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const err = new Error(`Are.na responded ${res.status} for ${path}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Retries timeouts, network errors and 5xx. Other statuses would only fail
// again, and retrying a 429 would make it worse.
async function arena(path, params) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await arenaOnce(path, params);
    } catch (err) {
      if (attempt >= ATTEMPTS || (err.status && err.status < 500)) throw err;
    }
  }
}

async function arenaAll(path, params) {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await arena(path, { ...params, page, per: PER });
    all.push(...res.data);
    if (!res.meta.has_more_pages) return all;
  }
}

export function groupSlug() {
  const group = process.env.VITE_GROUP_SLUG;
  if (!group) throw new Error("VITE_GROUP_SLUG is not set");
  return group;
}

/** The ‡ channels in the group: the only ones the site may show. */
async function fetchProjectChannels() {
  const channels = await arenaAll(
    `/groups/${encodeURIComponent(groupSlug())}/contents`,
    { type: "Channel" },
  );
  return channels.filter((ch) => ch.title?.startsWith(CHANNEL_PREFIX));
}

// Are.na shows the highest connection position first.
async function fetchLayoutOrder() {
  const contents = await arenaAll(`/channels/${LAYOUT_CHANNEL_SLUG}/contents`);
  return contents
    .filter((item) => item.type === "Channel")
    .sort((a, b) => (b.connection?.position ?? 0) - (a.connection?.position ?? 0))
    .map((item) => item.id);
}

const rendition = (r) => (r?.src ? { src: r.src } : undefined);

// Only what the site reads, which keeps the response small.
const slimBlock = ({ id, type, title, description, content, content_html, image, attachment }) => ({
  id,
  type,
  title,
  description: description ?? undefined,
  content: content ?? undefined,
  content_html: content_html ?? undefined,
  image: image
    ? {
        src: image.src,
        small: rendition(image.small),
        medium: rendition(image.medium),
        large: rendition(image.large),
      }
    : undefined,
  attachment: attachment?.url ? { url: attachment.url } : undefined,
});

async function fetchProjects() {
  let complete = true;
  const missing = (what) => (err) => {
    complete = false;
    console.error(`[arena] ${what}:`, err.message);
    return null;
  };

  const [channels, order] = await Promise.all([
    fetchProjectChannels(),
    fetchLayoutOrder().catch(missing("project order")),
  ]);
  const index = new Map((order ?? []).map((id, i) => [id, i]));
  const position = (ch) => index.get(ch.id) ?? channels.length;

  const projects = await Promise.all(
    [...channels]
      .sort((a, b) => position(a) - position(b))
      .map(async ({ id, slug, title }) => {
        const contents = await arenaAll(`/channels/${slug}/contents`).catch(
          missing(slug),
        );
        return (
          contents && {
            id,
            slug,
            title,
            contents: contents.filter((it) => it.type !== "Channel").map(slimBlock),
          }
        );
      }),
  );
  return { projects: projects.filter(Boolean), complete };
}

// Every request is answered from this one copy, so no URL can make the server
// ask Are.na more often than this, whatever it does to the CDN's cache.
const FRESH_MS = 60 * 1000;
const RETRY_MS = 15 * 1000; // after a load that failed or came back incomplete

let current = null; // { until, promise }, shared by concurrent requests
let lastGood = null;

async function refresh() {
  try {
    const result = await fetchProjects();
    if (result.complete) lastGood = result;
    return lastGood ?? result;
  } catch (err) {
    console.error("[arena] projects:", err.message);
    if (lastGood) return lastGood;
    throw err;
  }
}

/**
 * Every project in site order, with its blocks: { projects, complete }.
 *
 * If Are.na has trouble this returns the last complete copy. Only a server
 * that has never had one returns `complete: false` (a project or the site
 * order is missing), and that must not be cached for other visitors.
 */
export function loadProjects() {
  if (!current || Date.now() > current.until) {
    const entry = { until: Infinity, promise: refresh() };
    const settle = (ms) => {
      entry.until = Date.now() + ms;
    };
    entry.promise.then(
      ({ complete }) => settle(complete ? FRESH_MS : RETRY_MS),
      () => settle(RETRY_MS),
    );
    current = entry;
  }
  return current.promise;
}

/**
 * Cache-Control for a response built from loadProjects(). Vercel's CDN shares
 * it between visitors: after `seconds` a visit still gets the saved copy
 * instantly while a fresh one is fetched for the next visit, and the saved copy
 * stays in use for up to a week if the fresh one fails.
 */
export const cacheControl = (complete, seconds) =>
  complete
    ? `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=86400, stale-if-error=604800`
    : "no-store";
