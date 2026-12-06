import { test, expect } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";

// Live integration tests: run after minting a temporary player session.
const sessionPath = `${homedir()}/.cache/lovable-auth/session.json`;
const run = existsSync(sessionPath) ? test : test.skip;
const base = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

async function request(path, authenticated = false, options = {}) {
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (authenticated) {
    const { session } = JSON.parse(readFileSync(sessionPath, "utf8"));
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return fetch(`${base}/rest/v1/${path}`, { ...options, headers });
}

for (const table of ["profiles", "ranks", "user_ranks"]) {
  test(`Anonymous users cannot list ${table}`, async () => {
    const result = await request(`${table}?select=*`);
    expect([401, 403]).toContain(result.status);
  });
}

run("Players can read their own profile, not unrelated profiles", async () => {
  const { session } = JSON.parse(readFileSync(sessionPath, "utf8"));
  const result = await request("profiles?select=id", true);
  expect(result.status).toBe(200);
  const rows = await result.json();
  expect(rows.map(row => row.id)).toEqual([session.user.id]);
});

run("Players can read only their own rank assignment", async () => {
  const { session } = JSON.parse(readFileSync(sessionPath, "utf8"));
  const result = await request("user_ranks?select=user_id,rank_id", true);
  expect(result.status).toBe(200);
  const rows = await result.json();
  expect(rows.map(row => row.user_id)).toEqual([session.user.id]);
});

run("Players can read only their assigned rank", async () => {
  const assignments = await request("user_ranks?select=rank_id", true);
  const assigned = await assignments.json();
  const result = await request("ranks?select=id,slug", true);
  expect(result.status).toBe(200);
  const rows = await result.json();
  expect(rows.length).toBe(1);
  expect(rows[0].slug).toBe("usuario");
  expect(rows.map(row => row.id)).toEqual(assigned.map(row => row.rank_id));
});

test("Visitors cannot query whether a username is registered", async () => {
  const result = await request("rpc/is_username_available", false, {
    method: "POST", body: JSON.stringify({ _username: "Existing_User" }),
  });
  expect([401, 403, 404]).toContain(result.status);
});

for (const table of ["news", "regulations"]) {
  test(`Visitors can still read published ${table}`, async () => {
    const result = await request(`${table}?select=id&published=is.true`);
    expect(result.status).toBe(200);
    expect(Array.isArray(await result.json())).toBe(true);
  });
}