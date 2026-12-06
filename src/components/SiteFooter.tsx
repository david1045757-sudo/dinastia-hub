import { Link } from "@tanstack/react-router";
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
          <p className="mt-3 text-sm text-muted-foreground">
            Dueños: <span className="font-medium text-foreground">NoSoyInmortal</span> y{" "}
            <span className="font-medium text-foreground">CH1N4T0</span>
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
      <div className="container-page pb-8 text-xs text-muted-foreground">
        © {new Date().getFullYear()} IMPACTO RP. Todos los derechos reservados.
      </div>
    </footer>
  );
}
