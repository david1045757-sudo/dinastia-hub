import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

// Live regression: provision a temporary session and the named presence fixture.
// Run with PRESENCE_ACCESS_ROLE=usuario, soporte, moderador, or dueno.
const fixture = "c8cbbf54-cdc5-49ef-a555-5810fc275c2a";
const role = process.env["PRESENCE_ACCESS_ROLE"];
const base = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

async function readPresence(authenticated) {
  if (!base || !key) throw new Error("Missing test connection configuration");
  const headers = { apikey: key };
  if (authenticated) {
    const { session } = JSON.parse(readFileSync(`${homedir()}/.cache/lovable-auth/session.json`, "utf8"));
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return fetch(`${base}/rest/v1/mta_presence?select=id&id=eq.${fixture}`, { headers });
}

test("Anonymous visitors cannot read player presence", async () => {
  const response = await readPresence(false);
  if (response.status === 200) {
    expect(await response.json()).toEqual([]);
  } else {
    expect([401, 403]).toContain(response.status);
  }
});

test(`Presence access respects the ${role} role`, async () => {
  expect(["usuario", "soporte", "moderador", "dueno"]).toContain(role);
  const response = await readPresence(true);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(role === "usuario" ? [] : [{ id: fixture }]);
});