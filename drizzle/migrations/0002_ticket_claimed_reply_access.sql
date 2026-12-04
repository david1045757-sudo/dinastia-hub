CREATE TABLE public.ticket_reply_access (
 ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 granted_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (ticket_id, user_id)
);
GRANT SELECT ON public.ticket_reply_access TO authenticated;
GRANT ALL ON public.ticket_reply_access TO service_role;
ALTER TABLE public.ticket_reply_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY ticket_reply_access_read ON public.ticket_reply_access FOR SELECT TO authenticated
 USING (user_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND t.claimed_by = (select auth.uid())));
CREATE INDEX ticket_reply_access_user_idx ON public.ticket_reply_access(user_id, ticket_id);

CREATE FUNCTION public.is_ticket_owner_rank(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_ranks ur JOIN public.ranks r ON r.id = ur.rank_id WHERE ur.user_id = _user_id AND r.slug = 'dueno');
$$;
REVOKE ALL ON FUNCTION public.is_ticket_owner_rank(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_ticket_owner_rank(uuid) TO authenticated, service_role;

CREATE FUNCTION public.can_write_ticket_message(_ticket_id uuid, _internal boolean) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.tickets t WHERE t.id = _ticket_id AND t.status <> 'cerrado' AND (
   (NOT _internal AND t.user_id = (select auth.uid())) OR
   ((public.is_ticket_owner_rank((select auth.uid())) OR
     (public.has_perm((select auth.uid()), 'tickets.view_all') AND public.has_perm((select auth.uid()), 'tickets.reply') AND
      (t.claimed_by IS NULL OR t.claimed_by = (select auth.uid()) OR EXISTS (
       SELECT 1 FROM public.ticket_reply_access a WHERE a.ticket_id = t.id AND a.user_id = (select auth.uid()) AND a.granted_by = t.claimed_by
      )))) AND (NOT _internal OR public.has_perm((select auth.uid()), 'tickets.internal')))
  )
 );
