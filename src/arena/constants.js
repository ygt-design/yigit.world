// Shared by the browser code and the /api/arena function, so what the site
// asks for and what the function allows can't drift apart. Keep this file
// free of browser- or Vite-only code.

// Group channels whose title starts with this are the site's projects.
export const CHANNEL_PREFIX = "‡";

// Private channel holding connections to the project channels in the order
// they should appear on the site.
export const LAYOUT_CHANNEL_SLUG = "layout-it08wro-e2k";

export const cleanTitle = (title) =>
  (title ?? "")
    .replace(new RegExp(`^${CHANNEL_PREFIX}\\s*`), "")
    .trim();
