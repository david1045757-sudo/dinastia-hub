ALTER POLICY user_ranks_read ON public.user_ranks TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_perm((select auth.uid()), 'admin.users')));
ALTER POLICY ranks_read_all ON public.ranks TO authenticated USING (
  (select public.has_perm((select auth.uid()), 'admin.ranks'))
  OR (select public.has_perm((select auth.uid()), 'admin.users'))
  OR id IN (SELECT rank_id FROM public.user_ranks WHERE user_id = (select auth.uid()))
);
ALTER POLICY profiles_read ON public.profiles TO authenticated USING (
  id = (select auth.uid())
  OR (select public.has_perm((select auth.uid()), 'admin.users'))
  OR (select public.has_perm((select auth.uid()), 'admin.logs'))
  OR EXISTS (
    SELECT 1 FROM public.tickets t
    WHERE (t.user_id = (select auth.uid()) OR (select public.has_perm((select auth.uid()), 'tickets.view_all')))
      AND (t.user_id = profiles.id OR t.claimed_by = profiles.id
        OR EXISTS (SELECT 1 FROM public.ticket_messages tm WHERE tm.ticket_id = t.id AND tm.user_id = profiles.id))
  )
  OR ((select public.has_perm((select auth.uid()), 'staff.activity')) AND EXISTS (
    SELECT 1 FROM public.shifts s WHERE s.user_id = profiles.id
  ))
);
REVOKE SELECT ON public.profiles, public.ranks, public.user_ranks FROM anon;
CREATE INDEX IF NOT EXISTS tickets_user_id_idx ON public.tickets (user_id);
CREATE INDEX IF NOT EXISTS tickets_claimed_by_idx ON public.tickets (claimed_by);
CREATE INDEX IF NOT EXISTS ticket_messages_ticket_user_idx ON public.ticket_messages (ticket_id, user_id);
CREATE INDEX IF NOT EXISTS ticket_messages_user_id_idx ON public.ticket_messages (user_id);
CREATE INDEX IF NOT EXISTS shifts_user_id_idx ON public.shifts (user_id);
CREATE INDEX IF NOT EXISTS user_ranks_rank_id_idx ON public.user_ranks (rank_id);
CREATE OR REPLACE FUNCTION public.is_username_available(_username text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN _username ~ '^[A-Za-z0-9_]{3,20}$'
    THEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(_username))
    ELSE false END;
$$;
REVOKE ALL ON FUNCTION public.is_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.is_username_available(text) IS 'Registration-only availability check. Returns a boolean, never profile records.';