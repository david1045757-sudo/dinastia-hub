import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

// Public by design: only published music is returned, never caller-supplied paths.
export const getPlayableMusic = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  const { publishedMusic } = await import("./music.server");
  return publishedMusic();
});