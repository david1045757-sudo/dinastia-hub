import { beforeAll, afterAll, test, expect } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { publishedMusic, servePublishedMusic } from "./music.server";

// All writes target only accounts, ranks, tickets and audio created by this suite.
const suffix = crypto.randomUUID();
const users = {};
const clients = {};
const ranks = {};
const ticketIds = [];
const trackIds = [];
const paths = [];
const customRankIds = [];

async function checked(result) {
  if (result.error) throw result.error;
  return result.data;
}

beforeAll(async () => {
  for (const slug of ["soporte", "moderador", "dueno"]) {
    ranks[slug] = (await checked(await admin.from("ranks").select("id").eq("slug", slug).single())).id;
  }
  for (const key of ["support", "closer", "manager"]) {
    const password = crypto.randomUUID();
    const email = `selected-${key}-${suffix}@example.com`;
    const created = await checked(await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { username: `Test_${key}_${suffix.slice(0, 6)}` },
    }));
    users[key] = created.user.id;
    const client = createClient(process.env.SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await checked(await client.auth.signInWithPassword({ email, password }));
    clients[key] = client;
  }
  await checked(await admin.from("user_ranks").upsert([
    { user_id: users.support, rank_id: ranks.soporte },
    { user_id: users.closer, rank_id: ranks.moderador },
  ], { onConflict: "user_id" }));
  const manager = await checked(await admin.from("ranks").insert({
    slug: `selected_manager_${suffix}`, name: "Gestor temporal", is_staff: false,
    permissions: ["admin.ranks"],
  }).select("id").single());
  ranks.manager = manager.id;
  customRankIds.push(manager.id);
  await checked(await admin.from("user_ranks").upsert({ user_id: users.manager, rank_id: manager.id }, { onConflict: "user_id" }));
});

afterAll(async () => {
  if (paths.length) await checked(await admin.storage.from("musica").remove(paths));
  if (trackIds.length) await checked(await admin.from("music_tracks").delete().in("id", trackIds));
  if (ticketIds.length) await checked(await admin.from("tickets").delete().in("id", ticketIds));
  const ids = Object.values(users);
  if (ids.length) await checked(await admin.from("logs").delete().in("actor_id", ids));
  for (const id of ids) await checked(await admin.auth.admin.deleteUser(id));
  if (customRankIds.length) await checked(await admin.from("ranks").delete().in("id", customRankIds));
});

test("staff sin permiso de cierre no puede cerrar ni falsear datos de cierre; reclamar sigue permitido", async () => {
  const ticket = await checked(await admin.from("tickets").insert({
    user_id: users.manager, subject: "Prueba aislada de estado", mta_identity: "Prueba_Seguridad 1",
  }).select("id").single());
  ticketIds.push(ticket.id);
  const denied = await clients.support.from("tickets").update({ status: "cerrado" }).eq("id", ticket.id);
  expect(denied.error).not.toBeNull();
  const metadata = await clients.support.from("tickets").update({ closed_by: users.support, closed_at: new Date().toISOString() }).eq("id", ticket.id);
  expect(metadata.error).not.toBeNull();
  const claim = await clients.support.from("tickets").update({ claimed_by: users.support, status: "en_proceso" }).eq("id", ticket.id).select("status").single();
  expect(claim.error).toBeNull();
  expect(claim.data.status).toBe("en_proceso");
  const closed = await clients.closer.from("tickets").update({ status: "cerrado", closed_by: users.support, closed_at: "2000-01-01T00:00:00Z" }).eq("id", ticket.id).select("status,closed_by,closed_at").single();
  expect(closed.error).toBeNull();
  expect(closed.data.status).toBe("cerrado");
  expect(closed.data.closed_by).toBe(users.closer);
  expect(new Date(closed.data.closed_at).getFullYear()).not.toBe(2000);
  const reopen = await clients.support.from("tickets").update({ status: "abierto" }).eq("id", ticket.id);
  expect(reopen.error).not.toBeNull();
  const authorized = await clients.closer.from("tickets").update({ status: "abierto" }).eq("id", ticket.id).select("closed_at,closed_by").single();
  expect(authorized.error).toBeNull();
  expect(authorized.data).toEqual({ closed_at: null, closed_by: null });
});

