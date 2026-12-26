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
  role text NOT NULL DEFAULT 'worker' CHECK (role IN ('worker','admin','partner','customer')),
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
CREATE TABLE IF NOT EXISTS password_resets (
  account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  issued_by uuid NOT NULL REFERENCES accounts(id),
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

CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY,
  account_id uuid REFERENCES accounts(id),
  contact text NOT NULL,
  description text NOT NULL,
  attachment_key text UNIQUE,
  attachment_name text,
  image_type text CHECK (image_type IN ('image/png','image/jpeg','image/webp','image/gif')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES accounts(id),
  resolution text,
  CHECK ((resolved_at IS NULL AND resolved_by IS NULL AND resolution IS NULL)
    OR (resolved_at IS NOT NULL AND resolved_by IS NOT NULL AND resolution IS NOT NULL))
);
ALTER TABLE support_tickets ALTER COLUMN attachment_key DROP NOT NULL,
  ALTER COLUMN attachment_name DROP NOT NULL, ALTER COLUMN image_type DROP NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='support_tickets'::regclass AND conname='support_ticket_attachment_check') THEN
    ALTER TABLE support_tickets ADD CONSTRAINT support_ticket_attachment_check CHECK (
      (attachment_key IS NULL AND attachment_name IS NULL AND image_type IS NULL)
      OR (attachment_key IS NOT NULL AND attachment_name IS NOT NULL AND image_type IS NOT NULL)
    );
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS support_tickets_open ON support_tickets(created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS support_tickets_account ON support_tickets(account_id,created_at DESC) WHERE account_id IS NOT NULL;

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

ALTER TABLE recruiting_channels ADD COLUMN IF NOT EXISTS cash_enabled boolean NOT NULL DEFAULT true;
DO $migration$
BEGIN
  IF pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conrelid='recruiting_channels'::regclass
    AND conname='recruiting_channels_rate_cents_check')) NOT LIKE '%>=%' THEN
    ALTER TABLE recruiting_channels DROP CONSTRAINT recruiting_channels_rate_cents_check;
    ALTER TABLE recruiting_channels ADD CONSTRAINT recruiting_channels_rate_cents_check CHECK (rate_cents >= 0);
  END IF;
  IF pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conrelid='recruiting_referrals'::regclass
    AND conname='recruiting_referrals_rate_cents_check')) NOT LIKE '%>=%' THEN
    ALTER TABLE recruiting_referrals DROP CONSTRAINT recruiting_referrals_rate_cents_check;
    ALTER TABLE recruiting_referrals ADD CONSTRAINT recruiting_referrals_rate_cents_check CHECK (rate_cents >= 0);
  END IF;
END
$migration$;

ALTER TABLE settings ADD COLUMN IF NOT EXISTS practice_url text;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS rubric_url text;
UPDATE settings SET tutorial='对照原片校正白模人物的动作、比例和镜头，提交原片、白模视频、对比视频和可编辑工程。请使用有权使用的素材。'
WHERE id=1 AND tutorial='查看试做要求，提交一份包含标题、正文和清晰联系方式的手机端海报。请勿使用未经授权的素材。';

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS duration_seconds integer CHECK (duration_seconds BETWEEN 1 AND 1000);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS preview_url text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS video_duration_ms integer CHECK (video_duration_ms BETWEEN 1 AND 1000000);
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
  remaining_ms bigint NOT NULL CHECK (remaining_ms > 0),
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

ALTER TABLE recruiting_referrals ADD COLUMN IF NOT EXISTS learning_started_at timestamptz;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS training_scores smallint[];
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS training_decision text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS revision_kind text CHECK (revision_kind='revise');
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS revision_kind text CHECK (revision_kind='revise');

UPDATE settings SET tutorial='对照原片校正白模人物的动作、比例和画面，提交原片、白模视频、对比视频和可编辑工程。请使用有权使用的素材。'
WHERE id=1 AND tutorial='对照原片校正白模人物的动作、比例和镜头，提交原片、白模视频、对比视频和可编辑工程。请使用有权使用的素材。';

