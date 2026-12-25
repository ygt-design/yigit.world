// Vite plugins that connect the site to its server code.
import { Readable } from "node:stream";
import { loadProjects } from "./arena.js";
import { contentHtml, structuredData } from "./describe.js";

/** Runs the Vercel functions in the dev and preview servers. */
export function vercelFunctions(routes) {
  const mount = (server) => {
    Object.entries(routes).forEach(([path, handler]) => {
      server.middlewares.use(path, async (req, res) => {
        const response = await handler(
          new Request(new URL(req.originalUrl, "http://localhost")),
        );
        res.writeHead(response.status, Object.fromEntries(response.headers));
        Readable.fromWeb(response.body).pipe(res);
      });
    });
  };
  return {
    name: "vercel-functions",
    configureServer: mount,
    configurePreviewServer: mount,
  };
}

// Out of sight but still readable by anything that parses the HTML. React
// replaces it as soon as it starts; without JavaScript it is the page.
const FALLBACK_STYLE =
  "#fallback{position:fixed;inset:0;overflow:hidden;opacity:0;pointer-events:none}";
const NO_SCRIPT_STYLE =
  "#fallback{position:static;opacity:1;pointer-events:auto;padding:20px;font-family:serif}";

/**
 * Finishes index.html at build time: starts the fonts downloading right away,
 * inlines the small stylesheet, and adds the site's content as plain HTML and
 * structured data for readers that don't run JavaScript.
 */
export function finishHtml() {
  return {
    name: "finish-html",
    apply: "build",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      async handler(html, { bundle }) {
        const files = Object.values(bundle);
        const tags = files
          .filter((f) => f.fileName.endsWith(".woff2"))
          .map((f) => ({
            tag: "link",
            attrs: {
              rel: "preload",
              as: "font",
              type: "font/woff2",
              href: `/${f.fileName}`,
              crossorigin: true,
            },
            injectTo: "head-prepend",
          }));

        const css = files.find((f) => f.fileName.endsWith(".css"));
        if (css) {
          html = html.replace(
            new RegExp(`\\s*<link rel="stylesheet"[^>]*${css.fileName}[^>]*>`),
            () => `\n  <style>${css.source}</style>`,
          );
        }

        try {
          const { projects, complete } = await loadProjects();
          if (!complete) this.warn("Are.na was only partly reachable; the plain HTML content is incomplete.");
          html = html.replace(
            '<div id="root"></div>',
            () => `<div id="root"><div id="fallback">${contentHtml(projects)}</div></div>`,
          );
          tags.push(
            { tag: "style", children: FALLBACK_STYLE, injectTo: "head" },
            {
              tag: "noscript",
              children: `<style>${NO_SCRIPT_STYLE}</style>`,
              injectTo: "head",
            },
            {
              tag: "script",
              attrs: { type: "application/ld+json" },
              children: JSON.stringify(structuredData(projects)).replace(/</g, "\\u003c"),
              injectTo: "head",
            },
          );
        } catch (err) {
          // The site itself doesn't need this, so never fail a deploy over it.
          this.warn(`Built without the plain HTML content: ${err.message}`);
        }
        return { html, tags };
      },
    },
  };
}
