import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export function useRegulations(administration = false) {
  const { user, hasPerm } = useAuth();
  return useQuery({
    queryKey: ["regulations", administration ? user?.id : "published"],
    enabled: !administration || Boolean(user && hasPerm("news.manage")),
    queryFn: async () => {
      let query = supabase.from("regulations").select("*").order("sort_order").order("created_at");
      if (!administration) query = query.eq("published", true);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}