CREATE TABLE IF NOT EXISTS channel_acceptances (
  order_id uuid PRIMARY KEY REFERENCES orders(id),
  owner_id uuid NOT NULL REFERENCES recruiting_channels(owner_id),
  seconds_before bigint NOT NULL CHECK (seconds_before >= 0),
  seconds integer NOT NULL CHECK (seconds > 0),
  accepted_at timestamptz NOT NULL,
  UNIQUE (owner_id, seconds_before)
);
CREATE INDEX IF NOT EXISTS channel_acceptances_date ON channel_acceptances(owner_id, accepted_at DESC);

CREATE TABLE IF NOT EXISTS channel_point_issues (
  order_id uuid NOT NULL REFERENCES channel_acceptances(order_id),
  milestone integer NOT NULL CHECK (milestone IN (0, 500, 1000, 2000)),
  issued_by uuid NOT NULL REFERENCES accounts(id),
  issued_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, milestone)
);

CREATE OR REPLACE VIEW channel_point_bands AS
SELECT * FROM (VALUES
  (1, 0, 500, 1, 1000), (2, 500, 1000, 2, 3000), (3, 1000, 2000, 3, 5000),
  (4, 2000, 3500, 4, 0), (5, 3500, NULL, 5, 0)
) AS bands(level, start_seconds, end_seconds, rate_tenths, reward_tenths);

CREATE OR REPLACE VIEW channel_point_segments AS
SELECT a.order_id, b.level, b.rate_tenths,
  (least(a.seconds_before + a.seconds, coalesce(b.end_seconds, a.seconds_before + a.seconds))
    - greatest(a.seconds_before, b.start_seconds))::int AS seconds
FROM channel_acceptances a JOIN channel_point_bands b
  ON a.seconds_before + a.seconds > b.start_seconds
  AND (b.end_seconds IS NULL OR a.seconds_before < b.end_seconds);

CREATE OR REPLACE VIEW channel_point_entries AS
SELECT a.order_id, a.owner_id, a.accepted_at, a.seconds, a.seconds_before, e.milestone, e.point_tenths,
  i.issued_at, i.issued_by
FROM channel_acceptances a
CROSS JOIN LATERAL (
  SELECT 0 AS milestone, sum(s.seconds * s.rate_tenths)::int AS point_tenths
  FROM channel_point_segments s WHERE s.order_id = a.order_id
  UNION ALL
  SELECT b.end_seconds, b.reward_tenths FROM channel_point_bands b
  WHERE b.reward_tenths > 0 AND a.seconds_before < b.end_seconds AND a.seconds_before + a.seconds >= b.end_seconds
) e LEFT JOIN channel_point_issues i ON (i.order_id, i.milestone) = (a.order_id, e.milestone);

-- Acquire the order-table write lock through trigger creation before backfilling historical approvals.
CREATE OR REPLACE FUNCTION record_channel_acceptance() RETURNS trigger AS $function$
DECLARE channel_owner uuid;
BEGIN
  IF NEW.point_tenths IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT c.owner_id INTO channel_owner
  FROM recruiting_referrals r JOIN recruiting_links l ON l.id = r.link_id
  JOIN recruiting_channels c ON c.owner_id = l.owner_id
  WHERE r.account_id = NEW.account_id FOR UPDATE OF c;
  IF channel_owner IS NOT NULL THEN
    INSERT INTO channel_acceptances (order_id, owner_id, seconds_before, seconds, accepted_at)
    VALUES (NEW.id, channel_owner, coalesce((
      SELECT seconds_before + seconds FROM channel_acceptances
      WHERE owner_id = channel_owner ORDER BY seconds_before DESC LIMIT 1
    ), 0), NEW.duration_seconds, clock_timestamp())
    ON CONFLICT (order_id) DO NOTHING;
  END IF;
  RETURN NEW;
