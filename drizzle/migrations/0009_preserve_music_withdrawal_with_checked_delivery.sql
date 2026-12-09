CREATE OR REPLACE FUNCTION public.guard_music_track() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
IF TG_OP='DELETE' THEN IF EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='musica' AND o.name=OLD.path) THEN RAISE EXCEPTION 'Remove audio file before deleting track'; END IF; RETURN OLD; END IF;
IF TG_OP='UPDATE' AND (NEW.slot<>OLD.slot OR NEW.id<>OLD.id OR NEW.path<>OLD.path) THEN RAISE EXCEPTION 'Track identity cannot change'; END IF;
IF NEW.ready AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='musica' AND o.name=NEW.path AND o.metadata->>'mimetype' IN ('audio/mpeg','audio/mp3')) THEN RAISE EXCEPTION 'Upload an MP3 before publishing'; END IF;
RETURN NEW; END $$;