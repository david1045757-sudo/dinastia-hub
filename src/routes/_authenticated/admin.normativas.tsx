import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2, Save, X, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useRegulations } from "@/hooks/useRegulations";
import { regulationSections } from "@/lib/community-content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, PermissionGate } from "@/components/PermissionGate";

export const Route = createFileRoute("/_authenticated/admin/normativas")({
  head: () => ({ meta: [
    { title: "Normativas — Administración DINASTIA RP" },
    { name: "description", content: "Gestiona las reglas oficiales y borradores de DINASTIA RP." },
    { property: "og:title", content: "Normativas — Administración DINASTIA RP" },
    { property: "og:description", content: "Administración de las normativas de la comunidad DINASTIA RP." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: () => <PermissionGate perm="news.manage"><AdminRegulations /></PermissionGate>,
});

function AdminRegulations() {
  const queryClient = useQueryClient();
  const { data: rules = [], isPending, isError, refetch } = useRegulations(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("general");
  const [order, setOrder] = useState("0");
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  function reset() {
    setEditing(null); setTitle(""); setBody(""); setCategory("general"); setOrder("0"); setPublished(false);
  }

  function edit(rule: Tables<"regulations">) {
    setEditing(rule.id); setTitle(rule.title); setBody(rule.body); setCategory(rule.category);
    setOrder(String(rule.sort_order)); setPublished(rule.published);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const sortOrder = Number(order);
    if (!title.trim() || !body.trim() || !Number.isSafeInteger(sortOrder) || sortOrder < -2147483648 || sortOrder > 2147483647) {
      toast.error("Completa el título, el contenido y un orden válido."); return;
    }
    setBusy(true);
    try {
      const values = { title: title.trim(), body: body.trim(), category, sort_order: sortOrder, published };
      const request = editing ? supabase.from("regulations").update(values).eq("id", editing) : supabase.from("regulations").insert(values);
      const { data, error } = await request.select("id").single();
      if (error || !data) throw error ?? new Error("No se guardó la regla.");
      toast.success(published ? "Regla publicada." : "Borrador guardado.");
      reset();
      await queryClient.invalidateQueries({ queryKey: ["regulations"] });
    } catch { toast.error("No se pudo guardar la regla. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from("regulations").delete().eq("id", id).select("id").single();
      if (error || !data) throw error ?? new Error("No se eliminó la regla.");
      if (editing === id) reset();
      setDeleting(null);
      toast.success("Regla eliminada.");
      await queryClient.invalidateQueries({ queryKey: ["regulations"] });
    } catch { toast.error("No se pudo eliminar la regla."); }
    finally { setBusy(false); }
  }

  return (
    <div className="container-page py-14">
      <PageHeader eyebrow="Administración" title="Normativas" description="Reglas oficiales de DINASTIA RP" />
      <div className="mt-10 grid items-start gap-12 lg:grid-cols-2">
        <form onSubmit={save} className="space-y-5">
          <h2 className="text-xl font-semibold">{editing ? "Editar regla" : "Nueva regla"}</h2>
          <fieldset disabled={busy} className="space-y-5">
            <div className="space-y-2"><Label htmlFor="rule-category">Categoría</Label>
              <Select value={category} onValueChange={setCategory}><SelectTrigger id="rule-category" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{regulationSections.map(section => <SelectItem key={section.id} value={section.id}>{section.title}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="space-y-2"><Label htmlFor="rule-title">Título</Label><Input id="rule-title" value={title} onChange={e => setTitle(e.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="rule-body">Contenido</Label><Textarea id="rule-body" value={body} onChange={e => setBody(e.target.value)} rows={8} required /></div>
            <div className="space-y-2"><Label htmlFor="rule-order">Orden</Label><Input id="rule-order" type="number" step="1" min="-2147483648" max="2147483647" value={order} onChange={e => setOrder(e.target.value)} required /></div>
            <div className="flex items-center gap-3"><Switch id="rule-published" checked={published} onCheckedChange={setPublished} /><Label htmlFor="rule-published">Publicada</Label><span className="ml-auto text-xs text-muted-foreground">{published ? "Visible en Normativas" : "Borrador"}</span></div>
          </fieldset>
          <div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy}><Save />{busy ? "Guardando…" : "Guardar regla"}</Button>{editing && <Button variant="outline" type="button" disabled={busy} onClick={reset}><X />Cancelar edición</Button>}</div>
        </form>
        <section aria-label="Reglas existentes" className="min-w-0 space-y-5">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Reglas</h2>{editing && <Button variant="ghost" size="sm" disabled={busy} onClick={reset}><Plus />Nueva regla</Button>}</div>
          {isPending ? <p role="status">Cargando reglas…</p> : isError ? <div role="alert"><p>No se pudieron cargar las reglas.</p><Button variant="outline" onClick={() => void refetch()}>Reintentar</Button></div> : rules.length === 0 ? <p className="text-muted-foreground">Todavía no hay reglas.</p> : rules.map(rule => (
            <article key={rule.id} className="rounded-lg border border-border p-5">
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground"><span>{regulationSections.find(section => section.id === rule.category)?.title}</span><span className={rule.published ? "text-primary" : ""}>{rule.published ? "Publicada" : "Borrador"}</span><span>Orden: {rule.sort_order}</span></div>
              <h3 className="mt-3 break-words font-semibold">{rule.title}</h3><p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-sm text-muted-foreground">{rule.body}</p>
              <div className="mt-4 flex gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => edit(rule)}><Pencil />Editar</Button><Button variant="ghost" size="icon" disabled={busy} onClick={() => setDeleting(rule.id)} aria-label={`Eliminar ${rule.title}`} title="Eliminar regla"><Trash2 /></Button></div>
              {deleting === rule.id && <div role="alert" className="mt-4 space-y-3 border-t border-border pt-4"><p className="text-sm">¿Eliminar esta regla definitivamente?</p><div className="flex gap-2"><Button variant="destructive" size="sm" disabled={busy} onClick={() => void remove(rule.id)}>Confirmar eliminación</Button><Button variant="outline" size="sm" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</Button></div></div>}
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}