END
$function$ LANGUAGE plpgsql;

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='orders'::regclass AND tgname='record_channel_acceptance') THEN
    RETURN;
  END IF;

  CREATE TRIGGER record_channel_acceptance
  AFTER UPDATE OF status ON orders FOR EACH ROW
  WHEN (NEW.status = 'approved' AND OLD.status <> 'approved' AND NEW.duration_seconds > 0)
  EXECUTE FUNCTION record_channel_acceptance();

  WITH unrecorded AS (
    SELECT o.id, l.owner_id, o.duration_seconds, coalesce(o.resolved_at, o.created_at) AS accepted_at
    FROM orders o JOIN recruiting_referrals r ON r.account_id = o.account_id
    JOIN recruiting_links l ON l.id = r.link_id
    WHERE o.status = 'approved' AND o.duration_seconds > 0
      AND NOT EXISTS (SELECT 1 FROM channel_acceptances a WHERE a.order_id = o.id)
  ), offsets AS (
    SELECT owner_id, max(seconds_before + seconds) AS seconds FROM channel_acceptances GROUP BY owner_id
  )
  INSERT INTO channel_acceptances (order_id, owner_id, seconds_before, seconds, accepted_at)
  SELECT u.id, u.owner_id, coalesce(b.seconds, 0) + coalesce(sum(u.duration_seconds) OVER (
    PARTITION BY u.owner_id ORDER BY u.accepted_at, u.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
  ), 0), u.duration_seconds, u.accepted_at
  FROM unrecorded u LEFT JOIN offsets b ON b.owner_id = u.owner_id
  ON CONFLICT (order_id) DO NOTHING;
END
$migration$;

CREATE TABLE IF NOT EXISTS platform_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES accounts(id),
  action text NOT NULL,
  target text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_audit_at ON platform_audit(created_at DESC);

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_draft boolean NOT NULL DEFAULT false;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS display_number text;
-- Keep the source reference when an imported task receives a platform number.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS import_number text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS settlement_mode text CHECK (settlement_mode IN ('points','cash','legacy'));
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS eligible_tiers text[] CHECK (eligible_tiers <@ ARRAY['basic','pro']::text[]);
DO $migration$
DECLARE quote_check text;
BEGIN
  SELECT conname INTO quote_check FROM pg_constraint
  WHERE conrelid='tasks'::regclass AND contype='c'
    AND pg_get_constraintdef(oid) LIKE '%basic_cents IS NOT NULL%pro_cents IS NOT NULL%'
    AND pg_get_constraintdef(oid) NOT LIKE '%is_draft%';
  IF quote_check IS NOT NULL THEN
    EXECUTE format('ALTER TABLE tasks DROP CONSTRAINT %I', quote_check);
    ALTER TABLE tasks ADD CONSTRAINT tasks_published_quote_check CHECK (is_draft OR basic_cents IS NOT NULL OR pro_cents IS NOT NULL);
  END IF;
END
$migration$;
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='tasks'::regclass AND conname='tasks_settlement_check') THEN
    ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_published_quote_check;
    ALTER TABLE tasks ADD CONSTRAINT tasks_settlement_check CHECK (is_draft OR CASE settlement_mode
      WHEN 'points' THEN duration_seconds IS NOT NULL AND coalesce(cardinality(eligible_tiers),0)>0
        AND material_url IS NOT NULL AND preview_url IS NOT NULL AND basic_cents IS NULL AND pro_cents IS NULL
      ELSE basic_cents IS NOT NULL OR pro_cents IS NOT NULL END);
    ALTER TABLE orders DROP CONSTRAINT orders_amount_cents_check;
    ALTER TABLE orders ADD CONSTRAINT orders_amount_cents_check CHECK (amount_cents>0 OR (amount_cents=0 AND point_tenths IS NOT NULL));
    ALTER TABLE payouts DROP CONSTRAINT payouts_amount_cents_check;
    ALTER TABLE payouts ADD CONSTRAINT payouts_amount_cents_check CHECK (amount_cents>0 OR (amount_cents=0 AND order_id IS NOT NULL));
  END IF;
END
$migration$;
CREATE UNIQUE INDEX IF NOT EXISTS tasks_display_number ON tasks(display_number) WHERE display_number IS NOT NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS appealed_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS appeal_note text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS appeal_resolved_at timestamptz;

