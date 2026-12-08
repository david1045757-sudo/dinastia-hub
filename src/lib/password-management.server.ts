import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { canResetPasswords, passwordResetSchema, type PasswordResetInput } from "./password-management";

export async function resetPasswordAsOwner(client: SupabaseClient<Database>, actorId: string, input: PasswordResetInput) {
  const data = passwordResetSchema.parse(input);
  // Read the caller's actual assignment with their scoped client, never metadata or client input.
  const rank = await client.from("user_ranks").select("ranks(slug)").eq("user_id", actorId).maybeSingle();
  if (rank.error || !canResetPasswords(rank.data?.ranks?.slug)) {
    throw new Error("Solo el Dueño puede cambiar contraseñas.");
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const target = await supabaseAdmin.from("profiles").select("id").eq("id", data.userId).maybeSingle();
  if (target.error || !target.data) throw new Error("No se encontró la cuenta seleccionada.");

  // Record the request before the sensitive write; never store passwords or confirmations.
  const audit = await supabaseAdmin.from("logs").insert({
    actor_id: actorId, action: "user.password.reset",
    details: { user_id: data.userId, outcome: "requested" },
  }).select("id").single();
  if (audit.error) throw new Error("No se pudo registrar la acción. No se cambió la contraseña.");
  const result = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
  const logged = await supabaseAdmin.from("logs").update({
    details: { user_id: data.userId, outcome: result.error ? "failed" : "completed" },
  }).eq("id", audit.data.id);
  if (result.error) throw new Error("No se pudo cambiar la contraseña. Comprueba los requisitos e inténtalo de nuevo.");
  return { success: true, auditCompleted: !logged.error };
}