$$;
REVOKE ALL ON FUNCTION public.can_write_ticket_message(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_ticket_message(uuid,boolean) TO authenticated, service_role;
ALTER POLICY tm_insert ON public.ticket_messages TO authenticated WITH CHECK (
 user_id = (select auth.uid()) AND public.can_write_ticket_message(ticket_id, is_internal)
);

CREATE FUNCTION public.guard_ticket_message_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 PERFORM 1 FROM public.tickets WHERE id = NEW.ticket_id FOR UPDATE;
 IF auth.role() IS DISTINCT FROM 'service_role' AND
  (NEW.user_id IS DISTINCT FROM auth.uid() OR NOT public.can_write_ticket_message(NEW.ticket_id, NEW.is_internal)) THEN
  RAISE EXCEPTION 'Solo el encargado, los Dueños y el staff autorizado pueden responder este ticket.';
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_ticket_message_access() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER ticket_messages_guard_access BEFORE INSERT ON public.ticket_messages FOR EACH ROW EXECUTE FUNCTION public.guard_ticket_message_access();

CREATE FUNCTION public.guard_ticket_claim() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
 IF TG_OP = 'INSERT' THEN
  IF NEW.claimed_by IS NOT NULL THEN RAISE EXCEPTION 'Crea el ticket sin encargado y reclámalo después.'; END IF;
 ELSIF NEW.claimed_by IS DISTINCT FROM OLD.claimed_by THEN
  IF NEW.claimed_by IS NULL THEN
   IF OLD.claimed_by IS DISTINCT FROM auth.uid() AND NOT public.is_ticket_owner_rank(auth.uid()) THEN
    RAISE EXCEPTION 'Solo el encargado o un Dueño puede liberar el ticket.';
   END IF;
  ELSIF NEW.claimed_by IS DISTINCT FROM auth.uid() OR
   NOT (public.has_perm(auth.uid(), 'tickets.claim') OR public.is_ticket_owner_rank(auth.uid())) OR
   (OLD.claimed_by IS NOT NULL AND NOT public.is_ticket_owner_rank(auth.uid())) THEN
   RAISE EXCEPTION 'Este ticket ya tiene encargado; solicita acceso o espera a que lo libere.';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_ticket_claim() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tickets_guard_claim BEFORE INSERT OR UPDATE ON public.tickets FOR EACH ROW EXECUTE FUNCTION public.guard_ticket_claim();

CREATE FUNCTION public.clear_ticket_reply_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.claimed_by IS DISTINCT FROM OLD.claimed_by THEN DELETE FROM public.ticket_reply_access WHERE ticket_id = NEW.id; END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.clear_ticket_reply_access() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tickets_clear_reply_access AFTER UPDATE ON public.tickets FOR EACH ROW EXECUTE FUNCTION public.clear_ticket_reply_access();

CREATE FUNCTION public.set_ticket_reply_access(_ticket_id uuid, _user_id uuid, _allowed boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.tickets%ROWTYPE;
BEGIN
 SELECT * INTO t FROM public.tickets WHERE id = _ticket_id FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR t.claimed_by IS DISTINCT FROM auth.uid() OR NOT public.has_perm(auth.uid(), 'tickets.view_all') OR NOT public.has_perm(auth.uid(), 'tickets.reply') THEN
  RAISE EXCEPTION 'Solo el encargado puede gestionar el acceso a este ticket.';
 END IF;
 IF _allowed THEN
  IF t.status = 'cerrado' OR _user_id = auth.uid() OR NOT public.is_staff(_user_id) OR NOT public.has_perm(_user_id, 'tickets.reply') OR NOT public.has_perm(_user_id, 'tickets.view_all') THEN
   RAISE EXCEPTION 'Selecciona otro miembro del staff con permisos de soporte.';
  END IF;
  INSERT INTO public.ticket_reply_access(ticket_id, user_id, granted_by) VALUES (_ticket_id, _user_id, auth.uid()) ON CONFLICT (ticket_id, user_id) DO NOTHING;
 ELSE
  DELETE FROM public.ticket_reply_access WHERE ticket_id = _ticket_id AND user_id = _user_id;
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_ticket_reply_access(uuid,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_ticket_reply_access(uuid,uuid,boolean) TO authenticated, service_role;

CREATE FUNCTION public.get_ticket_reply_access(_ticket_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.tickets%ROWTYPE; manager boolean;
BEGIN
 SELECT * INTO t FROM public.tickets WHERE id = _ticket_id;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT (t.user_id = auth.uid() OR public.has_perm(auth.uid(), 'tickets.view_all')) THEN
  RAISE EXCEPTION 'No tienes acceso a este ticket.';
 END IF;
 manager := t.claimed_by = auth.uid() AND public.has_perm(auth.uid(), 'tickets.reply') AND public.has_perm(auth.uid(), 'tickets.view_all');
 RETURN jsonb_build_object(
  'can_reply', public.can_write_ticket_message(_ticket_id, false),
  'can_internal', public.can_write_ticket_message(_ticket_id, true),
  'can_manage', COALESCE(manager, false),
  'is_dueno', public.is_ticket_owner_rank(auth.uid()),
  'claimed_by', t.claimed_by,
  'status', t.status,
  'staff', CASE WHEN manager THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'allowed', EXISTS(SELECT 1 FROM public.ticket_reply_access a WHERE a.ticket_id = _ticket_id AND a.user_id = p.id))) FROM public.profiles p WHERE p.id <> auth.uid() AND public.is_staff(p.id) AND public.has_perm(p.id, 'tickets.reply') AND public.has_perm(p.id, 'tickets.view_all')), '[]'::jsonb) ELSE '[]'::jsonb END
 );
END;
$$;
REVOKE ALL ON FUNCTION public.get_ticket_reply_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ticket_reply_access(uuid) TO authenticated, service_role;