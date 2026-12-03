ALTER TABLE public.members ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
CREATE INDEX IF NOT EXISTS members_last_seen_active ON public.members(last_seen_at) WHERE removed_at IS NULL;