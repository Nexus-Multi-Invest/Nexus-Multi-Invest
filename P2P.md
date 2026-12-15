# P2P deposits and agent operations

The P2P member experience is at `p2p.html`; admins manage requests, agents,
payment routes, wallet credits, and audit history at `p2p-admin.html`. Agents
use `p2p.html` after an admin approves their application and enablement. All
routes require an existing Nexus account and the server validates the current
database role/agent record on every request.

## Database setup

Apply `db/migrations/001_p2p.sql` to the same PostgreSQL/Neon database used by
the application, after the existing `users` table is provisioned and before
deploying the P2P UI/API. This repository does not include an automated
migration runner. The migration derives the existing `users.id` type and adds
P2P requests, agent records, payment methods, messages/attachments, admin
notifications, audit events, and an idempotent wallet-credit ledger.

Set `DATABASE_URL` and a strong `JWT_SECRET` through the deployment host's
secret manager as for the rest of Nexus. The application now refuses to start
without `JWT_SECRET` rather than using a publicly guessable built-in fallback.
The P2P API uses the existing Neon client and authentication tokens; no
additional credentials or payment-provider secrets are required. The local development environment currently has no
`DATABASE_URL`, so database-backed workflow tests require the deployment's
configured database or an isolated PostgreSQL test database.

## Operations

* Members select a currency and two separately configured payment methods.
  The only currency codes exposed are USD, GBP, EUR, BDT, INR, CNY, AUD, CAD,
  and HKD. “Chinese Yun” was confirmed to mean Chinese yuan, so the valid code
  is **CNY**; YUN is not used as a currency code.
* No methods or payment-account instructions are preloaded. Admins must add
  real, authorized methods and payment instructions in P2P Management; only
  active configured methods are offered to members.
* A P2P request is denominated in the selected fiat currency. At verification,
  an authorized admin or explicitly permissioned assigned agent enters the
  exact USDT credit amount. The system does not infer an exchange rate or
  credit from uploaded evidence.
* Uploaded payment evidence is restricted to JPEG, PNG, WebP, or PDF, checked
  by file signature, limited to 3 MiB, and stored in PostgreSQL. Access is
  limited to the member, assigned approved agent, and admins.
* Requests use a per-member idempotency key and a partial unique constraint
  allowing only one open request per member. Approval atomically changes the
  request, writes a unique ledger row, credits `users.usdt_balance`, and records
  the audit event. A second approval cannot create a second credit.
* Agent availability is explicit and is considered online when the agent has
  the P2P page open and has heartbeated within 90 seconds. Otherwise new
  requests remain in the admin queue.

## Deployment verification

After applying the migration in a non-production environment:

1. Configure a test payment method using non-production details; verify that
   unconfigured methods and currencies do not appear in the member form.
2. Apply for an agent, approve the application, enable availability, and
   confirm a new request is assigned. Repeat with no available agent and
   confirm the admin notification/queue path.
3. Exchange messages and an allowed evidence attachment as member, agent, and
   admin. Confirm that non-participants and unsupported/oversized files are
   denied.
4. Verify that members and agents without verification permission cannot
   approve. Approve once with a verified amount, inspect the wallet and
   `p2p_wallet_ledger`, then retry approval and confirm the balance is
   unchanged.
5. Test rejection, disputes, cancellation, agent reassignment, inactive
   payment methods, and audit entries.
