// Turns the Are.na projects into the text versions of the site that search
// engines and AI agents read.
import {
  ARENA_URL,
  BIO,
  EMAIL,
  FULL_NAME,
  INSTAGRAM_URL,
  NAME,
  SITE_URL,
} from "../src/content.js";
import {
  infoBlocksFromContents,
  isThumbnailBlock,
  tagsFromContents,
} from "../src/arena/channelBlocks.js";
import { cleanTitle } from "../src/arena/constants.js";
import { projectSlug } from "../src/arena/projectSlug.js";

const plainText = (block) =>
  typeof block.content === "string"
    ? block.content
    : (block.content?.plain ?? block.content?.markdown ?? block.description ?? "");

const bio = [`${NAME} ${BIO[0]}`, ...BIO.slice(1)];

const describe = (projects) =>
  projects.map((project) => {
    const title = cleanTitle(project.title);
    return {
      title,
      url: `${SITE_URL}/?project=${encodeURIComponent(projectSlug({ ...project, title }))}`,
      tags: tagsFromContents(project.contents),
      text: infoBlocksFromContents(project.contents)
        .map((block) => plainText(block).trim())
        .filter(Boolean),
      image: project.contents.find(isThumbnailBlock)?.image?.medium?.src,
    };
  });

const mdLinkText = (s) => s.replace(/([\\[\]])/g, "\\$1");

/** https://llmstxt.org */
export function llmsTxt(projects) {
  const list = describe(projects);
  return `# ${FULL_NAME}

> Portfolio of ${FULL_NAME}, a graphic designer and programmer based in Toronto.

${bio.join("\n\n")}

Every project below has its own link. The site is one page: opening a link shows that project in a panel with its images and videos.

## Projects

${list
  .map(({ title, url, tags }) => `- [${mdLinkText(title)}](${url})${tags.length ? `: ${tags.join(", ")}` : ""}`)
  .join("\n")}

## Contact

- [Email](mailto:${EMAIL}): ${EMAIL}
- [Instagram](${INSTAGRAM_URL}): @yigit.world
- [Are.na](${ARENA_URL}): @yigit-toprak

## Project descriptions

${list
  .filter(({ text }) => text.length)
  .map(({ title, text }) => `### ${title}\n\n${text.join("\n\n")}`)
  .join("\n\n")}
`;
}

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function sitemapXml(projects) {
  const urls = [`${SITE_URL}/`, ...describe(projects).map(({ url }) => url)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join("\n")}
</urlset>
`;
}

/** The page's content as plain HTML, for readers that don't run JavaScript. */
export function contentHtml(projects) {
  const p = (s) => `<p>${escapeHtml(s)}</p>`;
  return `<main>
<h1>${FULL_NAME}</h1>
${bio.map(p).join("\n")}
<h2>Projects</h2>
${describe(projects)
  .map(
    ({ title, url, tags, text }) =>
      `<article><h3><a href="${escapeHtml(url)}">${escapeHtml(title)}</a></h3>${
        tags.length ? p(tags.join(", ")) : ""
      }${text.map(p).join("")}</article>`,
  )
  .join("\n")}
<h2>Contact</h2>
<ul>
<li><a href="mailto:${EMAIL}">${EMAIL}</a></li>
<li><a href="${INSTAGRAM_URL}">Instagram</a></li>
<li><a href="${ARENA_URL}">Are.na</a></li>
</ul>
</main>`;
}

export function structuredData(projects) {
  const person = {
    "@type": "Person",
    "@id": `${SITE_URL}/#person`,
    name: FULL_NAME,
    url: SITE_URL,
    email: EMAIL,
    jobTitle: ["Graphic designer", "Programmer"],
    description: bio.join(" "),
    address: { "@type": "PostalAddress", addressLocality: "Toronto", addressCountry: "CA" },
    sameAs: [INSTAGRAM_URL, ARENA_URL],
  };
  return {
    "@context": "https://schema.org",
    "@graph": [
      person,
      { "@type": "WebSite", url: SITE_URL, name: FULL_NAME, author: { "@id": person["@id"] } },
      ...describe(projects).map(({ title, url, tags, text, image }) => ({
        "@type": "CreativeWork",
        name: title,
        url,
        creator: { "@id": person["@id"] },
        ...(tags.length && { keywords: tags }),
        ...(text.length && { description: text.join(" ") }),
        ...(image && { image }),
      })),
    ],
  };
}
