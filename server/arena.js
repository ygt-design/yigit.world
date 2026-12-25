// Server-side access to Are.na. Holds the API key, so nothing in src/ that
// reaches the browser may import this file.
import { CHANNEL_PREFIX, LAYOUT_CHANNEL_SLUG } from "../src/arena/constants.js";

const ARENA_URL = "https://api.are.na/v3";
export const MAX_PER = 100;

const PROJECTS_TTL = 60 * 1000;

export async function arena(path, params = {}) {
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

async function arenaAll(path, params) {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await arena(path, { ...params, page, per: MAX_PER });
    all.push(...res.data);
    if (!res.meta.has_more_pages) return all;
  }
}

export function groupSlug() {
  const group = process.env.VITE_GROUP_SLUG;
  if (!group) throw new Error("VITE_GROUP_SLUG is not set");
  return group;
}

async function fetchProjectChannels() {
  const channels = await arenaAll(
    `/groups/${encodeURIComponent(groupSlug())}/contents`,
    { type: "Channel" },
  );
  return channels.filter((ch) => ch.title?.startsWith(CHANNEL_PREFIX));
}

let projectChannels = null; // { at, promise }, shared by concurrent requests

/** The ‡ channels in the group: the only ones the site may show. */
export function getProjectChannels(maxAge = PROJECTS_TTL) {
  if (!projectChannels || Date.now() - projectChannels.at > maxAge) {
    const entry = { at: Date.now(), promise: fetchProjectChannels() };
    entry.promise.catch(() => {
      if (projectChannels === entry) projectChannels = null;
    });
    projectChannels = entry;
  }
  return projectChannels.promise;
}

// Are.na shows the highest connection position first.
async function getLayoutOrder() {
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

/** Every project in site order, with its blocks. */
export async function loadProjects() {
  const [channels, order] = await Promise.all([
    getProjectChannels(0),
    getLayoutOrder().catch(() => []),
  ]);
  const index = new Map(order.map((id, i) => [id, i]));
  const position = (ch) => index.get(ch.id) ?? Infinity;

  return Promise.all(
    [...channels]
      .sort((a, b) => (position(a) === position(b) ? 0 : position(a) - position(b)))
      .map(async ({ id, slug, title }) => {
        const contents = await arenaAll(`/channels/${slug}/contents`);
        return {
          id,
          slug,
          title,
          contents: contents.filter((it) => it.type !== "Channel").map(slimBlock),
        };
      }),
  );
}
