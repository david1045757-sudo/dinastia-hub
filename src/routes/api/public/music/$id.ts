import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/music/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { servePublishedMusic } = await import("@/lib/music.server");
        return servePublishedMusic(params.id, request);
      },
    },
  },
});