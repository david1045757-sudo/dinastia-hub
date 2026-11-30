CREATE TABLE public.regulations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 category text NOT NULL CHECK (category IN ('general','roleplay','facciones','staff')),
 title text NOT NULL CHECK (length(btrim(title)) > 0),
 body text NOT NULL CHECK (length(btrim(body)) > 0),
 sort_order integer NOT NULL DEFAULT 0,
 published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.regulations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.regulations TO authenticated;
GRANT ALL ON public.regulations TO service_role;
ALTER TABLE public.regulations ENABLE ROW LEVEL SECURITY;
CREATE POLICY regulations_read ON public.regulations FOR SELECT TO anon, authenticated USING (published OR (select public.has_perm((select auth.uid()), 'news.manage')));
CREATE POLICY regulations_insert ON public.regulations FOR INSERT TO authenticated WITH CHECK ((select public.has_perm((select auth.uid()), 'news.manage')));
CREATE POLICY regulations_update ON public.regulations FOR UPDATE TO authenticated USING ((select public.has_perm((select auth.uid()), 'news.manage'))) WITH CHECK ((select public.has_perm((select auth.uid()), 'news.manage')));
CREATE POLICY regulations_delete ON public.regulations FOR DELETE TO authenticated USING ((select public.has_perm((select auth.uid()), 'news.manage')));
CREATE TRIGGER regulations_updated_at BEFORE UPDATE ON public.regulations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();