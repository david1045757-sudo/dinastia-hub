import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Ticket, Users, Power, ArrowRight } from "lucide-react";
import { getMtaServerStatus, type MtaServerStatus } from "@/lib/mtaApi";
import { Button } from "@/components/ui/button";
import { homeStatus } from "@/lib/home-status";
import cityImage from "@/assets/dinastia-los-santos.jpg";

const POLL_INTERVAL = 30000;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DINASTIA RP — Comunidad de rol MTA:SA" },
      {
        name: "description",
        content:
          "Estado en vivo del servidor DINASTIA RP: jugadores conectados, disponibilidad y soporte para la comunidad MTA:SA.",
      },
      { property: "og:title", content: "DINASTIA RP — Comunidad de rol MTA:SA" },
      {
        property: "og:description",
        content:
          "Consulta el estado del servidor DINASTIA RP y abre tu ticket de soporte.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const [server, setServer] = useState<MtaServerStatus | null>(null);

  useEffect(() => {
    let active = true;

    async function checkServer() {
      try {
        const data = await getMtaServerStatus();
        // Diagnóstico interno — no se muestra en la interfaz.
        console.log("[DINASTIA] API:", data);
        if (!active) return;
        setServer(data);
      } catch (err) {
        console.error("[DINASTIA] API ERROR:", err);
        if (!active) return;
        setServer(null);
      }
    }

    void checkServer();
    const interval = setInterval(() => void checkServer(), POLL_INTERVAL);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const { online: isOnline, open: isOpen, percentage: playerPercentage } = homeStatus(server);

  const loading = server === null;

  return (
    <main className="relative overflow-hidden">
      <section className="relative isolate flex min-h-[520px] items-center justify-center px-5 py-16 text-center sm:min-h-[580px] sm:py-20">
        <img src={cityImage} width={1536} height={1024} alt="" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-background/50" />
        <div className="w-full max-w-3xl">
        <p className="text-xs font-medium text-primary uppercase">
          MTA:SA · ROLEPLAY
        </p>
        <h1 className="mt-5 text-5xl font-extrabold tracking-normal sm:text-7xl lg:text-8xl">
          <span className="text-foreground">DINASTIA</span>{" "}
          <span className="text-primary">RP</span>
        </h1>
        <p className="mt-4 text-lg text-muted-foreground sm:text-xl">
          Tu historia comienza aquí.
        </p>

        {/* Estado del servidor */}
        <div className="mt-8 flex items-center justify-center">
          <ServerStatusPill loading={loading} isOnline={isOnline} />
        </div>

        {/* Botones principales */}
        <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Button asChild size="lg" className="h-14 px-8 text-sm font-bold">
            <Link to="/soporte">
              <Ticket className="h-5 w-5" />
              ABRIR TICKET
            </Link>
          </Button>
          {server?.address && isOnline && isOpen ? (
            <Button asChild size="lg" variant="outline" className="h-14 border-primary/60 bg-background/70 px-8 text-sm font-bold text-primary hover:border-primary">
              <a href={server.address}><Power className="h-5 w-5" />ENTRAR AL SERVIDOR</a>
            </Button>
          ) : (
            <Button disabled size="lg" variant="outline" className="h-14 border-primary/60 bg-background/70 px-8 text-sm font-bold text-primary" title={!server?.address ? "Dirección no disponible" : !isOnline ? "Servidor offline" : "Servidor cerrado"}>
              <Power className="h-5 w-5" />ENTRAR AL SERVIDOR
            </Button>
          )}
        </div>
        </div>
      </section>

      {/* TARJETA DE JUGADORES + BARRA DE OCUPACIÓN */}
      <section className="container-page py-10 sm:py-12">
        <div className="mx-auto max-w-2xl">
          <div className="overflow-hidden rounded-lg border border-border bg-card p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Users className="h-6 w-6" />
                </span>
                <div className="text-left">
                  <p className="text-xs font-semibold text-muted-foreground uppercase">
                    JUGADORES CONECTADOS
                  </p>
                </div>
              </div>

              <div className="text-right">
                <div className="flex items-baseline justify-end gap-1">
                  <span className="text-4xl font-bold tabular-nums text-foreground">
                    {loading ? "—" : server?.players_online}
                  </span>
                  <span className="text-xl text-muted-foreground">
                    / {loading ? "—" : server?.max_players}
                  </span>
                </div>
              </div>
            </div>

            {/* Barra de ocupación */}
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Ocupación del servidor</span>
                <span className="font-medium tabular-nums text-foreground">
                  {loading ? "—" : `${Math.round(playerPercentage)}%`}
                </span>
              </div>
              <div
                className="relative h-3 w-full overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={loading ? undefined : Math.round(playerPercentage)}
                aria-label="Ocupación del servidor"
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none"
                  style={{ width: `${loading ? 0 : playerPercentage}%` }}
                />
              </div>
            </div>

            {/* Estado administrativo discreto */}
            {!loading && isOnline && (
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-5 text-xs">
                {isOpen ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 font-medium text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    Abierto
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 font-medium text-warning">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                    Cerrado
                  </span>
                )}
                {server?.closed_reason && !isOpen && (
                  <span className="text-muted-foreground/80">
                    · {server.closed_reason}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Acceso rápido a la página de servidor */}
          <div className="mt-4 flex justify-center">
            <Button asChild variant="link" className="text-muted-foreground">
              <Link to="/servidor">
                Ver servidor
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}

function ServerStatusPill({
  loading,
  isOnline,
}: {
  loading: boolean;
  isOnline: boolean;
}) {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-2.5 rounded-full border border-border bg-secondary/60 px-4 py-2 text-sm font-medium text-muted-foreground">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-warning opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-warning" />
        </span>
        Consultando servidor…
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2.5 rounded-full border px-4 py-2 text-sm font-medium ${
        isOnline
          ? "border-success/30 bg-success/10 text-success"
          : "border-destructive/30 bg-destructive/10 text-destructive"
      }`}
    >
      <span className="relative flex h-2.5 w-2.5">
        {isOnline && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
        )}
        <span
          className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
            isOnline
              ? "bg-success"
              : "bg-destructive"
          }`}
        />
      </span>
      {isOnline ? "Servidor online" : "Servidor offline"}
    </span>
  );
}
