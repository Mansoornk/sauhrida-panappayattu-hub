ALTER TABLE public.payatt_months ADD COLUMN lottery_desk_slots text;

UPDATE public.payatt_months AS m
SET lottery_desk_slots = CASE
  WHEN m.month = '2026-10-01' AND NOT EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = m.month) THEN 'desk_1'
  WHEN NOT EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = m.month) THEN 'both'
  WHEN NOT EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = m.month AND e.selection_type = 'lottery') THEN 'none'
  WHEN EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = m.month AND e.event_no = 1 AND e.selection_type = 'lottery')
   AND EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = m.month AND e.event_no = 2 AND e.selection_type = 'lottery') THEN 'both'
  WHEN EXISTS (SELECT 1 FROM public.payatt_events e WHERE e.month = m.month AND e.event_no = 1 AND e.selection_type = 'lottery') THEN 'desk_1'
  ELSE 'desk_2'
END;

ALTER TABLE public.payatt_months ALTER COLUMN lottery_desk_slots SET DEFAULT 'both';
ALTER TABLE public.payatt_months ALTER COLUMN lottery_desk_slots SET NOT NULL;
ALTER TABLE public.payatt_months ADD CONSTRAINT payatt_months_lottery_desk_slots_check CHECK (lottery_desk_slots IN ('desk_1', 'desk_2', 'both', 'none'));