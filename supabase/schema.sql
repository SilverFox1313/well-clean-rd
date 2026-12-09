-- Esquema completo de Supabase para Well Clean RD
-- Ejecutar en el SQL Editor del proyecto Supabase.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabla principal de solicitudes y citas
CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  client_name text NOT NULL CHECK (char_length(client_name) BETWEEN 1 AND 100),
  client_phone text NOT NULL DEFAULT '' CHECK (char_length(client_phone) <= 30),
  service_id text NOT NULL CHECK (char_length(service_id) <= 64),
  service_name text NOT NULL CHECK (char_length(service_name) <= 140),
  size_label text NOT NULL CHECK (char_length(size_label) <= 140),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 200),
  zone_id text NOT NULL CHECK (char_length(zone_id) <= 64),
  zone_name text NOT NULL CHECK (char_length(zone_name) <= 140),
  sector_or_address text NOT NULL DEFAULT '' CHECK (char_length(sector_or_address) <= 160),
  estimated_display text NOT NULL DEFAULT 'Cotización por confirmar' CHECK (char_length(estimated_display) <= 120),
  has_pet_addon boolean NOT NULL DEFAULT false,
  date_iso text NOT NULL CHECK (date_iso ~ '^\d{4}-\d{2}-\d{2}$'),
  time_slot_id text NULL CHECK (time_slot_id IS NULL OR time_slot_id ~ '^\d{4}-\d{2}-\d{2}_\d{2}:00$'),
  time_label text NULL CHECK (time_label IS NULL OR char_length(time_label) <= 24),
  status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'confirmada', 'cancelada')),
  source text NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'whatsapp', 'instagram', 'otro')),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500)
);

-- Índice único parcial: garantiza a nivel atómico de base de datos que no existan
-- dos citas activas (pendiente/confirmada) en el mismo bloque horario.
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_unique_active_slot
  ON public.appointments (time_slot_id)
  WHERE (status <> 'cancelada' AND time_slot_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_appointments_date_iso
  ON public.appointments (date_iso);

-- 2. Días bloqueados completos (feriados o días sin disponibilidad)
CREATE TABLE IF NOT EXISTS public.blocked_days (
  date_iso text PRIMARY KEY CHECK (date_iso ~ '^\d{4}-\d{2}-\d{2}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Bloques horarios bloqueados manualmente desde /admin
CREATE TABLE IF NOT EXISTS public.blocked_slots (
  slot_id text PRIMARY KEY CHECK (slot_id ~ '^\d{4}-\d{2}-\d{2}_\d{2}:00$'),
  date_iso text NOT NULL CHECK (date_iso ~ '^\d{4}-\d{2}-\d{2}$'),
  time_24 text NOT NULL CHECK (time_24 ~ '^\d{2}:00$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blocked_slots_date_iso
  ON public.blocked_slots (date_iso);

-- 4. Almacén compartido de rate limiting (accesible únicamente desde el servidor vía service_role)
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key text PRIMARY KEY CHECK (char_length(bucket_key) <= 128),
  attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  reset_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at
  ON public.rate_limits (reset_at);

-- 5. Tabla de testimonios de clientes con moderación previa
CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  client_name text NOT NULL CHECK (char_length(client_name) BETWEEN 2 AND 80),
  service text NOT NULL CHECK (char_length(service) BETWEEN 2 AND 140),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(comment) BETWEEN 10 AND 600),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected'))
);

CREATE INDEX IF NOT EXISTS idx_testimonials_status_created
  ON public.testimonials (status, created_at DESC);

-- 6. Row Level Security (RLS)
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

-- Ninguna política para `anon` o `authenticated` sobre `appointments` ni `rate_limits`:
-- los datos personales (PII) y buckets de rate limit solo son accesibles desde el servidor usando SUPABASE_SERVICE_ROLE_KEY.
REVOKE ALL ON TABLE public.appointments FROM anon, authenticated;
REVOKE ALL ON TABLE public.rate_limits FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.testimonials FROM anon, authenticated;
GRANT SELECT ON TABLE public.testimonials TO anon, authenticated;

-- Lectura pública controlada únicamente de días y bloques horarios cerrados (sin PII)
DROP POLICY IF EXISTS "public_read_blocked_days" ON public.blocked_days;
CREATE POLICY "public_read_blocked_days"
  ON public.blocked_days
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "public_read_blocked_slots" ON public.blocked_slots;
CREATE POLICY "public_read_blocked_slots"
  ON public.blocked_slots
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Lectura pública exclusiva de testimonios aprobados; envío y moderación pasan por rutas API autoritativas
DROP POLICY IF EXISTS "public_read_approved_testimonials" ON public.testimonials;
CREATE POLICY "public_read_approved_testimonials"
  ON public.testimonials
  FOR SELECT
  TO anon, authenticated
  USING (status = 'approved');

-- 7. Función RPC pública segura que expone únicamente los IDs de horarios ocupados (sin PII)
CREATE OR REPLACE FUNCTION public.get_booked_slot_ids()
RETURNS TABLE (time_slot_id text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.time_slot_id
  FROM public.appointments AS a
  WHERE a.status <> 'cancelada'
    AND a.time_slot_id IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.get_booked_slot_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_booked_slot_ids() TO anon, authenticated;

-- 8. Función RPC atómica para rate limiting distribuido (solo ejecutable por service_role)
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket_key text,
  p_max_attempts integer,
  p_window_ms integer
)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_window interval := (GREATEST(1000, p_window_ms) || ' milliseconds')::interval;
  v_count integer;
  v_reset_at timestamptz;
BEGIN
  DELETE FROM public.rate_limits
  WHERE reset_at < v_now - interval '1 day';

  INSERT INTO public.rate_limits (bucket_key, attempt_count, reset_at)
  VALUES (p_bucket_key, 1, v_now + v_window)
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    attempt_count = CASE
      WHEN public.rate_limits.reset_at <= v_now THEN 1
      ELSE public.rate_limits.attempt_count + 1
    END,
    reset_at = CASE
      WHEN public.rate_limits.reset_at <= v_now THEN v_now + v_window
      ELSE public.rate_limits.reset_at
    END
  RETURNING public.rate_limits.attempt_count, public.rate_limits.reset_at
  INTO v_count, v_reset_at;

  IF v_count > GREATEST(1, p_max_attempts) THEN
    RETURN QUERY SELECT
      false,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_reset_at - v_now)))::integer);
  ELSE
    RETURN QUERY SELECT true, 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
