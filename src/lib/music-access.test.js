import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

// Run only with the temporary verification account's session.
const role = process.env["MUSIC_ACCESS_ROLE"];
const live = role ? test : test.skip;
async function api(path, method = "GET", body, authenticated = true) {
  const base = process.env["VITE_SUPABASE_URL"];
  const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!base || !key) throw new Error("Missing test connection");
  const headers = { apikey: key, "Content-Type": "application/json", Prefer: "return=representation" };
  if (authenticated) {
    const { session } = JSON.parse(readFileSync(`${homedir()}/.cache/lovable-auth/session.json`, "utf8"));
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return fetch(`${base}/rest/v1/${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
}

live("backend: solo Administrador y Dueño gestionan canciones", async () => {
  const response = await api("rpc/can_manage_music", "POST", {});
  expect(response.status).toBe(200);
  expect(await response.json()).toBe(["administrador", "dueno"].includes(role));
  if (!["administrador", "dueno"].includes(role)) {
    const denied = await api("music_tracks", "POST", { slot: 5, name: "Verificación", path: `${crypto.randomUUID()}.mp3` });
    expect(denied.status).toBe(403);
    const visible = await (await api("music_tracks?select=id&ready=eq.true")).json();
    const track = visible[0];
    if (!track) throw new Error("Missing original track for permission check");
    const removed = await api(`music_tracks?id=eq.${track.id}`, "DELETE");
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual([]);
    const retained = await (await api(`music_tracks?select=id&id=eq.${track.id}`)).json();
    expect(retained).toEqual([{ id: track.id }]);
  }
});
live("backend: visitantes no pueden añadir canciones", async () => {
  const response = await api("music_tracks", "POST", { slot: 5, name: "Verificación", path: `${crypto.randomUUID()}.mp3` }, false);
  expect([401,403]).toContain(response.status);
});
const adminTest = ["administrador", "dueno"].includes(role) ? test : test.skip;
adminTest("backend: máximo cinco, incluso con reservas concurrentes", async () => {
  const ids = [];
  try {
    const rows = await (await api("music_tracks?select=slot")).json();
    for (let slot = 1; slot <= 5; slot++) {
      if (rows.some(row => row.slot === slot)) continue;
      const attempts = await Promise.all([1,2].map(() => api("music_tracks", "POST", { slot, name: "Verificación", path: `${crypto.randomUUID()}.mp3` })));
      expect(attempts.map(a => a.status).sort()).toEqual([201,409]);
      for (const response of attempts) if (response.status === 201) {
        const [row] = await response.json();
        if (!row) throw new Error("Missing inserted reservation");
        ids.push(row.id);
      }
    }
    expect((await (await api("music_tracks?select=slot")).json()).length).toBe(5);
    const sixth = await api("music_tracks", "POST", { slot: 6, name: "Sexta", path: `${crypto.randomUUID()}.mp3` });
    expect(sixth.status).toBe(400);
    expect((await sixth.json()).code).toBe("23514");
  } finally {
    for (const id of ids) expect((await api(`music_tracks?id=eq.${id}`, "DELETE")).status).toBe(200);
  }
});
adminTest("backend: no se publica una canción sin archivo MP3", async () => {
  const response = await api("music_tracks", "POST", { slot: 5, name: "Verificación", path: `${crypto.randomUUID()}.mp3` });
  const [row] = await response.json();
  if (!row) throw new Error("Missing reservation");
  try {
    const publish = await api(`music_tracks?id=eq.${row.id}`, "PATCH", { ready: true });
    expect(publish.status).toBe(400);
  } finally { expect((await api(`music_tracks?id=eq.${row.id}`, "DELETE")).status).toBe(200); }
});