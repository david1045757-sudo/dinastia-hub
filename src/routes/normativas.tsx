import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, ArrowRight, ShieldCheck } from "lucide-react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { regulationSections } from "@/lib/community-content";
import { useRegulations } from "@/hooks/useRegulations";

export const Route = createFileRoute("/normativas")({
  head: () => ({ meta: [
    { title: "Normativas — DINASTIA RP" },
    { name: "description", content: "Consulta las normativas oficiales de la comunidad DINASTIA RP y sus categorías de roleplay." },
    { property: "og:title", content: "Normativas — DINASTIA RP" },
    { property: "og:description", content: "Normativa general, roleplay, facciones y staff de DINASTIA RP." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: RegulationsPage,
});

function RegulationsPage() {
  const { data: rules = [], isPending, isError, refetch } = useRegulations();
  return (
    <div className="container-page py-14">
      <header className="max-w-2xl">
        <BookOpen className="mb-5 size-8 text-primary" />
        <p className="text-xs font-medium text-primary uppercase">Comunidad</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-normal sm:text-5xl">Normativas</h1>
        <p className="mt-4 text-muted-foreground">Las reglas de nuestra comunidad, en un solo lugar.</p>
      </header>
      <div className="mt-12 max-w-3xl">
        {isPending ? <p className="text-muted-foreground" role="status">Cargando normativas…</p> : isError ? (
          <div role="alert" className="space-y-4"><p>No se pudieron cargar las normativas.</p><Button variant="outline" onClick={() => void refetch()}>Reintentar</Button></div>
        ) : (
        <Accordion type="single" collapsible defaultValue="general">
          {regulationSections.map((section, index) => (
            <AccordionItem value={section.id} key={section.id}>
              <AccordionTrigger className="gap-4 py-6 text-lg hover:no-underline">
                <span className="flex items-center gap-4"><span className="font-mono text-sm text-primary">0{index + 1}</span>{section.title}</span>
              </AccordionTrigger>
              <AccordionContent className="space-y-5 pl-8 text-muted-foreground">
                {rules.filter(rule => rule.category === section.id).length === 0 ? <p>Las normas oficiales de esta categoría aún no están publicadas.</p> : rules.filter(rule => rule.category === section.id).map(rule => (
                  <article key={rule.id}><h2 className="font-semibold tracking-normal text-foreground">{rule.title}</h2><p className="mt-2 whitespace-pre-line leading-relaxed">{rule.body}</p></article>
                ))}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        )}
      </div>
      <section className="mt-14 flex max-w-3xl flex-wrap items-center justify-between gap-5 border-t border-border pt-8">
        <div><ShieldCheck className="mb-2 size-5 text-primary" /><h2 className="text-xl font-semibold tracking-normal">Forma parte del equipo</h2></div>
        <Button asChild variant="outline"><Link to="/postulaciones">Postulación a staff<ArrowRight /></Link></Button>
      </section>
    </div>
  );
}