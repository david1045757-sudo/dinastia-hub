import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MUSIC_LIMIT } from "./music";

export async function publishedMusic() {
  const { data, error } = await supabaseAdmin.from("music_tracks")
    .select("id,name,path").eq("ready", true).order("slot").limit(MUSIC_LIMIT);
  if (error) throw new Error("No se pudo cargar la música.");
  if (!data.length) return [];
  const signed = await supabaseAdmin.storage.from("musica")
    .createSignedUrls(data.map(track => track.path), 3600);
  if (signed.error) throw new Error("No se pudo cargar el audio.");
  return data.map(track => {
    const url = signed.data?.find(item => item.path === track.path)?.signedUrl;
    if (!url) throw new Error("No se pudo cargar el audio.");
    return { id: track.id, name: track.name, url };
  });
}