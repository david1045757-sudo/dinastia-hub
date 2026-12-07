import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { MUSIC_LIMIT } from "@/lib/music";
import { getPlayableMusic } from "@/lib/music.functions";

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
  return getPlayableMusic();
}