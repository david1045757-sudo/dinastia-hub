CREATE OR REPLACE FUNCTION public.guard_ticket_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
 IF NEW.status IS DISTINCT FROM OLD.status THEN
  IF NOT public.has_perm(auth.uid(), 'tickets.close') AND NOT (
   OLD.status = 'abierto' AND NEW.status = 'en_proceso'
   AND OLD.claimed_by IS NULL AND NEW.claimed_by = auth.uid()
   AND public.has_perm(auth.uid(), 'tickets.claim')
  ) THEN
   RAISE EXCEPTION 'No tienes permiso para cambiar el estado del ticket.';
  END IF;
  IF NEW.status = 'cerrado' THEN
   NEW.closed_at := now(); NEW.closed_by := auth.uid();
  ELSE
   NEW.closed_at := NULL; NEW.closed_by := NULL;
  END IF;
 ELSIF NEW.closed_at IS DISTINCT FROM OLD.closed_at OR NEW.closed_by IS DISTINCT FROM OLD.closed_by THEN
  RAISE EXCEPTION 'Los datos de cierre se generan al cambiar el estado.';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER tickets_guard_status BEFORE UPDATE ON public.tickets FOR EACH ROW EXECUTE FUNCTION public.guard_ticket_status();

CREATE OR REPLACE FUNCTION public.guard_rank_staff_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.role() = 'service_role' OR auth.uid() IS NULL OR public.is_ticket_owner_rank(auth.uid()) THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' THEN
  IF NEW.is_staff IS NOT DISTINCT FROM OLD.is_staff THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.user_ranks WHERE user_id = auth.uid() AND rank_id = OLD.id) THEN
   RAISE EXCEPTION 'No puedes cambiar la condición de staff de tu propio rango.';
  END IF;
 END IF;
 IF NEW.is_staff AND NOT EXISTS (
  SELECT 1 FROM public.user_ranks ur JOIN public.ranks r ON r.id = ur.rank_id
  WHERE ur.user_id = auth.uid() AND r.is_staff
 ) THEN
  RAISE EXCEPTION 'Solo un gestor que ya es staff puede otorgar la condición de staff.';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER ranks_guard_staff_status BEFORE INSERT OR UPDATE ON public.ranks FOR EACH ROW EXECUTE FUNCTION public.guard_rank_staff_status();

CREATE OR REPLACE FUNCTION public.guard_music_track() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
  IF EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'musica' AND o.name = OLD.path) THEN
   RAISE EXCEPTION 'Remove audio file before deleting track';
  END IF;
  RETURN OLD;
 END IF;
 IF TG_OP = 'UPDATE' THEN
  IF NEW.slot <> OLD.slot OR NEW.id <> OLD.id OR NEW.path <> OLD.path THEN
   RAISE EXCEPTION 'Track identity cannot change';
  END IF;
  IF OLD.ready AND NOT NEW.ready AND EXISTS (
   SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'musica' AND o.name = OLD.path
  ) THEN
   RAISE EXCEPTION 'Elimina el archivo antes de retirar una canción publicada.';
  END IF;
 END IF;
 IF NEW.ready AND NOT EXISTS (
  SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'musica' AND o.name = NEW.path
   AND o.metadata->>'mimetype' IN ('audio/mpeg','audio/mp3')
 ) THEN
  RAISE EXCEPTION 'Upload an MP3 before publishing';
 END IF;
 RETURN NEW;
END; $$;