import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Music2, Upload, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { canManageMusic, MUSIC_LIMIT } from "@/lib/music";
import { useMusic } from "@/hooks/useMusic";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PermissionGate";

export const Route = createFileRoute("/_authenticated/admin/musica")({
  head: () => ({ meta: [
    { title: "Gestión de música — IMPACTO RP" },
    { name: "description", content: "Biblioteca musical de la comunidad IMPACTO RP." },
    { property: "og:title", content: "Gestión de música — IMPACTO RP" },
    { property: "og:description", content: "Administración de canciones de IMPACTO RP." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }), component: MusicManagement,
});

function MusicManagement() {
  const { rank, loading } = useAuth();
  const allowed = canManageMusic(rank?.slug);
  const { data: tracks = [], isPending, isError, refetch } = useMusic(true, allowed);
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  async function remove(path: string, id: string) {
    const removed = await supabase.storage.from("musica").remove([path]);
    if (removed.error) throw removed.error;
    const result = await supabase.from("music_tracks").delete().eq("id", id).select("id").single();
    if (result.error) throw result.error;
  }
  async function upload(file: File) {
    if (busy || !allowed) return;
    if (!/\.mp3$/i.test(file.name) || !file.size) { toast.error("Selecciona un archivo MP3 válido."); return; }
    setBusy(true);
    let reserved: { id: string; path: string } | null = null;
    try {
      const path = `${crypto.randomUUID()}.mp3`;
      for (let slot = 1; slot <= MUSIC_LIMIT; slot++) {
        const result = await supabase.from("music_tracks").insert({ slot, path, name: file.name.replace(/\.mp3$/i, "").slice(0, 200) }).select("id,path").single();
        if (!result.error) { reserved = result.data; break; }
        if (result.error.code !== "23505") throw result.error;
      }
      if (!reserved) throw new Error("La biblioteca ya tiene 5 canciones.");
      const result = await supabase.storage.from("musica").upload(path, file, { contentType: "audio/mpeg", upsert: false });
      if (result.error) throw result.error;
      const published = await supabase.from("music_tracks").update({ ready: true }).eq("id", reserved.id).select("id").single();
      if (published.error) throw published.error;
      toast.success("Canción añadida.");
    } catch (error) {
      if (reserved) {
        try { await remove(reserved.path, reserved.id); }
        catch { toast.error("Quedó una subida incompleta; elimínala desde la lista para liberar el espacio."); }
      }
      toast.error(error instanceof Error ? error.message : "No se pudo subir la canción.");
    } finally { setBusy(false); await client.invalidateQueries({ queryKey: ["music"] }); }
  }
  async function deleteTrack(path: string, id: string) {
    if (busy) return;
    setBusy(true);
    try { await remove(path, id); setConfirm(null); toast.success("Canción y archivo eliminados."); }
    catch { toast.error("No se pudo completar la eliminación. Vuelve a intentarlo."); }
    finally { setBusy(false); await client.invalidateQueries({ queryKey: ["music"] }); }
  }
  if (loading) return <div className="container-page py-20">Cargando…</div>;
  if (!allowed) return <div className="container-page py-20"><h1 className="text-2xl">Acceso restringido</h1><p className="mt-3 text-muted-foreground">Solo Administrador y Dueño pueden gestionar la música.</p></div>;
  return <div className="container-page py-14">
    <PageHeader eyebrow="Administración" title="Gestión de música" actions={<span className="text-xl text-primary" aria-label="Canciones almacenadas">{tracks.length}/5</span>} />
    <input ref={input} type="file" accept=".mp3,audio/mpeg" className="hidden" aria-label="Subir archivo MP3" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
    <Button className="mt-8" disabled={busy || isPending || isError || tracks.length >= MUSIC_LIMIT} onClick={() => input.current?.click()}><Upload />{busy ? "Procesando…" : "Subir MP3"}</Button>
    <section className="mt-8 max-w-3xl divide-y divide-border" aria-label="Canciones">
      {isPending ? <p>Cargando canciones…</p> : isError ? <div role="alert"><p>No se pudo cargar la música.</p><Button variant="outline" onClick={() => void refetch()}>Reintentar</Button></div> : !tracks.length ? <p className="text-muted-foreground">No hay canciones guardadas.</p> : tracks.map(track => <article key={track.id} className="flex flex-wrap items-center gap-4 py-5">
        <Music2 className="size-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><h2 className="break-words font-medium">{track.name}</h2>{!track.ready && <p className="text-sm text-muted-foreground">Subida incompleta</p>}</div>
        <Button variant="ghost" size="icon" title="Eliminar canción" aria-label={`Eliminar ${track.name}`} disabled={busy} onClick={() => setConfirm(track.id)}><Trash2 /></Button>
        {confirm === track.id && <div className="flex w-full flex-wrap gap-3"><Button variant="destructive" disabled={busy} onClick={() => void deleteTrack(track.path, track.id)}>Confirmar eliminación</Button><Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</Button></div>}
      </article>)}
    </section>
  </div>;
}