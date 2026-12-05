ALTER TABLE public.payatt_events ADD COLUMN desk_verified_by uuid REFERENCES public.members(id);
ALTER TABLE public.payatt_events ADD COLUMN desk_verified_at timestamp with time zone;
ALTER TABLE public.payatt_events ADD COLUMN admin_approved_at timestamp with time zone;

UPDATE public.payatt_events AS e
SET admin_approved_at = m.published_at
FROM public.payatt_months AS m
WHERE m.month = e.month AND m.ledger_published = true AND m.published_at IS NOT NULL;

COMMENT ON COLUMN public.payatt_events.desk_verified_by IS 'Recipient member who signed off all verified payments on this desk';
COMMENT ON COLUMN public.payatt_events.desk_verified_at IS 'Recipient sign-off time for this desk ledger';
COMMENT ON COLUMN public.payatt_events.admin_approved_at IS 'Admin final approval and publication time for this desk ledger';