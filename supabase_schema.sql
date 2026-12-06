-- Jalankan SQL ini di Supabase -> SQL Editor (cukup 1 kali)
CREATE TABLE IF NOT EXISTS public.warung_store (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  warung_name TEXT NOT NULL DEFAULT 'Warung Berkah',
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.warung_store ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own warung store" ON public.warung_store;
CREATE POLICY "Users manage own warung store"
ON public.warung_store
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
