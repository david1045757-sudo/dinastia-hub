import type { MtaServerStatus } from "@/lib/mtaApi";

export function homeStatus(server: MtaServerStatus | null) {
  return {
    online: server?.online === true,
    open: Boolean(server?.is_open),
    percentage: server && server.max_players > 0
      ? Math.min((server.players_online / server.max_players) * 100, 100)
      : 0,
  };
}