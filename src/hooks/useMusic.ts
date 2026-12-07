import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { MUSIC_LIMIT } from "@/lib/music";

export function useMusic(manage = false, enabled = true) {
  return useQuery({
    queryKey: ["music", manage], enabled,
    queryFn: async () => {
      let query = supabase.from("music_tracks").select("id,slot,name,path,ready").order("slot").limit(MUSIC_LIMIT);
      if (!manage) query = query.eq("ready", true);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

export async function playableMusic() {
  const { data, error } = await supabase.from("music_tracks").select("id,name,path").eq("ready", true).order("slot").limit(MUSIC_LIMIT);
  if (error) throw error;
  if (!data.length) return [];
  const signed = await supabase.storage.from("musica").createSignedUrls(data.map(t => t.path), 86400);
  if (signed.error) throw signed.error;
  return data.map(track => {
    const url = signed.data?.find(s => s.path === track.path)?.signedUrl;
    if (!url) throw new Error("No se pudo cargar el audio.");
    return { ...track, url };
  });
}