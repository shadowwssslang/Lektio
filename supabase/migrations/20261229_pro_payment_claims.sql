-- Lektio Pro Payment Claims (2026-12-29)
-- Service-role read/write only. Users submit/read own via /api/membership/claim;
-- admins review & approve/reject via /api/admin/claims.

CREATE TABLE IF NOT EXISTS public.pro_payment_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  plan_code text NOT NULL CHECK (plan_code IN ('M1', 'Q1', 'H1', 'Y1', 'LT')),
  tier text NOT NULL CHECK (tier IN ('pro', 'lifetime')),
  duration_days integer CHECK (duration_days IN (30, 90, 180, 365) OR duration_days IS NULL),
  amount_cny integer NOT NULL CHECK (amount_cny > 0),
  payer_note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  redeemed_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_pro_payment_claims_status_created
  ON public.pro_payment_claims (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pro_payment_claims_user_created
  ON public.pro_payment_claims (user_id, created_at DESC);

ALTER TABLE public.pro_payment_claims ENABLE ROW LEVEL SECURITY;

-- No anon / authenticated policies: strictly accessible via service_role in backend APIs.
REVOKE ALL ON TABLE public.pro_payment_claims FROM anon, authenticated;
GRANT ALL ON TABLE public.pro_payment_claims TO service_role;
