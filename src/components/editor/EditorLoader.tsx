"use client";

import dynamic from "next/dynamic";

const EditorRoot = dynamic(() => import("./EditorRoot").then((mod) => mod.EditorRoot), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-background">
      <div className="flex items-center gap-2.5 text-sm text-muted-foreground/70">
        <span className="h-2 w-2 animate-pulse rounded-full bg-primary/100" />
        Loading CarpeShot…
      </div>
    </div>
  ),
});

export function EditorLoader() {
  return <EditorRoot />;
}
