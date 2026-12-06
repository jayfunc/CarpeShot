"use client";

import { useEffect, useState } from "react";

const cache = new Map<string, HTMLImageElement>();

function fromCache(src: string): HTMLImageElement | null {
  const cached = cache.get(src);
  return cached && cached.complete ? cached : null;
}

export function useImage(src: string | undefined): HTMLImageElement | null {
  const [entry, setEntry] = useState<{ src: string; image: HTMLImageElement | null }>(() => {
    if (!src) return { src: "", image: null };
    return { src, image: fromCache(src) };
  });

  const key = src ?? "";
  if (entry.src !== key) {
    setEntry({ src: key, image: src ? fromCache(src) : null });
  } else if (src && !entry.image) {
    const cached = fromCache(src);
    if (cached) setEntry({ src, image: cached });
  }

  useEffect(() => {
    if (!src || fromCache(src)) return;
    let alive = true;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cache.set(src, img);
      if (alive) setEntry({ src, image: img });
    };
    img.src = src;
    return () => {
      alive = false;
      img.onload = null;
    };
  }, [src]);

  return entry.src === key ? entry.image : null;
}
