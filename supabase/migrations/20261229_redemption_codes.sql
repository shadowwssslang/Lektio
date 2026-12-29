-- Lektio Membership Redemption Codes (2026-12-29)
-- Service-role write/read only. Users redeem via POST /api/membership/redeem.

CREATE TABLE IF NOT EXISTS public.redemption_codes (
  code text PRIMARY KEY,
  tier text NOT NULL CHECK (tier IN ('pro', 'lifetime')),
  duration_days integer CHECK (duration_days IN (30, 90, 180, 365) OR duration_days IS NULL),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'revoked')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  redeemed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  redeemed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_redemption_codes_status_created
  ON public.redemption_codes (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_redemption_codes_redeemed_by
  ON public.redemption_codes (redeemed_by);

ALTER TABLE public.redemption_codes ENABLE ROW LEVEL SECURITY;

-- No anon / authenticated policies: strictly accessible via service_role in backend APIs.
REVOKE ALL ON TABLE public.redemption_codes FROM anon, authenticated;
GRANT ALL ON TABLE public.redemption_codes TO service_role;
