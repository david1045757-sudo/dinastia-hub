import { z } from "zod";

export const passwordResetSchema = z.object({
  userId: z.string().uuid(),
  password: z.string().min(6, "Usa al menos 6 caracteres.").max(128, "Usa como máximo 128 caracteres."),
  confirmation: z.string(),
}).strict().refine(data => data.password === data.confirmation, {
  message: "Las contraseñas no coinciden.", path: ["confirmation"],
});

export type PasswordResetInput = z.infer<typeof passwordResetSchema>;

export function canResetPasswords(slug: string | null | undefined) {
  return slug === "dueno";
}