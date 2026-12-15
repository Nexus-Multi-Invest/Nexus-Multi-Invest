BEGIN;

-- Clone the application's user-id type so the migration works with either UUID
-- or integer-backed users.id columns.
CREATE TABLE p2p_agents AS SELECT id AS user_id FROM users WHERE FALSE;
ALTER TABLE p2p_agents
  ALTER COLUMN user_id SET NOT NULL,
  ADD PRIMARY KEY (user_id),
  ADD CONSTRAINT p2p_agents_user_fk FOREIGN KEY (user_id) REFERENCES users(id),
  ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'suspended', 'removed')),
  ADD COLUMN is_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN can_verify_payments BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN last_seen_at TIMESTAMPTZ,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE p2p_payment_methods (
  id UUID PRIMARY KEY,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'GBP', 'EUR', 'BDT', 'INR', 'CNY', 'AUD', 'CAD', 'HKD')),
  direction TEXT NOT NULL CHECK (direction IN ('pay', 'receive')),
  name TEXT NOT NULL,
  instructions TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE p2p_requests AS
  SELECT id AS member_id, id AS agent_id, id AS reviewed_by FROM users WHERE FALSE;
ALTER TABLE p2p_requests
  ALTER COLUMN member_id SET NOT NULL,
  ADD COLUMN request_id UUID NOT NULL,
  ADD COLUMN request_code TEXT NOT NULL UNIQUE,
  ADD COLUMN idempotency_key TEXT NOT NULL,
  ADD COLUMN currency TEXT NOT NULL CHECK (currency IN ('USD', 'GBP', 'EUR', 'BDT', 'INR', 'CNY', 'AUD', 'CAD', 'HKD')),
  ADD COLUMN pay_method_id UUID NOT NULL REFERENCES p2p_payment_methods(id),
  ADD COLUMN receive_method_id UUID NOT NULL REFERENCES p2p_payment_methods(id),
  ADD COLUMN pay_method_name TEXT NOT NULL,
  ADD COLUMN pay_instructions TEXT NOT NULL,
  ADD COLUMN receive_method_name TEXT NOT NULL,
  ADD COLUMN receive_instructions TEXT NOT NULL,
  ADD COLUMN amount NUMERIC(30, 8) NOT NULL CHECK (amount > 0),
  ADD COLUMN credit_usdt NUMERIC(30, 8) CHECK (credit_usdt > 0),
  ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'approved', 'rejected', 'disputed', 'cancelled')),
  ADD COLUMN decision_note TEXT,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN reviewed_at TIMESTAMPTZ,
  ADD CONSTRAINT p2p_requests_member_fk FOREIGN KEY (member_id) REFERENCES users(id),
  ADD CONSTRAINT p2p_requests_agent_fk FOREIGN KEY (agent_id) REFERENCES users(id),
  ADD CONSTRAINT p2p_requests_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users(id),
  ADD CONSTRAINT p2p_requests_member_idempotency_unique UNIQUE (member_id, idempotency_key);
ALTER TABLE p2p_requests ADD PRIMARY KEY (request_id);
ALTER TABLE p2p_requests ALTER COLUMN agent_id DROP NOT NULL, ALTER COLUMN reviewed_by DROP NOT NULL;
CREATE UNIQUE INDEX p2p_one_open_request_per_member
  ON p2p_requests(member_id)
  WHERE status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'disputed');
CREATE INDEX p2p_requests_status_created_idx ON p2p_requests(status, created_at DESC);
CREATE INDEX p2p_requests_agent_created_idx ON p2p_requests(agent_id, created_at DESC);

CREATE TABLE p2p_messages AS SELECT id AS author_id FROM users WHERE FALSE;
ALTER TABLE p2p_messages
  ALTER COLUMN author_id SET NOT NULL,
  ADD COLUMN id UUID PRIMARY KEY,
  ADD COLUMN request_id UUID NOT NULL REFERENCES p2p_requests(request_id) ON DELETE CASCADE,
  ADD COLUMN body TEXT NOT NULL DEFAULT '',
  ADD COLUMN attachment_name TEXT,
  ADD COLUMN attachment_type TEXT,
  ADD COLUMN attachment_data TEXT,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD CONSTRAINT p2p_messages_author_fk FOREIGN KEY (author_id) REFERENCES users(id),
  ADD CONSTRAINT p2p_messages_content_check CHECK (length(body) <= 2000),
  ADD CONSTRAINT p2p_messages_attachment_size_check CHECK (
    attachment_data IS NULL OR length(attachment_data) <= 4194304
  ),
  ADD CONSTRAINT p2p_messages_attachment_check CHECK (
    (attachment_data IS NULL AND attachment_name IS NULL AND attachment_type IS NULL)
    OR (attachment_data IS NOT NULL AND attachment_name IS NOT NULL AND attachment_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'))
  );
CREATE INDEX p2p_messages_request_created_idx ON p2p_messages(request_id, created_at, id);

CREATE TABLE p2p_audit_logs AS SELECT id AS actor_id FROM users WHERE FALSE;
ALTER TABLE p2p_audit_logs
  ALTER COLUMN actor_id SET NOT NULL,
  ADD COLUMN id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ADD COLUMN request_id UUID REFERENCES p2p_requests(request_id),
  ADD COLUMN action TEXT NOT NULL,
  ADD COLUMN details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD CONSTRAINT p2p_audit_actor_fk FOREIGN KEY (actor_id) REFERENCES users(id);
CREATE INDEX p2p_audit_request_created_idx ON p2p_audit_logs(request_id, created_at DESC);

CREATE TABLE p2p_notifications AS SELECT id AS admin_id FROM users WHERE FALSE;
ALTER TABLE p2p_notifications
  ALTER COLUMN admin_id SET NOT NULL,
  ADD COLUMN id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ADD COLUMN request_id UUID NOT NULL REFERENCES p2p_requests(request_id) ON DELETE CASCADE,
  ADD COLUMN message TEXT NOT NULL,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN read_at TIMESTAMPTZ,
  ADD CONSTRAINT p2p_notifications_admin_fk FOREIGN KEY (admin_id) REFERENCES users(id);
CREATE INDEX p2p_notifications_unread_idx ON p2p_notifications(admin_id, created_at DESC) WHERE read_at IS NULL;

CREATE TABLE p2p_wallet_ledger AS SELECT id AS user_id, id AS actor_id FROM users WHERE FALSE;
ALTER TABLE p2p_wallet_ledger
  ALTER COLUMN user_id SET NOT NULL,
  ALTER COLUMN actor_id SET NOT NULL,
  ADD COLUMN id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ADD COLUMN request_id UUID NOT NULL UNIQUE REFERENCES p2p_requests(request_id),
  ADD COLUMN asset TEXT NOT NULL DEFAULT 'USDT' CHECK (asset = 'USDT'),
  ADD COLUMN amount NUMERIC(30, 8) NOT NULL CHECK (amount > 0),
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD CONSTRAINT p2p_wallet_ledger_user_fk FOREIGN KEY (user_id) REFERENCES users(id),
  ADD CONSTRAINT p2p_wallet_ledger_actor_fk FOREIGN KEY (actor_id) REFERENCES users(id);

COMMIT;
