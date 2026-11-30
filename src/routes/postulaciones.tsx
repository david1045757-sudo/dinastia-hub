import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, LockKeyhole, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { staffApplicationSections, staffApplicationsOpen } from "@/lib/community-content";

export const Route = createFileRoute("/postulaciones")({
  head: () => ({ meta: [
    { title: "Postulación a staff — DINASTIA RP" },
    { name: "description", content: "Consulta la convocatoria y la postulación al equipo de staff de DINASTIA RP." },
    { property: "og:title", content: "Postulación a staff — DINASTIA RP" },
    { property: "og:description", content: "Convocatoria al equipo de la comunidad DINASTIA RP." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: StaffApplicationsPage,
});

function StaffApplicationsPage() {
  return (
    <div className="container-page py-14">
      <header className="max-w-2xl">
        <ShieldCheck className="mb-5 size-8 text-primary" />
        <p className="text-xs font-medium text-primary uppercase">Equipo DINASTIA RP</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-normal sm:text-5xl">Postulación a staff</h1>
        <p className="mt-4 text-muted-foreground">Tu próximo paso dentro de la comunidad.</p>
      </header>
      <div className="mt-8 flex max-w-3xl items-start gap-3 border-l-2 border-primary bg-primary/5 p-4" role="status">
        <LockKeyhole className="mt-0.5 size-5 shrink-0 text-primary" />
        <div><p className="font-medium">Convocatoria cerrada</p><p className="mt-1 text-sm text-muted-foreground">Todavía no se reciben solicitudes. Los requisitos y las preguntas definitivas están pendientes de publicación.</p></div>
      </div>
      <form className="mt-10 max-w-3xl" onSubmit={event => event.preventDefault()} aria-label="Postulación a staff">
        <fieldset disabled={!staffApplicationsOpen} className="min-w-0 space-y-10">
          {staffApplicationSections.map((section, index) => (
            <section key={section.id} className="border-b border-border pb-8">
              <h2 className="mb-6 flex items-center gap-3 text-xl font-semibold tracking-normal"><span className="font-mono text-sm text-primary">0{index + 1}</span>{section.title}</h2>
              <div className="space-y-5">
                {section.fields.map(field => <div key={field.id} className="space-y-2">
                  <Label htmlFor={`staff-${field.id}`}>{field.label}</Label>
                  {field.kind === "textarea" ? <Textarea id={`staff-${field.id}`} name={field.id} rows={4} /> : <Input id={`staff-${field.id}`} name={field.id} />}
                </div>)}
              </div>
            </section>
          ))}
          <Button type="submit" disabled>Enviar postulación</Button>
        </fieldset>
      </form>
      <Button asChild variant="link" className="mt-8 px-0"><Link to="/normativas"><ArrowLeft />Consultar normativas</Link></Button>
    </div>
  );
}