CREATE TABLE IF NOT EXISTS platform_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_key uuid NOT NULL UNIQUE,
  name text NOT NULL,
  content_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  purpose text NOT NULL CHECK (purpose IN ('task','course'))
);

-- External review history belongs to a clip, independently of any platform order.
CREATE TABLE IF NOT EXISTS asset_review_history (
  asset_id uuid PRIMARY KEY REFERENCES platform_assets(id) ON DELETE CASCADE,
  source_number integer NOT NULL CHECK (source_number > 0),
  work text NOT NULL,
  claimed_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS asset_review_rounds (
  asset_id uuid NOT NULL REFERENCES asset_review_history(asset_id) ON DELETE CASCADE,
  round_no smallint NOT NULL CHECK (round_no > 0),
  reviewed_at timestamptz NOT NULL,
  PRIMARY KEY (asset_id, round_no)
);
CREATE TABLE IF NOT EXISTS asset_review_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL,
  round_no smallint NOT NULL,
  position smallint NOT NULL CHECK (position > 0),
  subject text NOT NULL,
  detail text NOT NULL,
  image_jpeg bytea NOT NULL,
  UNIQUE (asset_id, round_no, position),
  FOREIGN KEY (asset_id, round_no) REFERENCES asset_review_rounds(asset_id, round_no) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS course_versions (
  version integer PRIMARY KEY CHECK (version > 0),
  content jsonb NOT NULL,
  note text NOT NULL,
  published_by uuid REFERENCES accounts(id),
  published_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO course_versions(version,content,note)
SELECT 1,jsonb_build_object('title','AI 视频白模实训','intro','对照原片校正角色动作与画面，制作并提交第一份白模作品。',
  'tutorial',tutorial,'tutorial_url',tutorial_url,'practice_url',practice_url,'rubric_url',rubric_url),'初始课程'
FROM settings WHERE id=1 ON CONFLICT (version) DO NOTHING;
CREATE TABLE IF NOT EXISTS course_draft (
  id integer PRIMARY KEY CHECK (id=1),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  content jsonb NOT NULL,
  edited_by uuid NOT NULL REFERENCES accounts(id),
  edited_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS course_version integer REFERENCES course_versions(version);
CREATE TABLE IF NOT EXISTS course_agreement_acceptances (
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  course_version integer NOT NULL REFERENCES course_versions(version),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id,course_version)
);
ALTER TABLE course_agreement_acceptances ADD COLUMN IF NOT EXISTS agreement_text text;
ALTER TABLE channel_point_issues ADD COLUMN IF NOT EXISTS reference text;

-- Customer names identify the business on orders. Other accounts use their login.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS customer_name text CHECK (role='customer' OR customer_name IS NULL);
DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='accounts'::regclass AND attname='display_name' AND NOT attisdropped) THEN
    UPDATE accounts SET customer_name=display_name WHERE role='customer' AND customer_name IS NULL;
    ALTER TABLE accounts DROP COLUMN display_name;
  END IF;
END
$migration$;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;
DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='accounts'::regclass AND conname='accounts_role_check'
    AND (pg_get_constraintdef(oid) LIKE '%payer%' OR pg_get_constraintdef(oid) LIKE '%staff%' OR pg_get_constraintdef(oid) NOT LIKE '%customer%')) THEN
    WITH retired AS (
      UPDATE accounts SET role='worker',enabled=false WHERE role IN ('payer','staff') RETURNING id
    )
    DELETE FROM sessions WHERE account_id IN (SELECT id FROM retired);
    ALTER TABLE accounts DROP CONSTRAINT accounts_role_check;
    ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('worker','admin','partner','customer'));
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS customer_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES accounts(id),
  title text NOT NULL,
  reference text,
  status text NOT NULL DEFAULT 'incomplete' CHECK (status IN ('incomplete','completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='customer_orders'::regclass
    AND conname='customer_orders_status_check' AND pg_get_constraintdef(oid) NOT LIKE '%incomplete%') THEN
    ALTER TABLE customer_orders DROP CONSTRAINT customer_orders_status_check;
    UPDATE customer_orders SET status='incomplete' WHERE status<>'completed';
    ALTER TABLE customer_orders ALTER COLUMN status SET DEFAULT 'incomplete';
    ALTER TABLE customer_orders ADD CONSTRAINT customer_orders_status_check CHECK (status IN ('incomplete','completed'));
  END IF;
END
$migration$;
CREATE INDEX IF NOT EXISTS customer_orders_customer_created_idx ON customer_orders(customer_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS customer_orders_created_idx ON customer_orders(created_at DESC,id);
ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS instructions text;
ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS material_url text;
ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS self_submitted boolean NOT NULL DEFAULT false;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS customer_order_id uuid REFERENCES customer_orders(id);
CREATE INDEX IF NOT EXISTS tasks_customer_order_idx ON tasks(customer_order_id) WHERE customer_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS submissions_order_recent ON submissions(order_id,created_at DESC,id DESC) WHERE order_id IS NOT NULL;

ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'support'
  CHECK (category IN ('support','feedback'));

CREATE TABLE IF NOT EXISTS operations_mail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('training','delivery','appeal','materials','support','feedback','unclaimed')),
  event_id uuid NOT NULL,
  target_id uuid NOT NULL,
  recipient text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz,
  failed_at timestamptz,
  last_error text,
  UNIQUE (kind,event_id,recipient)
);
CREATE INDEX IF NOT EXISTS operations_mail_due ON operations_mail(next_attempt_at,id)
  WHERE sent_at IS NULL AND failed_at IS NULL;

