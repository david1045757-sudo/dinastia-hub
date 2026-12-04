import { afterAll, test, expect } from "bun:test";
import postgres from "postgres";

// Every fixture and temporary rank assignment is rolled back, including notifications.
const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, onnotice: () => {} });
afterAll(() => sql.end());
const rollback = new Error("rollback test fixture");

async function fixture(check) {
  try {
    await sql.begin(async (db) => {
      const profiles = await db`select id from public.profiles order by created_at limit 3`;
      const [agent, other, player] = profiles;
      if (!agent || !other || !player) throw new Error("Three existing accounts are required for rolled-back access tests");
      const ids = [agent.id, other.id, player.id];
      await db`delete from public.user_ranks where user_id in ${db(ids)}`;
      for (const [id, slug] of [[agent.id, "soporte"], [other.id, "soporte"], [player.id, "usuario"]]) {
        await db`insert into public.user_ranks(user_id,rank_id) select ${id}, id from public.ranks where slug=${slug}`;
      }
      const [ticket] = await db`insert into public.tickets(user_id,subject,mta_identity) values (${player.id}, 'Prueba aislada de acceso', 'Prueba_Acceso 1') returning id`;
      if (!ticket) throw new Error("Missing ticket fixture");
      async function as(id) {
        await db.unsafe("reset role");
        await db`select set_config('request.jwt.claims', ${JSON.stringify({ sub: id, role: "authenticated" })}, true)`;
        await db.unsafe("set local role authenticated");
      }
      async function claim() {
        await as(agent.id);
        await db`update public.tickets set claimed_by=${agent.id} where id=${ticket.id}`;
      }
      async function write(internal = false) {
        return db`insert into public.ticket_messages(ticket_id,user_id,body,is_internal)
          values (${ticket.id}, (select auth.uid()), 'Respuesta de prueba', ${internal}) returning id`;
      }
      await check({ db, agent, other, player, ticket, as, claim, write });
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

test("The staff member who claimed a ticket can reply", () => fixture(async ({ claim, write }) => {
  await claim();
  expect((await write()).length).toBe(1);
}));

test("Other staff cannot reply to a claimed ticket", () => fixture(async ({ db, claim, other, as, write }) => {
  await claim(); await as(other.id);
  await expect(db.savepoint(() => write())).rejects.toThrow();
}));

test("Other staff cannot bypass exclusivity with an internal note", () => fixture(async ({ db, claim, other, as, write }) => {
  await claim(); await as(other.id);
  await expect(db.savepoint(() => write(true))).rejects.toThrow();
}));

test("Dueño rank can reply even when another staff member claimed the ticket", () => fixture(async ({ db, claim, other, as, write }) => {
  await claim(); await db.unsafe("reset role");
  await db`delete from public.user_ranks where user_id=${other.id}`;
  await db`insert into public.user_ranks(user_id,rank_id) select ${other.id}, id from public.ranks where slug='dueno'`;
  await as(other.id);
  expect((await write()).length).toBe(1);
}));

test("Claimant can authorize another staff member to reply", () => fixture(async ({ db, claim, ticket, other, as, write }) => {
  await claim();
  await db`select public.set_ticket_reply_access(${ticket.id},${other.id},true)`;
  await as(other.id);
  expect((await write()).length).toBe(1);
}));

test("Staff cannot grant access to themselves", () => fixture(async ({ db, claim, ticket, other, as }) => {
  await claim(); await as(other.id);
  await expect(db.savepoint(tx => tx`select public.set_ticket_reply_access(${ticket.id},${other.id},true)`)).rejects.toThrow();
}));

test("Revoking collaborator access immediately blocks replies", () => fixture(async ({ db, claim, ticket, other, as, write }) => {
  await claim();
  await db`select public.set_ticket_reply_access(${ticket.id},${other.id},true)`;
  await db`select public.set_ticket_reply_access(${ticket.id},${other.id},false)`;
  await as(other.id);
  await expect(db.savepoint(() => write())).rejects.toThrow();
}));

test("Another staff member cannot steal or release a claimed ticket", () => fixture(async ({ db, claim, ticket, other, as }) => {
  await claim(); await as(other.id);
  await expect(db.savepoint(tx => tx`update public.tickets set claimed_by=${other.id} where id=${ticket.id}`)).rejects.toThrow();
  await expect(db.savepoint(tx => tx`update public.tickets set claimed_by=null where id=${ticket.id}`)).rejects.toThrow();
}));

test("Release allows another staff member to reply and claim", () => fixture(async ({ db, claim, ticket, other, as, write }) => {
  await claim();
  await db`update public.tickets set claimed_by=null where id=${ticket.id}`;
  await as(other.id);
  expect((await write()).length).toBe(1);
  expect((await db`update public.tickets set claimed_by=${other.id} where id=${ticket.id} returning id`).length).toBe(1);
}));

test("Release clears grants so old collaborators cannot reply after a new claim", () => fixture(async ({ db, claim, ticket, other, as, write }) => {
  await claim();
  await db`select public.set_ticket_reply_access(${ticket.id},${other.id},true)`;
  await db`update public.tickets set claimed_by=null where id=${ticket.id}`;
  await claim(); await as(other.id);
  await expect(db.savepoint(() => write())).rejects.toThrow();
}));

test("The player keeps public replies but cannot write internal notes", () => fixture(async ({ db, claim, player, as, write }) => {
  await claim(); await as(player.id);
  expect((await write()).length).toBe(1);
  await expect(db.savepoint(() => write(true))).rejects.toThrow();
}));