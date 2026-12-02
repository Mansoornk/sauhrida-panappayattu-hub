CREATE OR REPLACE FUNCTION public.guard_reserved_priority_desk() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('priority-month:' || NEW.month::text, 0));
  IF EXISTS (SELECT 1 FROM public.priority_requests r WHERE r.status = 'approved' AND r.assigned_month = NEW.month AND r.assigned_event_no = NEW.event_no AND (r.member_id IS DISTINCT FROM NEW.recipient_member_id OR NEW.selection_type <> 'priority')) THEN
    RAISE EXCEPTION 'This desk is reserved for an approved priority request';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_reserved_priority_desk() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_reserved_priority_desk() TO service_role;
CREATE TRIGGER reserved_priority_desk_guard BEFORE INSERT OR UPDATE ON public.payatt_events FOR EACH ROW EXECUTE FUNCTION public.guard_reserved_priority_desk();
CREATE OR REPLACE FUNCTION public.release_deleted_priority_desk() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.priority_requests SET status = 'withdrawn', assigned_month = NULL, assigned_event_no = NULL, updated_at = now()
  WHERE status = 'approved' AND member_id = OLD.recipient_member_id AND assigned_month = OLD.month;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.release_deleted_priority_desk() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_deleted_priority_desk() TO service_role;
CREATE TRIGGER release_priority_desk AFTER DELETE ON public.payatt_events FOR EACH ROW EXECUTE FUNCTION public.release_deleted_priority_desk();