import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canResetPasswords, passwordResetSchema } from "@/lib/password-management";
import { resetUserPassword } from "@/lib/password-management.functions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader, PermissionGate } from "@/components/PermissionGate";
import { formatDate } from "@/lib/dinastia";

export const Route = createFileRoute("/_authenticated/admin/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuarios — Administración IMPACTO RP" },
      { name: "description", content: "Gestión de usuarios y rangos de la comunidad IMPACTO RP." },
      { property: "og:title", content: "Usuarios — Administración IMPACTO RP" },
      { property: "og:description", content: "Panel de administración de usuarios." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <PermissionGate perm="admin.users">
      <AdminUsers />
    </PermissionGate>
  ),
});

function AdminUsers() {
  const { user, rank } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<{ id: string; username: string } | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const isOwner = canResetPasswords(rank?.slug);
  const resetPassword = useServerFn(resetUserPassword);
  const resetMutation = useMutation({
    mutationFn: resetPassword,
    onSuccess: result => {
      setTarget(null);
      setPassword("");
      setConfirmation("");
      toast.success("Contraseña actualizada. No se ha enviado ningún correo.");
      if (!result.auditCompleted) toast.warning("El cambio quedó registrado, pero no se pudo actualizar su resultado en el historial.");
      void queryClient.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: error => toast.error(error.message),
  });

  const { data: ranks } = useQuery({
    queryKey: ["ranks"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ranks")
        .select("*")
        .order("priority", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: users } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const [{ data: profiles }, { data: userRanks }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: true }),
        supabase.from("user_ranks").select("user_id, rank_id"),
      ]);
      const rankMap = new Map((userRanks ?? []).map((r) => [r.user_id, r.rank_id]));
      return (profiles ?? []).map((p) => ({ ...p, rank_id: rankMap.get(p.id) ?? null }));
    },
  });

  async function changeRank(userId: string, rankId: string) {
    const { error } = await supabase
      .from("user_ranks")
      .upsert({ user_id: userId, rank_id: rankId, assigned_by: user?.id ?? null }, { onConflict: "user_id" });
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.from("logs").insert({
      actor_id: user?.id ?? null,
      action: "rank.assign",
      details: { user_id: userId, rank_id: rankId },
    });
    toast.success("Rango actualizado.");
    void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  }

  const filtered = (users ?? []).filter((u) =>
    u.username.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="container-page py-14">
      <PageHeader
        eyebrow="Administración"
        title="Usuarios"
        description="Asigna rangos y consulta las cuentas registradas."
      />

      <div className="relative mt-8 max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar usuario…"
          className="pl-9"
        />
      </div>

      <div className="surface-panel mt-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs tracking-wide text-muted-foreground uppercase">
            <tr className="border-b border-border">
              <th className="px-5 py-3">Usuario</th>
              <th className="px-5 py-3">Registro</th>
              <th className="px-5 py-3">Rango</th>
              {isOwner && <th className="px-5 py-3">Contraseña</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id} className="border-b border-border/50 last:border-0">
                <td className="px-5 py-3 font-medium">{u.username}</td>
                <td className="px-5 py-3 text-muted-foreground">{formatDate(u.created_at)}</td>
                <td className="px-5 py-3">
                  <Select
                    {...(u.rank_id ? { value: u.rank_id } : {})}
                    onValueChange={(v) => void changeRank(u.id, v)}
                  >
                    <SelectTrigger className="w-52">
                      <SelectValue placeholder="Sin rango" />
                    </SelectTrigger>
                    <SelectContent>
                      {(ranks ?? []).map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                {isOwner && <td className="px-5 py-3">
                  <Button variant="outline" size="sm" aria-label={`Cambiar contraseña de ${u.username}`} onClick={() => {
                    setPassword(""); setConfirmation(""); resetMutation.reset(); setTarget(u);
                  }}><KeyRound className="h-4 w-4" /> Cambiar contraseña</Button>
                </td>}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td className="px-5 py-6 text-muted-foreground" colSpan={isOwner ? 4 : 3}>
                  No se han encontrado usuarios.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Dialog open={isOwner && target !== null} onOpenChange={open => {
        if (!open && !resetMutation.isPending) { setTarget(null); setPassword(""); setConfirmation(""); }
      }}>
        <DialogContent onEscapeKeyDown={event => { if (resetMutation.isPending) event.preventDefault(); }} onInteractOutside={event => { if (resetMutation.isPending) event.preventDefault(); }}>
          <DialogHeader>
            <DialogTitle>Cambiar contraseña</DialogTitle>
            <DialogDescription>Cuenta: {target?.username}. El usuario deberá entrar con la nueva contraseña. Comunícasela por un medio privado; no se enviará un correo.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            if (!target || resetMutation.isPending) return;
            const parsed = passwordResetSchema.safeParse({ userId: target.id, password, confirmation });
            if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Revisa las contraseñas."); return; }
            resetMutation.mutate({ data: parsed.data });
          }}>
            <div className="space-y-2"><Label htmlFor="new-password">Nueva contraseña</Label>
              <Input id="new-password" type="password" autoComplete="new-password" required minLength={6} maxLength={128} value={password} disabled={resetMutation.isPending} onChange={e => setPassword(e.target.value)} />
            </div>
            <div className="space-y-2"><Label htmlFor="confirm-password">Confirmar contraseña</Label>
              <Input id="confirm-password" type="password" autoComplete="new-password" required value={confirmation} disabled={resetMutation.isPending} onChange={e => setConfirmation(e.target.value)} />
            </div>
            <p className="text-xs text-muted-foreground">Mínimo 6 caracteres. Las contraseñas no se guardan en el historial administrativo.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={resetMutation.isPending} onClick={() => { setTarget(null); setPassword(""); setConfirmation(""); }}>Cancelar</Button>
              <Button type="submit" disabled={resetMutation.isPending}>{resetMutation.isPending ? "Guardando…" : "Guardar contraseña"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
