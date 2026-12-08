import { test, expect } from "bun:test";
import { canResetPasswords, passwordResetSchema } from "./password-management";
import { resetPasswordAsOwner } from "./password-management.server";

test("solo el rango Dueño puede restablecer contraseñas", () => {
  expect(canResetPasswords("dueno")).toBe(true);
  for (const slug of ["administrador", "moderador", "soporte", "usuario", "custom", null, undefined]) {
    expect(canResetPasswords(slug)).toBe(false);
  }
});

test("la nueva contraseña debe coincidir con su confirmación", () => {
  const input = { userId: crypto.randomUUID(), password: "Nueva!123", confirmation: "Otra!123" };
  expect(passwordResetSchema.safeParse(input).success).toBe(false);
  expect(passwordResetSchema.safeParse({ ...input, confirmation: input.password }).success).toBe(true);
});

test("el servidor rechaza contraseñas cortas y destinos inválidos", () => {
  expect(passwordResetSchema.safeParse({ userId: crypto.randomUUID(), password: "12345", confirmation: "12345" }).success).toBe(false);
  expect(passwordResetSchema.safeParse({ userId: "invalid", password: "Nueva!123", confirmation: "Nueva!123" }).success).toBe(false);
});

test("el servidor deniega otros rangos y falla cerrado si no puede verificar el rango", async () => {
  for (const slug of ["administrador", "moderador", "soporte", "usuario", null]) {
    const actorId = crypto.randomUUID();
    const client = { from: table => {
      expect(table).toBe("user_ranks");
      return { select: () => ({ eq: (column, id) => {
        expect(column).toBe("user_id"); expect(id).toBe(actorId);
        return { maybeSingle: async () => ({ data: slug ? { ranks: { slug } } : null, error: null }) };
      } }) };
    } };
    await expect(resetPasswordAsOwner(client, actorId, {
      userId: crypto.randomUUID(), password: "Nueva!123", confirmation: "Nueva!123",
    })).rejects.toThrow("Solo el Dueño");
  }
  const failedClient = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ranks: { slug: "dueno" } }, error: new Error("denied") }) }) }) }) };
  await expect(resetPasswordAsOwner(failedClient, crypto.randomUUID(), {
    userId: crypto.randomUUID(), password: "Nueva!123", confirmation: "Nueva!123",
  })).rejects.toThrow("Solo el Dueño");
});