-- Keep previously published time-based tasks on their original 24-hour terms.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS delivery_hours integer NOT NULL DEFAULT 24 CHECK (delivery_hours BETWEEN 1 AND 720);
ALTER TABLE tasks ALTER COLUMN delivery_hours SET DEFAULT 12;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS claim_hours integer NOT NULL DEFAULT 6 CHECK (claim_hours BETWEEN 1 AND 720);
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_video_capacity_check;
CREATE SEQUENCE IF NOT EXISTS task_numbers START WITH 10000001;
CREATE OR REPLACE FUNCTION next_task_number() RETURNS text LANGUAGE plpgsql AS $$
DECLARE candidate text;
BEGIN
  LOOP
    candidate := nextval('task_numbers')::text;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM tasks WHERE display_number=candidate);
  END LOOP;
  RETURN candidate;
END $$;
ALTER TABLE tasks ALTER COLUMN display_number SET DEFAULT next_task_number();

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='material_reports'::regclass
      AND attname='remaining_ms' AND atttypid='integer'::regtype) THEN
    ALTER TABLE material_reports ALTER COLUMN remaining_ms TYPE bigint;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='orders'::regclass
      AND conname='orders_revision_kind_check' AND pg_get_constraintdef(oid) LIKE '%redo%') THEN
    UPDATE orders SET revision_kind='revise' WHERE revision_kind='redo';
    UPDATE submissions SET revision_kind='revise' WHERE revision_kind='redo';
    UPDATE submissions SET training_decision='revise' WHERE training_decision='redo';
    ALTER TABLE orders DROP CONSTRAINT orders_revision_kind_check;
    ALTER TABLE submissions DROP CONSTRAINT submissions_revision_kind_check;
    ALTER TABLE orders ADD CONSTRAINT orders_revision_kind_check CHECK (revision_kind='revise');
    ALTER TABLE submissions ADD CONSTRAINT submissions_revision_kind_check CHECK (revision_kind='revise');
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='operations_mail'::regclass
      AND conname='operations_mail_kind_check' AND pg_get_constraintdef(oid) NOT LIKE '%unclaimed%') THEN
    ALTER TABLE operations_mail DROP CONSTRAINT operations_mail_kind_check;
    ALTER TABLE operations_mail ADD CONSTRAINT operations_mail_kind_check
      CHECK (kind IN ('training','delivery','appeal','materials','support','feedback','unclaimed'));
  END IF;
