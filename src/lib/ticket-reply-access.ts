import type { Json } from "@/integrations/supabase/types";

export type TicketReplyAccess = {
  can_reply: boolean;
  can_internal: boolean;
  can_manage: boolean;
  is_dueno: boolean;
  claimed_by: string | null;
  status: string;
  staff: { id: string; username: string; allowed: boolean }[];
};

export function parseTicketReplyAccess(value: Json): TicketReplyAccess {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("No se pudo comprobar el acceso al ticket.");
  }
  const { can_reply, can_internal, can_manage, is_dueno, claimed_by, status, staff } = value;
  if (
    typeof can_reply !== "boolean" || typeof can_internal !== "boolean" ||
    typeof can_manage !== "boolean" || typeof is_dueno !== "boolean" ||
    (claimed_by !== null && typeof claimed_by !== "string") ||
    typeof status !== "string" || !Array.isArray(staff)
  ) throw new Error("No se pudo comprobar el acceso al ticket.");
  return {
    can_reply, can_internal, can_manage, is_dueno, claimed_by, status,
    staff: staff.map((person) => {
      if (!person || typeof person !== "object" || Array.isArray(person) ||
        typeof person['id'] !== "string" || typeof person['username'] !== "string" ||
        typeof person['allowed'] !== "boolean") {
        throw new Error("No se pudo comprobar el staff autorizado.");
      }
      return { id: person['id'], username: person['username'], allowed: person['allowed'] };
    }),
  };
}