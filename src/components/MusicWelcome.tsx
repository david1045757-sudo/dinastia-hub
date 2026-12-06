import { useEffect, useRef, useState } from "react";
import { Headphones, Music2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MUSIC_URL, MUSIC_INITIAL_VOLUME, MUSIC_SESSION_KEY } from "@/lib/audio-config";

export function MusicWelcome() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(MUSIC_INITIAL_VOLUME);

  useEffect(() => {
    try {
      setWelcomeOpen(sessionStorage.getItem(MUSIC_SESSION_KEY) === null);
    } catch {
      setWelcomeOpen(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  async function playMusic() {
    if (!MUSIC_URL) {
      toast.info("La canción todavía no está disponible.");
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.volume = volume;
      await audio.play();
    } catch {
      setPlaying(false);
      toast.error("No se pudo reproducir la música. Puedes volver a intentarlo.");
    }
  }

  function enter(withMusic: boolean) {
    try {
      sessionStorage.setItem(MUSIC_SESSION_KEY, withMusic ? "music" : "silent");
    } catch { /* La elección sigue funcionando sin almacenamiento. */ }
    setWelcomeOpen(false);
    if (withMusic) void playMusic();
    else audioRef.current?.pause();
  }

  return (
    <>
      <audio ref={audioRef} src={MUSIC_URL || undefined} loop preload="none"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          toast.error("La música no está disponible en este momento.");
        }} />
      <Dialog open={welcomeOpen} onOpenChange={(open) => { if (!open) enter(false); }}>
        <DialogContent className="max-w-[calc(100%-2rem)] gap-6 rounded-lg border-primary/25 bg-surface p-7 shadow-elevated sm:max-w-md sm:p-10 [&>button]:hidden motion-reduce:animate-none">
          <BrandLogo animated className="mx-auto w-52 max-w-full" />
          <div className="space-y-3 text-center">
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary"><Headphones className="size-5" /></div>
            <DialogTitle className="text-2xl tracking-normal">Tu historia comienza aquí.</DialogTitle>
            <DialogDescription>Bienvenido a IMPACTO RP</DialogDescription>
          </div>
          <div className="grid gap-3">
            <Button size="lg" className="h-12" onClick={() => enter(true)}><Music2 /> Entrar con música</Button>
            <Button size="lg" variant="outline" className="h-12" onClick={() => enter(false)}><VolumeX /> Entrar sin música</Button>
          </div>
        </DialogContent>
      </Dialog>
      {ready && !welcomeOpen && (
        <div className="fixed bottom-4 left-4 z-40 flex h-12 max-w-[calc(100%-2rem)] items-center gap-2 rounded-lg border border-border bg-surface px-2 shadow-elevated" role="group" aria-label="Música de fondo">
          <Button variant="ghost" size="icon" aria-label={playing ? "Pausar música" : "Reproducir música"} title={playing ? "Pausar música" : "Reproducir música"}
            onClick={() => { if (playing) audioRef.current?.pause(); else void playMusic(); }}>
            {playing ? <Pause className="text-primary" /> : <Play />}
          </Button>
          <Volume2 className="size-4 text-muted-foreground" aria-hidden />
          <input type="range" min="0" max="100" step="1" value={Math.round(volume * 100)}
            onChange={(event) => setVolume(Number(event.target.value) / 100)} aria-label="Volumen de música"
            className="w-20 cursor-pointer accent-primary" />
        </div>
      )}
    </>
  );
}