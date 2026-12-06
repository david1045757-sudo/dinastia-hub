import { beforeAll, beforeEach, afterAll, test, expect } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const base = process.env.SUPABASE_URL;
const publishable = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!base || !publishable) throw new Error("Missing test connection configuration");

const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
const password = `Test!${crypto.randomUUID()}`;
const users = {};
const clients = {};
const customRanks = [];
const tickets = [];

async function rankId(slug) {
  const { data, error } = await supabaseAdmin.from("ranks").select("id").eq("slug", slug).single();
  if (error) throw error;
  return data.id;
}

async function assign(user, slug) {
  const { error } = await supabaseAdmin.from("user_ranks").upsert(
    { user_id: users[user].id, rank_id: await rankId(slug), assigned_by: null },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}

beforeAll(async () => {
  for (const [key, slug] of [["agent", "soporte"], ["other", "soporte"], ["player", "usuario"]]) {
    const username = `Sec_${key}_${suffix}`.slice(0, 20);
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: `sec-${key}-${suffix}@example.com`,
      password,
      email_confirm: true,
      user_metadata: { username },
    });
    if (error) throw error;
    users[key] = data.user;
    await assign(key, slug);

    const signIn = createClient(base, publishable, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: session, error: signInError } = await signIn.auth.signInWithPassword({
      email: `sec-${key}-${suffix}@example.com`,
      password,
    });
    if (signInError) throw signInError;
    clients[key] = createClient(base, publishable, {
      global: { headers: { Authorization: `Bearer ${session.session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
});

beforeEach(async () => {
  const ids = Object.values(users).map((user) => user.id);
  if (ids.length) {
    await supabaseAdmin.from("shifts").update({ ended_at: new Date().toISOString() }).in("user_id", ids).is("ended_at", null);
  }
});

afterAll(async () => {
  const ids = Object.values(users).map((user) => user.id);
  if (tickets.length) await supabaseAdmin.from("tickets").delete().in("id", tickets);
  if (ids.length) {
    await supabaseAdmin.from("shifts").delete().in("user_id", ids);
    await supabaseAdmin.from("logs").delete().in("actor_id", ids);
    for (const id of ids) await supabaseAdmin.auth.admin.deleteUser(id);
  }
  if (customRanks.length) await supabaseAdmin.from("ranks").delete().in("id", customRanks);
});

test("Permission checks are limited to the signed-in account", async () => {
  await assign("agent", "soporte");
  await assign("other", "soporte");
  const own = await clients.agent.rpc("has_perm", { _user_id: users.agent.id, _perm: "tickets.reply" });
  const other = await clients.agent.rpc("has_perm", { _user_id: users.other.id, _perm: "tickets.reply" });
  expect(own.error).toBeNull();
  expect(own.data).toBe(true);
  expect(other.error).toBeNull();
  expect(other.data).toBe(false);
});

test("Shift creation ignores fabricated start and end timestamps", async () => {
  await assign("agent", "soporte");
  const { data: shift, error } = await clients.agent.from("shifts").insert({
    user_id: users.agent.id,
    started_at: "2000-01-01T00:00:00Z",
    ends_at: "2000-01-02T00:00:00Z",
    ended_at: "2000-01-03T00:00:00Z",
  }).select("started_at,ends_at,ended_at").single();
  expect(error).toBeNull();
  expect(shift.ended_at).toBeNull();
  expect(new Date(shift.ends_at) - new Date(shift.started_at)).toBe(7200_000);
  expect(new Date(shift.started_at).getFullYear()).not.toBe(2000);
});

test("Staff cannot alter shift starts or record more than two hours", async () => {
  await assign("agent", "soporte");
  const { data: shift, error } = await clients.agent.from("shifts").insert({
    user_id: users.agent.id,
  }).select("id,ends_at").single();
  expect(error).toBeNull();
  const changedStart = await clients.agent.from("shifts").update({ started_at: "2000-01-01T00:00:00Z" }).eq("id", shift.id);
  expect(changedStart.error).not.toBeNull();
  const { data: ended, error: endError } = await clients.agent.from("shifts").update({
    ended_at: new Date(Date.now() + 36_000_000).toISOString(),
  }).eq("id", shift.id).select("started_at,ended_at").single();
  expect(endError).toBeNull();
  expect(new Date(ended.ended_at) - new Date(ended.started_at)).toBeLessThanOrEqual(7200_000);
  expect(new Date(ended.ended_at) <= new Date(shift.ends_at)).toBe(true);
});

test("Activity viewers cannot read other staff members' past shifts", async () => {
  const { data: activityRank, error: rankError } = await supabaseAdmin.from("ranks").insert({
    slug: `sec_activity_${suffix}`,
    name: "Prueba actividad",
    is_staff: true,
    permissions: ["staff.shift", "staff.activity"],
  }).select("id").single();
  if (rankError) throw rankError;
  customRanks.push(activityRank.id);
  await supabaseAdmin.from("user_ranks").upsert({ user_id: users.agent.id, rank_id: activityRank.id }, { onConflict: "user_id" });
  const { data: own } = await supabaseAdmin.from("shifts").insert({ user_id: users.agent.id }).select("id").single();
  const { data: other } = await supabaseAdmin.from("shifts").insert({ user_id: users.other.id }).select("id").single();
  await supabaseAdmin.from("shifts").update({ ended_at: new Date().toISOString() }).in("id", [own.id, other.id]);
  const { data, error } = await clients.agent.from("shifts").select("user_id").not("ended_at", "is", null);
  expect(error).toBeNull();
  expect(data.length).toBeGreaterThan(0);
  expect(new Set(data.map((row) => row.user_id))).toEqual(new Set([users.agent.id]));
});

test("Former staff cannot read their old shift records", async () => {
  await assign("agent", "soporte");
  const { data: shift } = await supabaseAdmin.from("shifts").insert({ user_id: users.agent.id }).select("id").single();
  await supabaseAdmin.from("shifts").update({ ended_at: new Date().toISOString() }).eq("id", shift.id);
  await assign("agent", "usuario");
  const { data, error } = await clients.agent.from("shifts").select("id");
  expect(error).toBeNull();
  expect(data).toEqual([]);
});

test("Ticket owners cannot reopen a closed ticket", async () => {
  await assign("player", "usuario");
  const { data: ticket, error } = await supabaseAdmin.from("tickets").insert({
    user_id: users.player.id,
    subject: "Prueba aislada de cierre",
    mta_identity: "Prueba_Cierre 1",
  }).select("id").single();
  if (error) throw error;
  tickets.push(ticket.id);
  await supabaseAdmin.from("tickets").update({
    status: "cerrado", closed_at: new Date().toISOString(), closed_by: users.agent.id,
  }).eq("id", ticket.id);
  const reopened = await clients.player.from("tickets").update({ status: "abierto" }).eq("id", ticket.id).select("id");
  expect(reopened.error).toBeNull();
  expect(reopened.data).toEqual([]);
  const { data: current } = await supabaseAdmin.from("tickets").select("status").eq("id", ticket.id).single();
  expect(current.status).toBe("cerrado");
});

test("Rank managers cannot grant themselves user administration", async () => {
  const { data: managerRank, error } = await supabaseAdmin.from("ranks").insert({
    slug: `sec_manager_${suffix}`,
    name: "Prueba rangos",
    permissions: ["admin.ranks"],
  }).select("id").single();
  if (error) throw error;
  customRanks.push(managerRank.id);
  await supabaseAdmin.from("user_ranks").upsert({ user_id: users.agent.id, rank_id: managerRank.id }, { onConflict: "user_id" });
  const own = await clients.agent.from("ranks").update({ permissions: ["admin.ranks", "admin.users"] }).eq("id", managerRank.id);
  expect(own.error).not.toBeNull();
  const usuarioId = await rankId("usuario");
  const other = await clients.agent.from("ranks").update({ permissions: ["tickets.create", "tickets.own", "admin.users"] }).eq("id", usuarioId);
  expect(other.error).not.toBeNull();
});

test("User administrators cannot promote themselves to owner", async () => {
  const { data: userAdminRank, error } = await supabaseAdmin.from("ranks").insert({
    slug: `sec_users_${suffix}`,
    name: "Prueba usuarios",
    permissions: ["admin.users"],
  }).select("id").single();
  if (error) throw error;
  customRanks.push(userAdminRank.id);
  await supabaseAdmin.from("user_ranks").upsert({ user_id: users.agent.id, rank_id: userAdminRank.id }, { onConflict: "user_id" });
  const result = await clients.agent.from("user_ranks").upsert({
    user_id: users.agent.id,
    rank_id: await rankId("dueno"),
  }, { onConflict: "user_id" });
  expect(result.error).not.toBeNull();
});

test("Claimants can still authorize another staff member", async () => {
  await assign("agent", "soporte");
  await assign("other", "soporte");
  const { data: ticket, error } = await supabaseAdmin.from("tickets").insert({
    user_id: users.player.id,
    subject: "Prueba aislada de colaboración",
    mta_identity: "Prueba_Acceso 1",
  }).select("id").single();
  if (error) throw error;
  tickets.push(ticket.id);
  const claim = await clients.agent.from("tickets").update({ claimed_by: users.agent.id }).eq("id", ticket.id);
  expect(claim.error).toBeNull();
  const grant = await clients.agent.rpc("set_ticket_reply_access", {
    _ticket_id: ticket.id, _user_id: users.other.id, _allowed: true,
  });
  expect(grant.error).toBeNull();
  const reply = await clients.other.from("ticket_messages").insert({
    ticket_id: ticket.id, user_id: users.other.id, body: "Respuesta de prueba", is_internal: false,
  });
  expect(reply.error).toBeNull();
});

test("Registration rejects a case-insensitive duplicate username", async () => {
  const { data: profile, error } = await supabaseAdmin.from("profiles").select("username").eq("id", users.player.id).single();
  if (error) throw error;
  const anonymous = createClient(base, publishable, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const duplicate = profile.username.slice(0, 1).toUpperCase() === profile.username.slice(0, 1)
    ? profile.username.slice(0, 1).toLowerCase() + profile.username.slice(1)
    : profile.username.slice(0, 1).toUpperCase() + profile.username.slice(1);
  const result = await anonymous.auth.signUp({
    email: `sec-duplicate-${suffix}@example.com`,
    password,
    options: { data: { username: duplicate } },
  });
  expect(result.error).not.toBeNull();
  if (result.data.user) users.duplicate = result.data.user;
});
