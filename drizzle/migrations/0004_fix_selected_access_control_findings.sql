-- Keep usernames unique without exposing an anonymous availability oracle.
CREATE UNIQUE INDEX profiles_username_normalized_uq ON public.profiles (lower(username));
REVOKE ALL ON FUNCTION public.is_username_available(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO service_role;
COMMENT ON FUNCTION public.is_username_available(text) IS 'Server-only username check. Public registration relies on the case-insensitive unique index without exposing account existence.';

-- Internal permission evaluation for trusted security-definer functions only.
CREATE OR REPLACE FUNCTION public.has_perm_internal(_user_id uuid, _perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_ranks ur
    JOIN public.ranks r ON r.id = ur.rank_id
    WHERE ur.user_id = _user_id
      AND (r.permissions @> ARRAY['*'] OR r.permissions @> ARRAY[_perm])
  );
$$;
REVOKE ALL ON FUNCTION public.has_perm_internal(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_perm_internal(uuid, text) TO service_role;

-- Public callers can evaluate only their own permissions.
CREATE OR REPLACE FUNCTION public.has_perm(_user_id uuid, _perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(_user_id = auth.uid(), false)
    AND public.has_perm_internal(_user_id, _perm);
$$;
REVOKE ALL ON FUNCTION public.has_perm(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_perm(uuid, text) TO authenticated, service_role;

-- Anonymous published-content reads must not invoke the authenticated permission function.
DROP POLICY news_read ON public.news;
CREATE POLICY news_read_public ON public.news
  FOR SELECT TO anon USING (published);
CREATE POLICY news_read_authenticated ON public.news
  FOR SELECT TO authenticated
  USING (published OR public.has_perm((SELECT auth.uid()), 'news.manage'));

DROP POLICY regulations_read ON public.regulations;
CREATE POLICY regulations_read_public ON public.regulations
  FOR SELECT TO anon USING (published);
CREATE POLICY regulations_read_authenticated ON public.regulations
  FOR SELECT TO authenticated
  USING (published OR public.has_perm((SELECT auth.uid()), 'news.manage'));

-- Preserve collaborator checks inside the existing ticket access RPCs.
CREATE OR REPLACE FUNCTION public.set_ticket_reply_access(_ticket_id uuid, _user_id uuid, _allowed boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t public.tickets%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.tickets WHERE id = _ticket_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR t.claimed_by IS DISTINCT FROM auth.uid()
     OR NOT public.has_perm(auth.uid(), 'tickets.view_all')
     OR NOT public.has_perm(auth.uid(), 'tickets.reply') THEN
    RAISE EXCEPTION 'Solo el encargado puede gestionar el acceso a este ticket.';
  END IF;
  IF _allowed THEN
    IF t.status = 'cerrado' OR _user_id = auth.uid() OR NOT public.is_staff(_user_id)
       OR NOT public.has_perm_internal(_user_id, 'tickets.reply')
       OR NOT public.has_perm_internal(_user_id, 'tickets.view_all') THEN
      RAISE EXCEPTION 'Selecciona otro miembro del staff con permisos de soporte.';
    END IF;
    INSERT INTO public.ticket_reply_access(ticket_id, user_id, granted_by)
    VALUES (_ticket_id, _user_id, auth.uid())
    ON CONFLICT (ticket_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM public.ticket_reply_access WHERE ticket_id = _ticket_id AND user_id = _user_id;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_ticket_reply_access(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_ticket_reply_access(uuid, uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_ticket_reply_access(_ticket_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t public.tickets%ROWTYPE; manager boolean;
BEGIN
  SELECT * INTO t FROM public.tickets WHERE id = _ticket_id;
  IF NOT FOUND OR auth.uid() IS NULL
     OR NOT (t.user_id = auth.uid() OR public.has_perm(auth.uid(), 'tickets.view_all')) THEN
    RAISE EXCEPTION 'No tienes acceso a este ticket.';
  END IF;
  manager := t.claimed_by = auth.uid()
    AND public.has_perm(auth.uid(), 'tickets.reply')
    AND public.has_perm(auth.uid(), 'tickets.view_all');
  RETURN jsonb_build_object(
    'can_reply', public.can_write_ticket_message(_ticket_id, false),
    'can_internal', public.can_write_ticket_message(_ticket_id, true),
    'can_manage', COALESCE(manager, false),
    'is_dueno', public.is_ticket_owner_rank(auth.uid()),
    'claimed_by', t.claimed_by,
    'status', t.status,
    'staff', CASE WHEN manager THEN COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'username', p.username,
        'allowed', EXISTS (
          SELECT 1 FROM public.ticket_reply_access a
          WHERE a.ticket_id = _ticket_id AND a.user_id = p.id
        )
      ))
      FROM public.profiles p
      WHERE p.id <> auth.uid()
        AND public.is_staff(p.id)
        AND public.has_perm_internal(p.id, 'tickets.reply')
        AND public.has_perm_internal(p.id, 'tickets.view_all')
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_ticket_reply_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ticket_reply_access(uuid) TO authenticated, service_role;

-- Shift timestamps are authoritative server values, never client-supplied work hours.
CREATE OR REPLACE FUNCTION public.guard_shift_times()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.started_at := now();
    NEW.ends_at := NEW.started_at + interval '2 hours';
    NEW.ended_at := NULL;
    NEW.end_reason := NULL;
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.started_at IS DISTINCT FROM OLD.started_at
     OR NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
    RAISE EXCEPTION 'Las horas de inicio y límite de un turno no se pueden modificar.';
  END IF;
  IF OLD.ended_at IS NOT NULL OR NEW.ended_at IS NULL THEN
    RAISE EXCEPTION 'Un turno finalizado no se puede reabrir ni modificar.';
  END IF;

  NEW.ended_at := LEAST(now(), OLD.ends_at);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_shift_times() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_shift_times() TO service_role;
CREATE TRIGGER shifts_guard_times
  BEFORE INSERT OR UPDATE ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.guard_shift_times();

-- Own history requires a current staff permission; all-history and all-open views are separate.
DROP POLICY shifts_select ON public.shifts;
CREATE POLICY shifts_select ON public.shifts
  FOR SELECT TO authenticated
  USING (
    (
      user_id = (SELECT auth.uid())
      AND (
        public.has_perm((SELECT auth.uid()), 'staff.shift')
        OR public.has_perm((SELECT auth.uid()), 'staff.activity')
        OR public.has_perm((SELECT auth.uid()), 'staff.history_all')
      )
    )
    OR (ended_at IS NULL AND public.has_perm((SELECT auth.uid()), 'staff.activity'))
    OR (ended_at IS NOT NULL AND public.has_perm((SELECT auth.uid()), 'staff.history_all'))
  );

-- Ticket owners create and reply, but only authorized staff can change ticket state.
DROP POLICY tickets_update_own ON public.tickets;

-- Rank managers cannot grant permissions they do not hold or escalate their own rank.
CREATE OR REPLACE FUNCTION public.guard_rank_privileges()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_permissions text[];
BEGIN
  IF auth.uid() IS NULL OR auth.role() = 'service_role'
     OR public.has_perm_internal(auth.uid(), '*') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.slug = 'dueno' THEN
      RAISE EXCEPTION 'Solo un Dueño puede modificar el rango de Dueño.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.slug = 'dueno' THEN
    RAISE EXCEPTION 'Solo un Dueño puede modificar el rango de Dueño.';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.permissions IS DISTINCT FROM OLD.permissions
     AND EXISTS (
       SELECT 1 FROM public.user_ranks ur
       WHERE ur.user_id = auth.uid() AND ur.rank_id = OLD.id
     ) THEN
    RAISE EXCEPTION 'No puedes cambiar los permisos de tu propio rango.';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT permission), '{}'::text[])
  INTO actor_permissions
  FROM public.user_ranks ur
  JOIN public.ranks r ON r.id = ur.rank_id
  CROSS JOIN LATERAL unnest(r.permissions) AS permission
  WHERE ur.user_id = auth.uid();

  IF NOT (NEW.permissions <@ actor_permissions) THEN
    RAISE EXCEPTION 'No puedes otorgar permisos que tu cuenta no posee.';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_rank_privileges() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_rank_privileges() TO service_role;
CREATE TRIGGER ranks_guard_privileges
  BEFORE INSERT OR UPDATE OR DELETE ON public.ranks
  FOR EACH ROW EXECUTE FUNCTION public.guard_rank_privileges();

-- User administrators cannot change their own assignment or assign/remove full-control ranks.
CREATE OR REPLACE FUNCTION public.guard_user_rank_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.role() = 'service_role'
     OR public.has_perm_internal(auth.uid(), '*') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF (TG_OP IN ('INSERT', 'UPDATE') AND NEW.user_id = auth.uid())
     OR (TG_OP IN ('UPDATE', 'DELETE') AND OLD.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'No puedes cambiar tu propio rango.';
  END IF;

  IF (TG_OP IN ('INSERT', 'UPDATE') AND EXISTS (
       SELECT 1 FROM public.ranks r
       WHERE r.id = NEW.rank_id AND (r.slug = 'dueno' OR r.permissions @> ARRAY['*'])
     ))
     OR (TG_OP IN ('UPDATE', 'DELETE') AND EXISTS (
       SELECT 1 FROM public.ranks r
       WHERE r.id = OLD.rank_id AND (r.slug = 'dueno' OR r.permissions @> ARRAY['*'])
     )) THEN
    RAISE EXCEPTION 'Solo un Dueño puede asignar o retirar un rango con acceso total.';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE ALL ON FUNCTION public.guard_user_rank_assignment() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_user_rank_assignment() TO service_role;
CREATE TRIGGER user_ranks_guard_assignment
  BEFORE INSERT OR UPDATE OR DELETE ON public.user_ranks
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_rank_assignment();