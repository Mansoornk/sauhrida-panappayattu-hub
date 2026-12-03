ALTER TABLE public.payatt_months ADD COLUMN IF NOT EXISTS overdue_alerts_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.payatt_months ADD COLUMN IF NOT EXISTS overdue_alert_last_date date;