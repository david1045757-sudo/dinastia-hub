import { Link } from "@tanstack/react-router";
import { Crown } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-border/70">
      <div className="container-page flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link to="/" aria-label="IMPACTO RP · Inicio"><BrandLogo className="mb-3 w-28" /></Link>
          <p className="mt-1 text-sm text-muted-foreground">
            Comunidad de rol para MTA:SA. Tu historia comienza aquí.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <Link to="/servidor" className="hover:text-primary">
            Servidor
          </Link>
          <Link to="/soporte" className="hover:text-primary">
            Soporte
          </Link>
          <Link to="/noticias" className="hover:text-primary">
            Noticias
          </Link>
          <Link to="/normativas" className="hover:text-primary">Normativas</Link>
          <Link to="/postulaciones" className="hover:text-primary">Postulación a staff</Link>
        </nav>
      </div>
      <section aria-label="Dueños de IMPACTO RP" className="mb-8 border-y border-border/70 bg-surface/50">
        <div className="container-page flex flex-col items-center justify-between gap-6 py-7 sm:flex-row">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary">
              <Crown className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-primary">Dirección de la comunidad</p>
              <p className="mt-1 text-sm text-muted-foreground">Dueños de IMPACTO RP</p>
            </div>
          </div>
          <div className="flex w-full max-w-md items-center justify-center gap-5 sm:w-auto sm:gap-8">
            {["NoSoyInmortal", "CH1N4T0"].map((owner, index) => (
              <div key={owner} className={`min-w-0 flex-1 sm:flex-none ${index === 1 ? "border-l border-border pl-5 sm:pl-8" : ""}`}>
                <p className="text-lg font-semibold text-foreground sm:text-xl">{owner}</p>
                <div className="mt-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span className="h-0.5 w-5 rounded-full bg-primary" aria-hidden="true" />
                  Dueño
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className="container-page pb-8 text-xs text-muted-foreground">
        © {new Date().getFullYear()} IMPACTO RP. Todos los derechos reservados.
      </div>
    </footer>
  );
}
