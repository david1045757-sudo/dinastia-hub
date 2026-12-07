import { test, expect } from "bun:test";

test("los visitantes no pueden enumerar archivos del almacenamiento musical", async () => {
  const base = process.env["VITE_SUPABASE_URL"];
  const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!base || !key) throw new Error("Missing test connection");
  const response = await fetch(`${base}/storage/v1/object/list/musica`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: "", limit: 100 }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([]);
});