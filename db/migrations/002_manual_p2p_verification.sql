BEGIN;

ALTER TABLE p2p_requests DROP CONSTRAINT p2p_requests_status_check;
ALTER TABLE p2p_requests
  ADD CONSTRAINT p2p_requests_status_check
    CHECK (status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'payment_verified', 'approved', 'rejected', 'disputed', 'cancelled'));

DROP INDEX p2p_one_open_request_per_member;
CREATE UNIQUE INDEX p2p_one_open_request_per_member
  ON p2p_requests(member_id)
  WHERE status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'payment_verified', 'disputed');

CREATE TABLE p2p_payment_verifications AS SELECT id AS verifier_id FROM users WHERE FALSE;
ALTER TABLE p2p_payment_verifications
  ALTER COLUMN verifier_id SET NOT NULL,
  ADD COLUMN request_id UUID NOT NULL,
  ADD COLUMN verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN verification_note TEXT,
  ADD CONSTRAINT p2p_payment_verifications_verifier_fk FOREIGN KEY (verifier_id) REFERENCES users(id),
  ADD CONSTRAINT p2p_payment_verifications_request_fk FOREIGN KEY (request_id) REFERENCES p2p_requests(request_id);
ALTER TABLE p2p_payment_verifications ADD PRIMARY KEY (request_id);

COMMIT;