END
$migration$;

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS claim_blocked_until timestamptz;
-- Carry over warning counts without changing past awards or issuing retrospective bans.
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='orders'::regclass AND attname='revision_count') THEN
    ALTER TABLE orders ADD COLUMN revision_count integer NOT NULL DEFAULT 0 CHECK (revision_count>=0);
    UPDATE orders o SET revision_count=r.n FROM (
      SELECT order_id,count(*)::int AS n FROM submissions
      WHERE order_id IS NOT NULL AND revision_kind='revise' GROUP BY order_id
    ) r WHERE o.id=r.order_id;
  END IF;
END
$migration$;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS third_return_at timestamptz;
-- Preserve the original locked rate. A 10% deduction can contain hundredths of a point.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS net_point_hundredths integer GENERATED ALWAYS AS
  (point_tenths * CASE WHEN third_return_at IS NULL THEN 10 ELSE 9 END) STORED;

-- A first-order freeze replaces the deduction. Keep the order's exemption after thawing.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS frozen_until timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS first_freeze_at timestamptz;

CREATE TABLE IF NOT EXISTS review_screenshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES submissions(id),
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 9),
  attachment_key uuid NOT NULL UNIQUE,
  image_type text NOT NULL CHECK (image_type IN ('image/png','image/jpeg','image/webp')),
  UNIQUE (submission_id,position)
);

-- Archived tasks retain their orders, assets and task numbers. Restoring never reopens claims.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deleted_at timestamptz CHECK (deleted_at IS NULL OR NOT active);

-- Settlement references are independent of operational records. No passwords,
-- submission content, file locations or task instructions are copied here.
CREATE TABLE IF NOT EXISTS ledger_members (
  id uuid PRIMARY KEY, username text NOT NULL, created_at timestamptz NOT NULL, frozen_until timestamptz
);
CREATE TABLE IF NOT EXISTS ledger_channels (
  owner_id uuid PRIMARY KEY, name text NOT NULL, wechat text NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger_orders (
  id uuid PRIMARY KEY, code text NOT NULL, title text NOT NULL, account_id uuid NOT NULL REFERENCES ledger_members(id),
  duration_seconds integer, point_tenths integer, net_point_hundredths integer, resolved_at timestamptz
);
CREATE TABLE IF NOT EXISTS retired_referrals (
  account_id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES ledger_channels(owner_id), link_id uuid NOT NULL,
  link_name text NOT NULL, joined_at timestamptz NOT NULL, rate_cents integer NOT NULL, approved_at timestamptz NOT NULL,
  batch_id uuid REFERENCES recruiting_batches(id)
);
CREATE OR REPLACE VIEW ledger_referrals AS
  SELECT r.account_id,l.owner_id,r.link_id,l.name AS link_name,a.created_at AS joined_at,r.rate_cents,r.approved_at,r.batch_id
  FROM recruiting_referrals r JOIN recruiting_links l ON l.id=r.link_id JOIN accounts a ON a.id=r.account_id
  UNION ALL SELECT * FROM retired_referrals;

CREATE OR REPLACE VIEW settlement_source AS
  SELECT o.id,'WM–' || coalesce(t.display_number,upper(left(t.id::text,8))) AS code,o.title,o.account_id,
    o.duration_seconds,o.point_tenths,o.net_point_hundredths,o.resolved_at
  FROM orders o JOIN tasks t ON t.id=o.task_id;

CREATE OR REPLACE FUNCTION keep_ledger_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='accounts' THEN
    INSERT INTO ledger_members VALUES (NEW.id,NEW.username,NEW.created_at,NEW.frozen_until)
    ON CONFLICT(id) DO UPDATE SET username=excluded.username,frozen_until=excluded.frozen_until;
  ELSE
    INSERT INTO ledger_channels VALUES (NEW.owner_id,NEW.name,NEW.wechat)
    ON CONFLICT(owner_id) DO UPDATE SET name=excluded.name,wechat=excluded.wechat;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION keep_settlement_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.order_id IS NOT NULL THEN
    INSERT INTO ledger_orders SELECT * FROM settlement_source WHERE id=NEW.order_id ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='accounts'::regclass AND tgname='ledger_identity') THEN
    CREATE TRIGGER ledger_identity AFTER INSERT OR UPDATE OF username,frozen_until ON accounts
      FOR EACH ROW EXECUTE FUNCTION keep_ledger_identity();
    CREATE TRIGGER ledger_identity AFTER INSERT OR UPDATE OF name,wechat ON recruiting_channels
      FOR EACH ROW EXECUTE FUNCTION keep_ledger_identity();
    CREATE TRIGGER ledger_order BEFORE INSERT ON payouts FOR EACH ROW EXECUTE FUNCTION keep_settlement_order();
    CREATE TRIGGER ledger_order BEFORE INSERT ON channel_acceptances FOR EACH ROW EXECUTE FUNCTION keep_settlement_order();

    INSERT INTO ledger_members SELECT id,username,created_at,frozen_until FROM accounts;
    INSERT INTO ledger_channels SELECT owner_id,name,wechat FROM recruiting_channels;
    INSERT INTO ledger_orders SELECT * FROM settlement_source WHERE id IN
      (SELECT order_id FROM payouts UNION SELECT order_id FROM channel_acceptances);
    ALTER TABLE payouts DROP CONSTRAINT payouts_account_id_fkey, DROP CONSTRAINT payouts_order_id_fkey,
      ADD FOREIGN KEY (account_id) REFERENCES ledger_members(id), ADD FOREIGN KEY (order_id) REFERENCES ledger_orders(id);
    ALTER TABLE channel_acceptances DROP CONSTRAINT channel_acceptances_order_id_fkey, DROP CONSTRAINT channel_acceptances_owner_id_fkey,
      ADD FOREIGN KEY (order_id) REFERENCES ledger_orders(id), ADD FOREIGN KEY (owner_id) REFERENCES ledger_channels(owner_id);
    ALTER TABLE recruiting_batches DROP CONSTRAINT recruiting_batches_owner_id_fkey,
      ADD FOREIGN KEY (owner_id) REFERENCES ledger_channels(owner_id);
  END IF;
