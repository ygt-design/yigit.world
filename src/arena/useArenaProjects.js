import { useEffect, useState } from "react";
import {
  getProjects,
  useArenaRefresh,
  isThumbnailBlock,
  mediaSrc,
  posterSrc,
  tagsFromContents,
  cleanTitle,
} from "./index.js";

function toLabel({ id, slug, title, contents }) {
  const thumbIdx = contents.findIndex(isThumbnailBlock);
  const thumb = contents[thumbIdx];
  const stackBlock = contents.slice(thumbIdx + 1).find((it) => mediaSrc(it));
  const stackSrc = mediaSrc(stackBlock, { size: "medium" });

  return {
    id,
    slug,
    title: cleanTitle(title),
    image: mediaSrc(thumb, { size: "medium" }),
    poster: posterSrc(thumb, { size: "medium" }),
    backStack: stackSrc
      ? [{ src: stackSrc, poster: posterSrc(stackBlock, { size: "medium" }) }]
      : [],
    tags: tagsFromContents(contents),
  };
}

// Builds the project list the labels render. Shared by ArenaLabels and the
// /test reel. Returns { items, status } where items[] = { id, slug, title,
// image, poster, backStack, tags }.
export default function useArenaProjects() {
  const refreshKey = useArenaRefresh();
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;

    getProjects({ skipCache: refreshKey > 0 })
      .then((projects) => {
        if (cancelled) return;
        setItems(projects.map(toLabel));
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return { items, status };
}
