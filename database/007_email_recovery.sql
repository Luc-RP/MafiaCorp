-- Apply to an isolated PostgreSQL branch first, then to production before rollout.
BEGIN;
CREATE TABLE IF NOT EXISTS public.mc_recovery_emails (
  account_id uuid PRIMARY KEY REFERENCES public.mc_accounts(id) ON DELETE CASCADE,
  email varchar(254) NOT NULL UNIQUE CHECK (email=lower(btrim(email))),
  verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.mc_email_challenges (
  account_id uuid NOT NULL REFERENCES public.mc_accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('enroll','reset')),
  email varchar(254) NOT NULL,
  nonce uuid NOT NULL DEFAULT gen_random_uuid(),
  code_mac char(64) NOT NULL,
  password_revision integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at timestamptz,
  PRIMARY KEY(account_id,purpose)
);
COMMIT;