END $migration$;

CREATE TABLE IF NOT EXISTS pending_file_deletions (attachment_key uuid PRIMARY KEY);

-- Completed imports can retain their source reference without a live member.
-- Ordinary claims and training submissions still require an account.
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='orders'::regclass AND attname='import_member_id') THEN
    ALTER TABLE orders
      ADD COLUMN import_member_id uuid,
      ALTER COLUMN account_id DROP NOT NULL,
      ADD CONSTRAINT orders_member_check CHECK (
        (account_id IS NOT NULL AND import_member_id IS NULL) OR
        (account_id IS NULL AND import_member_id IS NOT NULL AND status='approved' AND resolved_at IS NOT NULL)),
      ADD UNIQUE (id,import_member_id);
    ALTER TABLE submissions
      ADD COLUMN import_member_id uuid,
      ALTER COLUMN account_id DROP NOT NULL,
      ADD CONSTRAINT submissions_member_check CHECK (
        (account_id IS NOT NULL AND import_member_id IS NULL) OR
        (account_id IS NULL AND import_member_id IS NOT NULL AND order_id IS NOT NULL AND reviewed_at IS NOT NULL)),
      ADD FOREIGN KEY (order_id,import_member_id) REFERENCES orders(id,import_member_id);
  END IF;
END
$migration$;

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS experience_adjustment integer NOT NULL DEFAULT 0;

-- A confirmed historical attribution is independent of live claims and redemption.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS linked_member_id uuid REFERENCES accounts(id) ON DELETE SET NULL
  CHECK (linked_member_id IS NULL OR (account_id IS NULL AND import_member_id IS NOT NULL AND status='approved'));
CREATE INDEX IF NOT EXISTS orders_linked_member ON orders(linked_member_id) WHERE linked_member_id IS NOT NULL;

-- Keep attribution after login deletion using the existing password-free identity ledger.
DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='platform_audit'::regclass
      AND conname='platform_audit_actor_id_fkey' AND confrelid='accounts'::regclass) THEN
    ALTER TABLE platform_audit DROP CONSTRAINT platform_audit_actor_id_fkey,
      ADD FOREIGN KEY (actor_id) REFERENCES ledger_members(id);
    ALTER TABLE orders DROP CONSTRAINT orders_resolved_by_fkey,
      ADD FOREIGN KEY (resolved_by) REFERENCES ledger_members(id);
    ALTER TABLE submissions DROP CONSTRAINT submissions_reviewed_by_fkey,
      ADD FOREIGN KEY (reviewed_by) REFERENCES ledger_members(id);
  END IF;