test("gestores no pueden hacerse staff; Dueños conservan la gestión", async () => {
  const own = await clients.manager.from("ranks").update({ is_staff: true }).eq("id", ranks.manager);
  expect(own.error).not.toBeNull();
  const other = await checked(await admin.from("ranks").insert({
    slug: `selected_other_${suffix}`, name: "Otro rango temporal", permissions: [], is_staff: false,
  }).select("id").single());
  customRankIds.push(other.id);
  const granted = await clients.manager.from("ranks").update({ is_staff: true }).eq("id", other.id);
  expect(granted.error).not.toBeNull();
  const inserted = await clients.manager.from("ranks").insert({
    slug: `selected_insert_${suffix}`, name: "Intento de staff", permissions: [], is_staff: true,
  }).select("id");
  if (inserted.data?.length) customRankIds.push(...inserted.data.map(row => row.id));
  expect(inserted.error).not.toBeNull();
  await checked(await admin.from("user_ranks").upsert({ user_id: users.manager, rank_id: ranks.dueno }, { onConflict: "user_id" }));
  try {
    const owner = await clients.manager.from("ranks").update({ is_staff: true }).eq("id", other.id).select("is_staff").single();
    expect(owner.error).toBeNull();
    expect(owner.data.is_staff).toBe(true);
  } finally {
    await checked(await admin.from("user_ranks").upsert({ user_id: users.manager, rank_id: ranks.manager }, { onConflict: "user_id" }));
  }
});

test("retirar música revoca el mismo enlace público aunque el archivo siga almacenado", async () => {
  const occupied = await checked(await admin.from("music_tracks").select("slot"));
  const slot = [1, 2, 3, 4, 5].find(value => !occupied.some(row => row.slot === value));
  if (!slot) throw new Error("Se necesita un espacio libre para la prueba aislada; no se borra música existente.");
  const path = `${crypto.randomUUID()}.mp3`;
  paths.push(path);
  const track = await checked(await admin.from("music_tracks").insert({ slot, path, name: "Archivo temporal de seguridad" }).select("id").single());
  trackIds.push(track.id);
  // Small private test payload; not a sample song and removed in teardown.
  await checked(await admin.storage.from("musica").upload(path, new Uint8Array([73, 68, 51, 4, 0, 0, 0, 0, 0, 0]), { contentType: "audio/mpeg" }));
  await checked(await admin.from("music_tracks").update({ ready: true }).eq("id", track.id));
  const listing = await publishedMusic();
  const listed = listing.find(row => row.id === track.id);
  expect(listed.url).toBe(`/api/public/music/${track.id}`);
  expect(Object.keys(listed).sort()).toEqual(["id", "name", "url"]);
  const request = new Request(`http://localhost:8080${listed.url}`);
  const audible = await servePublishedMusic(track.id, request);
  expect(audible.status).toBe(200);
  expect(audible.headers.get("cache-control")).toBe("no-store");
  expect((await audible.arrayBuffer()).byteLength).toBe(10);
  const delivered = await fetch(request.url);
  expect(delivered.status).toBe(200);
  expect(delivered.headers.get("cache-control")).toBe("no-store");
  expect((await delivered.arrayBuffer()).byteLength).toBe(10);
  const partial = await servePublishedMusic(track.id, new Request(request.url, { headers: { Range: "bytes=0-2" } }));
  expect(partial.status).toBe(206);
  expect((await partial.arrayBuffer()).byteLength).toBe(3);
  const withdrawn = await admin.from("music_tracks").update({ ready: false }).eq("id", track.id).select("ready").single();
  expect(withdrawn.error).toBeNull();
  expect(withdrawn.data.ready).toBe(false);
  expect((await servePublishedMusic(track.id, request)).status).toBe(404);
  expect((await fetch(request.url)).status).toBe(404);
  expect((await publishedMusic()).some(row => row.id === track.id)).toBe(false);
  const stillStored = await admin.storage.from("musica").download(path);
  expect(stillStored.error).toBeNull();
});

test("el audio público rechaza rutas arbitrarias e identificadores inexistentes", async () => {
  const request = new Request("http://localhost:8080/api/public/music/invalid");
  expect((await servePublishedMusic("../private.mp3", request)).status).toBe(404);
  expect((await servePublishedMusic(crypto.randomUUID(), request)).status).toBe(404);
});