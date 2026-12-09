import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MUSIC_LIMIT } from "./music";
import { z } from "zod";

export async function publishedMusic() {
  const { data, error } = await supabaseAdmin.from("music_tracks")
    .select("id,name").eq("ready", true).order("slot").limit(MUSIC_LIMIT);
  if (error) throw new Error("No se pudo cargar la música.");
  if (!data.length) return [];
  return data.map(track => ({ ...track, url: `/api/public/music/${track.id}` }));
}

// Public audio is authorized against the current published row on EVERY request.
// Never redirect to storage or return reusable signed storage credentials.
export async function servePublishedMusic(id: string, request: Request) {
  const responseHeaders = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  const unavailable = (status: number) => new Response(null, { status, headers: responseHeaders });
  if (!z.string().uuid().safeParse(id).success) return unavailable(404);
  const range = request.headers.get("range");
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return unavailable(416);
  const { data: track, error } = await supabaseAdmin.from("music_tracks")
    .select("path").eq("id", id).eq("ready", true).maybeSingle();
  if (error) return unavailable(503);
  if (!track) return unavailable(404);

  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  const base = process.env["SUPABASE_URL"];
  if (!key || !base) return unavailable(503);
  const headers = new Headers({ apikey: key });
  if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
  if (range) headers.set("Range", range);
  let audio: Response;
  try {
    const path = track.path.split("/").map(encodeURIComponent).join("/");
    audio = await fetch(`${base}/storage/v1/object/authenticated/musica/${path}`, {
      headers, cache: "no-store", redirect: "error", signal: request.signal,
    });
  } catch { return unavailable(503); }
  if (!audio.ok) {
    await audio.body?.cancel();
    return unavailable(audio.status === 416 ? 416 : 404);
  }
  // Close the authorization window while fetching upstream headers.
  const current = await supabaseAdmin.from("music_tracks").select("id")
    .eq("id", id).eq("ready", true).eq("path", track.path).maybeSingle();
  if (current.error || !current.data) {
    await audio.body?.cancel();
    return unavailable(current.error ? 503 : 404);
  }
  responseHeaders.set("Content-Type", "audio/mpeg");
  responseHeaders.set("Accept-Ranges", "bytes");
  for (const name of ["content-length", "content-range"]) {
    const value = audio.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(audio.body, { status: audio.status, headers: responseHeaders });
}