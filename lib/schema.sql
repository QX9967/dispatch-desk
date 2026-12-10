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
  role text NOT NULL DEFAULT 'worker' CHECK (role IN ('worker', 'admin', 'payer', 'partner')),
  tier text CHECK (tier IN ('basic', 'pro')),
  bonus_cents integer NOT NULL DEFAULT 0,
  bonus_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid='accounts'::regclass
      AND conname='accounts_role_check' AND pg_get_constraintdef(oid) NOT LIKE '%partner%'
  ) THEN
    ALTER TABLE accounts DROP CONSTRAINT accounts_role_check;
    ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('worker', 'admin', 'payer', 'partner'));
  END IF;
END
$migration$;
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

CREATE TABLE IF NOT EXISTS recruiting_channels (
  owner_id uuid PRIMARY KEY REFERENCES accounts(id),
  name text NOT NULL,
  rate_cents integer NOT NULL CHECK (rate_cents > 0),
  wechat text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS recruiting_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES recruiting_channels(owner_id),
  name text NOT NULL,
  cost_cap_cents integer CHECK (cost_cap_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recruiting_links_owner ON recruiting_links(owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS recruiting_one_main ON recruiting_links(owner_id) WHERE cost_cap_cents IS NULL;
CREATE TABLE IF NOT EXISTS recruiting_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES recruiting_channels(owner_id),
  wechat text NOT NULL,
  handled_by uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  reference text UNIQUE,
  CHECK ((paid_at IS NULL) = (reference IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS recruiting_one_open_batch ON recruiting_batches(owner_id) WHERE paid_at IS NULL;
CREATE TABLE IF NOT EXISTS recruiting_referrals (
  account_id uuid PRIMARY KEY REFERENCES accounts(id),
  link_id uuid NOT NULL REFERENCES recruiting_links(id),
  rate_cents integer NOT NULL CHECK (rate_cents > 0),
  approved_at timestamptz,
  batch_id uuid REFERENCES recruiting_batches(id),
  CHECK (batch_id IS NULL OR approved_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS recruiting_referrals_link ON recruiting_referrals(link_id);
CREATE INDEX IF NOT EXISTS recruiting_referrals_batch ON recruiting_referrals(batch_id);

ALTER TABLE settings ADD COLUMN IF NOT EXISTS practice_url text;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS rubric_url text;
UPDATE settings SET tutorial='对照原片校正白模人物的动作、比例和镜头，提交原片、白模视频、对比视频和可编辑工程。请使用有权使用的素材。'
WHERE id=1 AND tutorial='查看试做要求，提交一份包含标题、正文和清晰联系方式的手机端海报。请勿使用未经授权的素材。';

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS duration_seconds integer CHECK (duration_seconds BETWEEN 1 AND 1000);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS preview_url text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS duration_seconds integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS point_tenths integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS preview_url text;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS worker_note text;

DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid='orders'::regclass
      AND conname='orders_status_check' AND pg_get_constraintdef(oid) NOT LIKE '%material_review%'
  ) THEN
    ALTER TABLE orders DROP CONSTRAINT orders_status_check;
    ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN
      ('inspection','claimed','material_review','material_void','expired','pending','rework','approved','rejected','cancelled','disputed'));
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS orders_one_current_per_task ON orders(task_id, account_id) WHERE status <> 'expired';
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_task_id_account_id_key;
CREATE INDEX IF NOT EXISTS orders_initial_deadline ON orders(due_at)
  WHERE duration_seconds IS NOT NULL AND status IN ('inspection','claimed');

CREATE TABLE IF NOT EXISTS material_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  previous_status text NOT NULL CHECK (previous_status IN ('inspection','claimed')),
  remaining_ms integer NOT NULL CHECK (remaining_ms > 0),
  location text,
  note text NOT NULL,
  attachment_key text UNIQUE,
  attachment_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  verdict text CHECK (verdict IN ('void','resume')),
  reply text,
  reviewed_by uuid REFERENCES accounts(id),
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS material_reports_order_idx ON material_reports(order_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS material_reports_pending_idx ON material_reports(order_id) WHERE verdict IS NULL;
