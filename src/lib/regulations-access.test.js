import { beforeAll, afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

// Live integration checks; use a temporary session with news.manage.
const sessionPath = `${homedir()}/.cache/lovable-auth/session.json`;
const base = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const fixtureIds = [];
let draftId;
let publishedId;

async function request(path, authenticated = false, options = {}) {
  const headers = { apikey: key, "Content-Type": "application/json", Prefer: "return=representation" };
  if (authenticated) {
    const { session } = JSON.parse(readFileSync(sessionPath, "utf8"));
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return fetch(`${base}/rest/v1/${path}`, { ...options, headers });
}

describe.skipIf(!existsSync(sessionPath) || !base || !key || process.env.REGULATIONS_TEST_PLAYER === "1")("Regulation access with a temporary content manager", () => {
  beforeAll(async () => {
    for (const published of [false, true]) {
      const response = await request("regulations", true, {
        method: "POST", body: JSON.stringify({ category: "general", title: `Prueba temporal ${crypto.randomUUID()}`, body: "Contenido temporal de verificación", published }),
      });
      expect(response.status).toBe(201);
      const [row] = await response.json();
      expect(typeof row?.id).toBe("string");
      fixtureIds.push(row.id);
      if (published) publishedId = row.id;
      else draftId = row.id;
    }
  });

  afterAll(async () => {
    for (const id of fixtureIds) {
      const response = await request(`regulations?id=eq.${id}`, true, { method: "DELETE" });
      expect(response.status).toBe(200);
    }
  });

  test("Public readers cannot see draft rules", async () => {
    const response = await request(`regulations?id=eq.${draftId}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  test("Public readers can see published rules", async () => {
    const response = await request(`regulations?id=eq.${publishedId}`);
    expect(response.status).toBe(200);
    const rows = await response.json();
    expect(rows.map(row => row.id)).toEqual([publishedId]);
    expect(rows[0]?.published).toBe(true);
  });

  test("Existing content managers can read and edit drafts", async () => {
    const response = await request(`regulations?id=eq.${draftId}`, true, { method: "PATCH", body: JSON.stringify({ title: "Borrador temporal editado" }) });
    expect(response.status).toBe(200);
    const rows = await response.json();
    expect(rows[0]?.title).toBe("Borrador temporal editado");
    expect(rows[0]?.published).toBe(false);
  });

  test("Anonymous visitors cannot create rules", async () => {
    const response = await request("regulations", false, { method: "POST", body: JSON.stringify({ category: "general", title: "No debe guardarse", body: "No autorizado" }) });
    expect([401, 403]).toContain(response.status);
  });
});

describe.skipIf(!existsSync(sessionPath) || !base || !key || process.env.REGULATIONS_TEST_PLAYER !== "1")("Regulation access with a temporary player", () => {
  test("Players without content management permission cannot create rules", async () => {
    const response = await request("regulations", true, { method: "POST", body: JSON.stringify({ category: "general", title: "No debe guardarse", body: "No autorizado" }) });
    expect(response.status).toBe(403);
  });
});