END
$migration$;

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS initial_rate_tenths smallint
  CHECK (initial_rate_tenths BETWEEN 850 AND 1000);

CREATE OR REPLACE FUNCTION acceptance_ratio(passed double precision, total double precision, initial_rate smallint)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN total > 0 THEN passed / total ELSE initial_rate / 1000.0 END
$$;

-- One immutable decision per submitted version. Drafts and queues are private to a reviewer.
CREATE TABLE IF NOT EXISTS review_drafts (
  submission_id uuid REFERENCES submissions(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES accounts(id) ON DELETE CASCADE,
  content jsonb NOT NULL,
  deferred boolean NOT NULL DEFAULT false,
  PRIMARY KEY (submission_id, reviewer_id)
);
CREATE TABLE IF NOT EXISTS review_sheets (
  submission_id uuid PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  decision text NOT NULL,
  content jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS review_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_id uuid UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  filters text NOT NULL,
  cursor_id uuid REFERENCES submissions(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS review_batch_items (
  batch_id uuid REFERENCES review_batches(id) ON DELETE CASCADE,
  position integer NOT NULL,
  submission_id uuid REFERENCES submissions(id) ON DELETE CASCADE,
  PRIMARY KEY (batch_id, submission_id),
  UNIQUE (batch_id, position)
);
CREATE INDEX IF NOT EXISTS review_batch_submission ON review_batch_items(submission_id);

CREATE TABLE IF NOT EXISTS lesson_marks (
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  question integer NOT NULL,
  mark integer NOT NULL CHECK (mark >= -1),
  PRIMARY KEY (account_id, question, mark)
);

-- Editable teaching content overlays the curated, version-controlled catalog.
-- Seed questions have no lesson_topics row until first edited.
CREATE TABLE IF NOT EXISTS lesson_tags (
  n integer NOT NULL,
  tag text NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 16),
  PRIMARY KEY (n,tag)
);
CREATE SEQUENCE IF NOT EXISTS lesson_number START 110;
CREATE TABLE IF NOT EXISTS lesson_topics (
  n integer PRIMARY KEY DEFAULT nextval('lesson_number'),
  content jsonb,
  visible boolean NOT NULL DEFAULT false,
  version uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE IF NOT EXISTS lesson_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  n integer NOT NULL,
  submission_id uuid REFERENCES submissions(id) ON DELETE CASCADE,
  history_key text,
  hint text NOT NULL,
  stage text NOT NULL,
  cue jsonb,
  video_key uuid,
  images uuid[] NOT NULL DEFAULT '{}',
  published boolean NOT NULL DEFAULT false,
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((submission_id IS NULL) <> (history_key IS NULL)),
  CHECK (video_key IS NOT NULL OR cardinality(images)>0),
  UNIQUE (submission_id,n),
  UNIQUE (history_key,n)
);
CREATE TABLE IF NOT EXISTS lesson_hidden (
  n integer NOT NULL, video text NOT NULL, PRIMARY KEY(n,video)
);
CREATE OR REPLACE FUNCTION release_lesson_files() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO pending_file_deletions SELECT unnest(array_remove(array_append(OLD.images, OLD.video_key),NULL)) ON CONFLICT DO NOTHING;
  RETURN OLD;
END $$;
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='lesson_cases'::regclass AND tgname='release_lesson_media') THEN
    CREATE TRIGGER release_lesson_media AFTER DELETE ON lesson_cases FOR EACH ROW EXECUTE FUNCTION release_lesson_files();
  END IF;
END $migration$;

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS review_epoch integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS review_reversals (
  submission_id uuid PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  token uuid NOT NULL DEFAULT gen_random_uuid(),
  decision text NOT NULL,
  previous jsonb NOT NULL,
  draft jsonb NOT NULL
);
