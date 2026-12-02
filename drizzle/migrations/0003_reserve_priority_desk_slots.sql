ALTER TABLE public.priority_requests ADD COLUMN IF NOT EXISTS assigned_event_no integer CHECK (assigned_event_no IN (1, 2));
UPDATE public.priority_requests r SET assigned_event_no = e.event_no FROM public.payatt_events e WHERE r.status = 'approved' AND r.assigned_month = e.month AND r.member_id = e.recipient_member_id AND r.assigned_event_no IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS priority_one_approval_per_member ON public.priority_requests(member_id) WHERE status = 'approved';
CREATE UNIQUE INDEX IF NOT EXISTS priority_one_reservation_per_desk ON public.priority_requests(assigned_month, assigned_event_no) WHERE status = 'approved' AND assigned_event_no IS NOT NULL;
CREATE OR REPLACE FUNCTION public.guard_priority_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE slot integer; max_slots integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('priority-member:' || NEW.member_id::text, 0));
  IF NEW.status = 'submitted' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    IF EXISTS (SELECT 1 FROM public.members WHERE id = NEW.member_id AND has_conducted) OR EXISTS (SELECT 1 FROM public.payatt_events WHERE recipient_member_id = NEW.member_id) OR EXISTS (SELECT 1 FROM public.priority_requests WHERE member_id = NEW.member_id AND status = 'approved' AND id <> NEW.id) THEN
      RAISE EXCEPTION 'A Payattu Desk has already been allotted or approved for you';
    END IF;
  END IF;
  IF NEW.status = 'approved' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
    IF NEW.assigned_month IS NULL THEN RAISE EXCEPTION 'Choose a priority slot month'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('priority-month:' || NEW.assigned_month::text, 0));
    IF EXISTS (SELECT 1 FROM public.members WHERE id = NEW.member_id AND has_conducted) OR EXISTS (SELECT 1 FROM public.payatt_events WHERE recipient_member_id = NEW.member_id) THEN RAISE EXCEPTION 'This member has already been allotted a Payattu Desk'; END IF;
    max_slots := CASE WHEN NEW.assigned_month = '2026-10-01' THEN 1 ELSE 2 END;
    SELECT n INTO slot FROM generate_series(1, max_slots) n
    WHERE NOT EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = NEW.assigned_month AND e.event_no = n AND e.recipient_member_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM public.priority_requests r WHERE r.assigned_month = NEW.assigned_month AND r.status = 'approved' AND r.id <> NEW.id AND r.assigned_event_no = n)
    ORDER BY n LIMIT 1;
    IF slot IS NULL THEN RAISE EXCEPTION 'This month has no vacant Payattu Desk. Choose another month'; END IF;
    NEW.assigned_event_no := slot;
  ELSIF NEW.status <> 'approved' THEN
    NEW.assigned_event_no := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_priority_request() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_priority_request() TO service_role;
CREATE TRIGGER priority_request_guard BEFORE INSERT OR UPDATE ON public.priority_requests FOR EACH ROW EXECUTE FUNCTION public.guard_priority_request();