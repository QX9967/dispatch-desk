CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY CHECK (id = 1),
  tutorial text NOT NULL DEFAULT '查看试做要求，提交一份包含标题、正文和清晰联系方式的手机端海报。请勿使用未经授权的素材。',
  tutorial_url text,
  support_wechat text,
  bonus_cents integer NOT NULL DEFAULT 0 CHECK (bonus_cents >= 0),
  bonus_hours integer NOT NULL DEFAULT 72 CHECK (bonus_hours > 0)
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'worker' CHECK (role IN ('worker', 'admin', 'payer')),
  tier text CHECK (tier IN ('basic', 'pro')),
  bonus_cents integer NOT NULL DEFAULT 0,
  bonus_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (
  bucket text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS training (
  account_id uuid PRIMARY KEY REFERENCES accounts(id),
  status text NOT NULL CHECK (status IN ('pending','rework','approved')),
  first_submitted_at timestamptz DEFAULT now(),
  rework_until timestamptz
);
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  requirements text NOT NULL,
  material_url text,
  basic_cents integer CHECK (basic_cents > 0),
  pro_cents integer CHECK (pro_cents > 0),
  capacity integer NOT NULL CHECK (capacity > 0),
  claim_until timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (claim_until < due_at),
  CHECK (basic_cents IS NOT NULL OR pro_cents IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id),
  account_id uuid NOT NULL REFERENCES accounts(id),
  title text NOT NULL,
  requirements text NOT NULL,
  material_url text,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed','pending','rework','approved','rejected','cancelled','disputed')),
  rework_until timestamptz,
  resolution text,
  resolved_by uuid REFERENCES accounts(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_id, account_id)
);
CREATE TABLE IF NOT EXISTS submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  order_id uuid REFERENCES orders(id),
  url text,
  attachment_key text UNIQUE,
  attachment_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  review_note text,
  reviewed_by uuid REFERENCES accounts(id),
  reviewed_at timestamptz,
  CHECK (url IS NOT NULL OR attachment_key IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS submissions_account_idx ON submissions(account_id, created_at);
CREATE INDEX IF NOT EXISTS orders_account_idx ON orders(account_id, created_at);
CREATE TABLE IF NOT EXISTS payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  order_id uuid UNIQUE REFERENCES orders(id),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','processing','paid')),
  handled_by uuid REFERENCES accounts(id),
  handled_at timestamptz,
  paid_by uuid REFERENCES accounts(id),
  paid_at timestamptz,
  reference text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS payouts_one_bonus ON payouts(account_id) WHERE order_id IS NULL;
