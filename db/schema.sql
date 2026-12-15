
-- Nexus Multi-Invest
-- Core database schema
-- Target: PostgreSQL / Neon
-- Apply only to a NEW, EMPTY database.

BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  investment_goal TEXT,
  password_hash TEXT NOT NULL,

  role TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('member', 'admin')),

  kyc_status TEXT NOT NULL DEFAULT 'not_submitted'
    CHECK (kyc_status IN ('not_submitted', 'pending', 'approved', 'rejected')),

  account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended')),

  trade_locked BOOLEAN NOT NULL DEFAULT FALSE,

  usdt_balance NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (usdt_balance >= 0),
  btc_balance NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (btc_balance >= 0),
  eth_balance NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (eth_balance >= 0),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  symbol TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'crypto',
  side TEXT NOT NULL CHECK (side IN ('Buy', 'Sell')),
  amount_usd NUMERIC(30, 8) NOT NULL CHECK (amount_usd > 0),
  entry_price NUMERIC(30, 12) NOT NULL CHECK (entry_price > 0),
  status TEXT NOT NULL DEFAULT 'open',
  pnl_usd NUMERIC(30, 8) NOT NULL DEFAULT 0,
  controlled_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  tx_type TEXT NOT NULL CHECK (tx_type IN ('deposit', 'withdraw')),
  asset TEXT NOT NULL DEFAULT 'USDT',
  amount NUMERIC(30, 8) NOT NULL CHECK (amount > 0),
  tx_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  request_type TEXT NOT NULL,
  title TEXT NOT NULL,
  amount_usd NUMERIC(30, 8) NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kyc_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  document_type TEXT NOT NULL,
  front_url TEXT NOT NULL,
  back_url TEXT,
  selfie_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id UUID NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  target_table TEXT,
  target_id TEXT,
  bypass_used BOOLEAN NOT NULL DEFAULT FALSE,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS users_email_idx
  ON users(email);

CREATE INDEX IF NOT EXISTS trades_user_created_idx
  ON trades(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS transactions_user_created_idx
  ON transactions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS transactions_status_created_idx
  ON transactions(status, created_at DESC);

CREATE INDEX IF NOT EXISTS approvals_user_created_idx
  ON approvals(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS kyc_user_created_idx
  ON kyc_submissions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_logs_created_idx
  ON audit_logs(created_at DESC);

COMMIT;
