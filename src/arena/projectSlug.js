// Readable URL slug from a project title (strip the ‡ marker + punctuation),
// falling back to the Are.na channel slug. Also used by the server code.
export const projectSlug = (project) => {
  if (!project) return "";
  const fromTitle = project.title
    ?.toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return fromTitle || project.slug || "";
};
