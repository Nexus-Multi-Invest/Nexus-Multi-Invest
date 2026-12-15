import { randomUUID } from 'node:crypto';
import { sql, verifyAuth, json } from '../lib/db.js';
import {
  P2P_ACTIVE_STATUSES,
  P2P_CURRENCIES,
  P2P_TERMINAL_STATUSES,
  parseP2pAttachment as attachmentFromBody,
  validP2pAmount as validAmount,
  validP2pUuid as validUuid
} from '../lib/p2p-validation.js';
import {
  canDecideP2pDeposit,
  canVerifyP2pPayment,
  redactP2pInstructions
} from '../lib/p2p-workflow.js';

const CURRENCIES = new Set(P2P_CURRENCIES);
const ACTIVE_STATUSES = P2P_ACTIVE_STATUSES;
const TERMINAL_STATUSES = P2P_TERMINAL_STATUSES;

function fail(res, status, message) {
  return json(res, status, { error: message });
}

async function getActor(req) {
  const token = await verifyAuth(req);
  if (!token?.id) return null;
  const [user] = await sql`SELECT id, full_name, email, role, account_status FROM users WHERE id = ${token.id} LIMIT 1`;
  if (!user || user.account_status === 'suspended') return null;
  const [agent] = await sql`
    SELECT status, is_available, can_verify_payments, last_seen_at
    FROM p2p_agents WHERE user_id = ${user.id} LIMIT 1
  `;
  return { ...user, agent };
}

async function audit(actorId, action, requestId = null, details = {}) {
  await sql`
    INSERT INTO p2p_audit_logs (actor_id, action, request_id, details)
    VALUES (${actorId}, ${action}, ${requestId}, ${JSON.stringify(details)}::jsonb)
  `;
}

async function getRequest(requestId) {
  const [request] = await sql`
    SELECT r.*, m.full_name AS member_name, m.email AS member_email,
           a.full_name AS agent_name, a.email AS agent_email,
           (pa.status = 'approved' AND pa.is_available AND pa.last_seen_at > NOW() - INTERVAL '90 seconds') AS agent_online,
           r.pay_method_name, r.pay_instructions, r.receive_method_name, r.receive_instructions,
           pv.verifier_id AS payment_verified_by, pv.verified_at AS payment_verified_at,
           pv.verification_note, verifier.full_name AS payment_verified_by_name
    FROM p2p_requests r
    JOIN users m ON m.id = r.member_id
    LEFT JOIN users a ON a.id = r.agent_id
    LEFT JOIN p2p_agents pa ON pa.user_id = r.agent_id
    LEFT JOIN p2p_payment_verifications pv ON pv.request_id = r.request_id
    LEFT JOIN users verifier ON verifier.id = pv.verifier_id
    WHERE r.request_id = ${requestId}
    LIMIT 1
  `;
  return request;
}

function canAccessRequest(actor, request) {
  return actor.role === 'admin'
    || String(request.member_id) === String(actor.id)
    || (String(request.agent_id) === String(actor.id) && actor.agent?.status === 'approved');
}

async function handleGet(req, res, actor, url) {
  const mode = url.searchParams.get('mode') || 'overview';
  const requestId = url.searchParams.get('request_id');

  if (mode === 'methods') {
    const currency = String(url.searchParams.get('currency') || '').toUpperCase();
    if (!CURRENCIES.has(currency)) return fail(res, 400, 'Choose a supported currency to load payment methods.');
    const methods = await sql`
      SELECT id, currency, direction, name
      FROM p2p_payment_methods
      WHERE is_active = TRUE AND currency = ${currency}
      ORDER BY direction, name
    `;
    return json(res, 200, { currencies: [...CURRENCIES], methods });
  }

  if (mode === 'conversation') {
    if (!validUuid(requestId)) return fail(res, 400, 'A valid request ID is required.');
    const request = await getRequest(requestId);
    if (!request) return fail(res, 404, 'P2P request not found.');
    if (!canAccessRequest(actor, request)) return fail(res, 403, 'You cannot view this P2P conversation.');
    const messages = await sql`
      SELECT id, author_id, body, attachment_name, attachment_type, created_at
      FROM p2p_messages WHERE request_id = ${requestId}
      ORDER BY created_at ASC, id ASC
    `;
    const safeMessages = messages.map((message) => ({
      ...message,
      attachment: message.attachment_name
        ? { name: message.attachment_name, type: message.attachment_type, messageId: message.id }
        : null
    }));
    const canSeeConfiguredInstructions = actor.role === 'admin'
      || (String(request.agent_id) === String(actor.id) && actor.agent?.status === 'approved');
    const visibleRequest = canSeeConfiguredInstructions
      ? request
      : redactP2pInstructions(request);
    return json(res, 200, { request: visibleRequest, messages: safeMessages, currentUserId: actor.id });
  }

  if (mode === 'attachment') {
    const messageId = url.searchParams.get('message_id');
    if (!validUuid(messageId)) return fail(res, 400, 'A valid message ID is required.');
    const [attachment] = await sql`
      SELECT m.attachment_name, m.attachment_type, m.attachment_data, r.member_id, r.agent_id
      FROM p2p_messages m JOIN p2p_requests r ON r.request_id = m.request_id
      WHERE m.id = ${messageId} LIMIT 1
    `;
    if (!attachment) return fail(res, 404, 'Attachment not found.');
    if (actor.role !== 'admin'
      && String(actor.id) !== String(attachment.member_id)
      && !(String(actor.id) === String(attachment.agent_id) && actor.agent?.status === 'approved')) {
      return fail(res, 403, 'You cannot view this attachment.');
    }
    return json(res, 200, {
      attachment: {
        name: attachment.attachment_name,
        type: attachment.attachment_type,
        data: `data:${attachment.attachment_type};base64,${attachment.attachment_data}`
      }
    });
  }

  if (actor.role === 'admin') {
    const [requests, agents, methods, notifications, auditLogs, walletLedger] = await Promise.all([
      sql`
        SELECT r.*, m.full_name AS member_name, m.email AS member_email,
               a.full_name AS agent_name, a.email AS agent_email,
               pv.verifier_id AS payment_verified_by, pv.verified_at AS payment_verified_at,
               verifier.full_name AS payment_verified_by_name
        FROM p2p_requests r
        JOIN users m ON m.id = r.member_id
        LEFT JOIN users a ON a.id = r.agent_id
        LEFT JOIN p2p_payment_verifications pv ON pv.request_id = r.request_id
        LEFT JOIN users verifier ON verifier.id = pv.verifier_id
        ORDER BY r.created_at DESC
      `,
      sql`
        SELECT a.*, u.full_name, u.email, u.phone
        FROM p2p_agents a JOIN users u ON u.id = a.user_id
        ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, a.created_at DESC
      `,
      sql`SELECT * FROM p2p_payment_methods ORDER BY currency, direction, name`,
      sql`
        SELECT n.*, r.request_code
        FROM p2p_notifications n JOIN p2p_requests r ON r.request_id = n.request_id
        WHERE n.admin_id = ${actor.id} AND n.read_at IS NULL
        ORDER BY n.created_at DESC
      `,
      sql`
        SELECT l.*, u.full_name AS actor_name, r.request_code
        FROM p2p_audit_logs l JOIN users u ON u.id = l.actor_id
        LEFT JOIN p2p_requests r ON r.request_id = l.request_id
        ORDER BY l.created_at DESC
      `,
      sql`
        SELECT l.*, r.request_code, u.full_name AS member_name, a.full_name AS actor_name
        FROM p2p_wallet_ledger l
        JOIN p2p_requests r ON r.request_id = l.request_id
        JOIN users u ON u.id = l.user_id
        JOIN users a ON a.id = l.actor_id
        ORDER BY l.created_at DESC
      `
    ]);
    return json(res, 200, { requests, agents, methods, notifications, auditLogs, walletLedger, role: 'admin' });
  }

  if (actor.agent?.status === 'approved' && actor.agent.is_available) {
    await sql`UPDATE p2p_agents SET last_seen_at = NOW(), updated_at = NOW() WHERE user_id = ${actor.id}`;
  }
  const requests = actor.agent?.status === 'approved'
    ? await sql`
        SELECT r.*, m.full_name AS member_name, m.email AS member_email
        FROM p2p_requests r JOIN users m ON m.id = r.member_id
        WHERE r.agent_id = ${actor.id} ORDER BY r.updated_at DESC
      `
    : await sql`SELECT * FROM p2p_requests WHERE member_id = ${actor.id} ORDER BY created_at DESC`;
  const isApprovedAgent = actor.agent?.status === 'approved';
  const visibleRequests = isApprovedAgent
    ? requests
    : requests.map(redactP2pInstructions);
  return json(res, 200, { requests: visibleRequests, role: isApprovedAgent ? 'agent' : 'member', agent: actor.agent || null });
}

async function handleCreateRequest(actor, body) {
  const currency = String(body.currency || '').toUpperCase();
  const amount = body.amount;
  const { pay_method_id, receive_method_id, idempotency_key } = body;
  if (actor.role !== 'member' || actor.agent?.status === 'approved') {
    return { status: 403, data: { error: 'Only member accounts can create deposit requests.' } };
  }
  if (!CURRENCIES.has(currency)) return { status: 400, data: { error: 'Unsupported currency.' } };
  if (!validAmount(amount)) return { status: 400, data: { error: 'Enter a valid amount greater than zero.' } };
  if (!validUuid(pay_method_id) || !validUuid(receive_method_id)) return { status: 400, data: { error: 'Choose configured payment methods.' } };
  if (pay_method_id.toLowerCase() === receive_method_id.toLowerCase()) {
    return { status: 400, data: { error: 'Choose two different payment methods.' } };
  }
  if (typeof idempotency_key !== 'string' || !validUuid(idempotency_key)) return { status: 400, data: { error: 'Request idempotency key is invalid.' } };

  const [existing] = await sql`
    SELECT request_id, request_code, status FROM p2p_requests
    WHERE member_id = ${actor.id} AND idempotency_key = ${idempotency_key} LIMIT 1
  `;
  if (existing) return { status: 200, data: { request: existing, duplicate: true } };

  const methods = await sql`
    SELECT id, currency, direction, name, instructions, is_active
    FROM p2p_payment_methods
    WHERE id IN (${pay_method_id}, ${receive_method_id})
  `;
  const payMethod = methods.find(method => String(method.id).toLowerCase() === pay_method_id.toLowerCase()
    && method.direction === 'pay' && method.currency === currency && method.is_active);
  const receiveMethod = methods.find(method => String(method.id).toLowerCase() === receive_method_id.toLowerCase()
    && method.direction === 'receive' && method.currency === currency && method.is_active);
  if (!payMethod || !receiveMethod) return { status: 400, data: { error: 'Those payment methods are no longer available for the selected currency.' } };

  const [agent] = await sql`
    SELECT a.user_id
    FROM p2p_agents a
    WHERE a.status = 'approved' AND a.is_available = TRUE
      AND a.last_seen_at > NOW() - INTERVAL '90 seconds'
    ORDER BY (
      SELECT COUNT(*) FROM p2p_requests r
      WHERE r.agent_id = a.user_id
        AND r.status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'payment_verified', 'disputed')
    ), a.last_seen_at ASC
    LIMIT 1
  `;
  const requestId = randomUUID();
  const requestCode = `P2P-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${requestId.slice(0, 8).toUpperCase()}`;
  const status = agent ? 'agent_assigned' : 'pending';

  try {
    const [createdRows] = await sql.transaction([
      sql`
        INSERT INTO p2p_requests
          (request_id, request_code, idempotency_key, member_id, agent_id, currency,
           pay_method_id, receive_method_id, pay_method_name, pay_instructions,
           receive_method_name, receive_instructions, amount, status)
        VALUES
          (${requestId}, ${requestCode}, ${idempotency_key}, ${actor.id}, ${agent?.user_id || null}, ${currency},
           ${pay_method_id}, ${receive_method_id}, ${payMethod.name}, ${payMethod.instructions},
           ${receiveMethod.name}, ${receiveMethod.instructions}, ${amount}, ${status})
        RETURNING request_id, request_code, status, agent_id
      `,
      sql`
        INSERT INTO p2p_notifications (admin_id, request_id, message)
        SELECT id, ${requestId}, ${`New P2P request ${requestCode} requires review.`}
        FROM users WHERE role = 'admin'
      `,
      sql`
        INSERT INTO p2p_audit_logs (actor_id, action, request_id, details)
        VALUES (${actor.id}, 'request_created', ${requestId}, ${JSON.stringify({ currency, amount, status })}::jsonb)
      `
    ]);
    return { status: 201, data: { request: createdRows[0], duplicate: false } };
  } catch (error) {
    if (error.code === '23505') {
      const [sameRequest] = await sql`
        SELECT request_id, request_code, status FROM p2p_requests
        WHERE member_id = ${actor.id} AND idempotency_key = ${idempotency_key} LIMIT 1
      `;
      if (sameRequest) return { status: 200, data: { request: sameRequest, duplicate: true } };
      return { status: 409, data: { error: 'You already have an open P2P request. Continue that conversation or cancel it first.' } };
    }
    throw error;
  }
}

async function handlePost(req, res, actor) {
  const body = req.body || {};
  const action = body.action;

  if (action === 'create_request') {
    const result = await handleCreateRequest(actor, body);
    return json(res, result.status, result.data);
  }

  if (action === 'apply_agent') {
    if (actor.role !== 'member') return fail(res, 403, 'Only member accounts can apply to become a P2P agent.');
    if (actor.agent?.status === 'approved') return fail(res, 409, 'Your P2P agent account is already active.');
    if (actor.agent?.status === 'pending') return fail(res, 409, 'Your agent application is already awaiting review.');
    if (actor.agent?.status === 'suspended') return fail(res, 403, 'Your P2P agent account is suspended. Contact an admin.');
    await sql`
      INSERT INTO p2p_agents (user_id, status)
      VALUES (${actor.id}, 'pending')
      ON CONFLICT (user_id) DO UPDATE SET
        status = CASE WHEN p2p_agents.status IN ('rejected', 'removed') THEN 'pending' ELSE p2p_agents.status END,
        updated_at = NOW()
    `;
    await audit(actor.id, 'agent_application_submitted');
    return json(res, 201, { ok: true });
  }

  if (action === 'send_message') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const request = await getRequest(body.request_id);
    if (!request) return fail(res, 404, 'P2P request not found.');
    if (!canAccessRequest(actor, request)) return fail(res, 403, 'You cannot access this P2P conversation.');
    if (TERMINAL_STATUSES.includes(request.status)) return fail(res, 409, 'This P2P conversation is closed.');
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    let attachment;
    try {
      attachment = attachmentFromBody(body);
    } catch (error) {
      return fail(res, 400, error.message);
    }
    if (!message && !attachment) return fail(res, 400, 'Enter a message or attach payment evidence.');
    if (message.length > 2000) return fail(res, 400, 'Messages must be 2,000 characters or fewer.');
    const messageId = randomUUID();
    const [created] = await sql`
      INSERT INTO p2p_messages
        (id, request_id, author_id, body, attachment_name, attachment_type, attachment_data)
      VALUES
        (${messageId}, ${request.request_id}, ${actor.id}, ${message},
         ${attachment?.name || null}, ${attachment?.type || null}, ${attachment?.data || null})
      RETURNING id, author_id, body, attachment_name, attachment_type, created_at
    `;
    if (attachment && String(actor.id) === String(request.member_id) && request.status === 'awaiting_payment') {
      await sql`UPDATE p2p_requests SET status = 'payment_submitted', updated_at = NOW() WHERE request_id = ${request.request_id} AND status = 'awaiting_payment'`;
      await audit(actor.id, 'payment_evidence_submitted', request.request_id);
    } else {
      await audit(actor.id, 'message_sent', request.request_id, { hasAttachment: Boolean(attachment) });
    }
    return json(res, 201, { message: { ...created, attachment: attachment ? { name: attachment.name, type: attachment.type } : null } });
  }

  if (action === 'send_configured_instructions') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const request = await getRequest(body.request_id);
    if (!request) return fail(res, 404, 'P2P request not found.');
    const isAssignedAgent = String(request.agent_id) === String(actor.id)
      && actor.agent?.status === 'approved';
    if (actor.role !== 'admin' && !isAssignedAgent) {
      return fail(res, 403, 'Only an admin or the assigned approved agent can send payment instructions.');
    }
    if (!ACTIVE_STATUSES.includes(request.status)) return fail(res, 409, 'This P2P request is closed.');

    const instructions = [
      [`Pay via ${request.pay_method_name}`, request.pay_instructions],
      [`Receive via ${request.receive_method_name}`, request.receive_instructions]
    ].map(([label, details]) => `${label}:\n${details}`);
    if (instructions.some(message => message.length > 2000)) {
      return fail(res, 409, 'Configured instructions exceed the chat message limit. Update the payment method details before sending.');
    }
    const statements = instructions.map(message => sql`
      INSERT INTO p2p_messages (id, request_id, author_id, body)
      VALUES (${randomUUID()}, ${request.request_id}, ${actor.id}, ${message})
    `);
    statements.push(sql`
      INSERT INTO p2p_audit_logs (actor_id, action, request_id, details)
      VALUES (${actor.id}, 'configured_payment_instructions_sent', ${request.request_id},
              ${JSON.stringify({ pay_method_name: request.pay_method_name, receive_method_name: request.receive_method_name })}::jsonb)
    `);
    await sql.transaction(statements);
    return json(res, 201, { ok: true });
  }

  if (action === 'set_status') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const request = await getRequest(body.request_id);
    if (!request) return fail(res, 404, 'P2P request not found.');
    if (actor.role !== 'admin' && String(request.agent_id) !== String(actor.id)) return fail(res, 403, 'Only the assigned agent or an admin can update this request.');
    if (actor.role !== 'admin' && actor.agent?.status !== 'approved') return fail(res, 403, 'Approved agent access is required.');
    const nextStatus = body.status;
    const allowed = {
      agent_assigned: ['awaiting_payment', 'disputed'],
      awaiting_payment: ['under_verification', 'disputed'],
      payment_submitted: ['under_verification', 'disputed'],
      under_verification: ['disputed'],
      disputed: ['under_verification', 'awaiting_payment']
    };
    if (!allowed[request.status]?.includes(nextStatus)) return fail(res, 409, 'That status transition is not allowed.');
    if (nextStatus === 'under_verification') {
      const [evidence] = await sql`
        SELECT EXISTS (
          SELECT 1 FROM p2p_messages
          WHERE request_id = ${request.request_id} AND author_id = ${request.member_id}
            AND attachment_data IS NOT NULL
        ) AS has_evidence
      `;
      if (!evidence?.has_evidence) return fail(res, 409, 'Member payment evidence must be submitted before verification.');
    }
    const [updated] = await sql`
      UPDATE p2p_requests SET status = ${nextStatus}, updated_at = NOW()
      WHERE request_id = ${request.request_id} AND status = ${request.status}
      RETURNING request_id, status
    `;
    if (!updated) return fail(res, 409, 'The request changed. Refresh and try again.');
    await audit(actor.id, 'status_changed', request.request_id, { from: request.status, to: nextStatus });
    return json(res, 200, { request: updated });
  }

  if (action === 'verify_payment') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const request = await getRequest(body.request_id);
    if (!request) return fail(res, 404, 'P2P request not found.');
    if (!canVerifyP2pPayment(actor, request)) {
      return fail(res, 403, 'Only an admin or a permitted assigned agent can verify this payment.');
    }
    const [evidence] = await sql`
      SELECT EXISTS (
        SELECT 1 FROM p2p_messages
        WHERE request_id = ${request.request_id} AND author_id = ${request.member_id}
          AND attachment_data IS NOT NULL
      ) AS has_evidence
    `;
    if (!evidence?.has_evidence) return fail(res, 409, 'Member payment evidence is required before verification.');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
    const [verified] = await sql`
      WITH updated AS (
        UPDATE p2p_requests
        SET status = 'payment_verified', updated_at = NOW()
        WHERE request_id = ${request.request_id}
          AND status IN ('payment_submitted', 'under_verification', 'disputed')
        RETURNING request_id
      ), verification AS (
        INSERT INTO p2p_payment_verifications (request_id, verifier_id, verification_note)
        SELECT request_id, ${actor.id}, ${note || null} FROM updated
        RETURNING request_id, verifier_id, verified_at
      ), audit_entry AS (
        INSERT INTO p2p_audit_logs (actor_id, action, request_id, details)
        SELECT ${actor.id}, 'payment_receipt_verified', request_id,
               ${JSON.stringify({ note })}::jsonb
        FROM verification
        RETURNING request_id
      )
      SELECT verification.request_id, 'payment_verified' AS status,
             verification.verifier_id, verification.verified_at
      FROM verification JOIN audit_entry USING (request_id)
    `;
    if (!verified) return fail(res, 409, 'The request changed. Refresh and try again.');
    return json(res, 200, { request: verified });
  }

  if (action === 'decide_payment') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const request = await getRequest(body.request_id);
    if (!request) return fail(res, 404, 'P2P request not found.');
    if (!['approved', 'rejected'].includes(body.decision)) return fail(res, 400, 'Choose approve or reject.');
    if (actor.role !== 'admin') return fail(res, 403, 'Only an admin can approve or reject a deposit.');
    if (!canDecideP2pDeposit(actor, request, body.decision)) {
      return fail(res, 409, body.decision === 'approved'
        ? 'Payment receipt must be verified before approving the deposit.'
        : 'This request cannot be rejected in its current status.');
    }
    const [evidence] = await sql`
      SELECT EXISTS (
        SELECT 1 FROM p2p_messages
        WHERE request_id = ${request.request_id} AND author_id = ${request.member_id}
          AND attachment_data IS NOT NULL
      ) AS has_evidence
    `;
    if (!evidence?.has_evidence) return fail(res, 409, 'Member payment evidence is required before deciding this deposit.');
    if (body.decision === 'approved' && !validAmount(body.credit_usdt)) return fail(res, 400, 'Enter the verified USDT credit amount.');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
    if (body.decision === 'approved') {
      const [approved] = await sql`
        WITH verified AS (
          UPDATE p2p_requests
          SET status = 'approved', credit_usdt = ${body.credit_usdt}, reviewed_by = ${actor.id},
              reviewed_at = NOW(), decision_note = ${note || null}, updated_at = NOW()
          WHERE request_id = ${request.request_id}
            AND status = 'payment_verified'
          RETURNING request_id, member_id, credit_usdt
        ), ledger AS (
          INSERT INTO p2p_wallet_ledger (user_id, request_id, actor_id, amount)
          SELECT member_id, request_id, ${actor.id}, credit_usdt FROM verified
          RETURNING request_id, user_id, amount
        ), balance AS (
          UPDATE users
          SET usdt_balance = COALESCE(users.usdt_balance, 0) + ledger.amount
          FROM ledger
          WHERE users.id = ledger.user_id
          RETURNING users.id, ledger.request_id, ledger.amount
        ), audit_entry AS (
          INSERT INTO p2p_audit_logs (actor_id, action, request_id, details)
          SELECT ${actor.id}, 'deposit_approved', balance.request_id,
                 ${JSON.stringify({ credit_usdt: body.credit_usdt, note })}::jsonb
          FROM balance
          RETURNING request_id
        )
        SELECT verified.request_id, verified.member_id, verified.credit_usdt
        FROM verified JOIN balance USING (request_id) JOIN audit_entry USING (request_id)
      `;
      if (!approved) return fail(res, 409, 'The request was already processed.');
      return json(res, 200, { request: approved });
    }

    const [updated] = await sql`
      UPDATE p2p_requests SET status = 'rejected', reviewed_by = ${actor.id}, reviewed_at = NOW(),
        decision_note = ${note || null}, updated_at = NOW()
      WHERE request_id = ${request.request_id}
        AND status IN ('payment_submitted', 'under_verification', 'payment_verified', 'disputed')
      RETURNING request_id, status
    `;
    if (!updated) return fail(res, 409, 'The request was already processed.');
    await audit(actor.id, 'deposit_rejected', request.request_id, { note });
    return json(res, 200, { request: updated });
  }

  if (action === 'cancel_request') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const [updated] = await sql`
      UPDATE p2p_requests SET status = 'cancelled', updated_at = NOW()
      WHERE request_id = ${body.request_id}
        AND (
          (${actor.role} = 'admin' AND status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'disputed'))
          OR (member_id = ${actor.id} AND status IN ('pending', 'agent_assigned', 'awaiting_payment'))
        )
      RETURNING request_id, status
    `;
    if (!updated) return fail(res, 409, 'This request cannot be cancelled.');
    await audit(actor.id, 'request_cancelled', body.request_id);
    return json(res, 200, { request: updated });
  }

  if (action === 'open_dispute') {
    if (!validUuid(body.request_id)) return fail(res, 400, 'A valid request ID is required.');
    const [updated] = await sql`
      UPDATE p2p_requests SET status = 'disputed', updated_at = NOW()
      WHERE request_id = ${body.request_id} AND member_id = ${actor.id}
        AND status IN ('pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification')
      RETURNING request_id, status
    `;
    if (!updated) return fail(res, 409, 'This request cannot be disputed.');
    await audit(actor.id, 'dispute_opened', body.request_id);
    return json(res, 200, { request: updated });
  }

  if (action === 'assign_agent') {
    if (actor.role !== 'admin') return fail(res, 403, 'Admin privileges required.');
    const request = await getRequest(body.request_id);
    if (!request) return fail(res, 404, 'P2P request not found.');
    const [agent] = await sql`
      SELECT user_id FROM p2p_agents WHERE user_id = ${body.agent_id} AND status = 'approved' LIMIT 1
    `;
    if (!agent) return fail(res, 400, 'Choose an approved agent.');
    if (!ACTIVE_STATUSES.includes(request.status)) return fail(res, 409, 'Only active requests can be assigned.');
    const nextStatus = request.status === 'pending' ? 'agent_assigned' : request.status;
    const [updated] = await sql`
      UPDATE p2p_requests SET agent_id = ${agent.user_id}, status = ${nextStatus}, updated_at = NOW()
      WHERE request_id = ${request.request_id} RETURNING request_id, status, agent_id
    `;
    await audit(actor.id, 'agent_assigned', request.request_id, { agent_id: agent.user_id });
    return json(res, 200, { request: updated });
  }

  if (action === 'agent_add') {
    if (actor.role !== 'admin') return fail(res, 403, 'Admin privileges required.');
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || email.length > 254) return fail(res, 400, 'Enter an existing member email address.');
    const [user] = await sql`SELECT id, role FROM users WHERE email = ${email} LIMIT 1`;
    if (!user || user.role !== 'member') return fail(res, 404, 'An existing member account was not found.');
    await sql`
      INSERT INTO p2p_agents (user_id, status)
      VALUES (${user.id}, 'approved')
      ON CONFLICT (user_id) DO UPDATE SET status = 'approved', updated_at = NOW()
    `;
    await audit(actor.id, 'agent_added', null, { user_id: user.id });
    return json(res, 201, { ok: true });
  }

  if (action === 'agent_decision') {
    if (actor.role !== 'admin') return fail(res, 403, 'Admin privileges required.');
    if (!['approved', 'rejected', 'suspended', 'removed'].includes(body.status)) return fail(res, 400, 'Invalid agent status.');
    const [agent] = await sql`
      UPDATE p2p_agents SET status = ${body.status},
        is_available = CASE WHEN ${body.status} = 'approved' THEN is_available ELSE FALSE END,
        updated_at = NOW()
      WHERE user_id = ${body.user_id} RETURNING user_id, status
    `;
    if (!agent) return fail(res, 404, 'Agent application not found.');
    await audit(actor.id, `agent_${body.status}`, null, { user_id: body.user_id });
    return json(res, 200, { agent });
  }

  if (action === 'agent_settings') {
    if (actor.role !== 'admin') return fail(res, 403, 'Admin privileges required.');
    if (typeof body.can_verify_payments !== 'boolean') return fail(res, 400, 'Payment verification permission must be specified.');
    const [agent] = await sql`
      UPDATE p2p_agents SET can_verify_payments = ${body.can_verify_payments}, updated_at = NOW()
      WHERE user_id = ${body.user_id} AND status = 'approved' RETURNING user_id, can_verify_payments
    `;
    if (!agent) return fail(res, 404, 'Approved agent not found.');
    await audit(actor.id, 'agent_permissions_updated', null, { user_id: body.user_id, can_verify_payments: body.can_verify_payments });
    return json(res, 200, { agent });
  }

  if (action === 'availability') {
    if (actor.agent?.status !== 'approved') return fail(res, 403, 'Approved agent access is required.');
    if (typeof body.available !== 'boolean') return fail(res, 400, 'Availability must be specified.');
    await sql`
      UPDATE p2p_agents SET is_available = ${body.available},
        last_seen_at = NOW(), updated_at = NOW()
      WHERE user_id = ${actor.id} AND status = 'approved'
    `;
    return json(res, 200, { available: body.available });
  }

  if (action === 'save_method') {
    if (actor.role !== 'admin') return fail(res, 403, 'Admin privileges required.');
    const id = validUuid(body.id) ? body.id : randomUUID();
    const currency = String(body.currency || '').toUpperCase();
    const direction = body.direction;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : '';
    if (!CURRENCIES.has(currency) || !['pay', 'receive'].includes(direction)) return fail(res, 400, 'Choose a supported currency and payment direction.');
    if (!name || name.length > 100 || !instructions || instructions.length > 2000) return fail(res, 400, 'Enter a method name and payment instructions (up to 2,000 characters).');
    const [method] = await sql`
      INSERT INTO p2p_payment_methods (id, currency, direction, name, instructions, is_active)
      VALUES (${id}, ${currency}, ${direction}, ${name}, ${instructions}, ${body.is_active !== false})
      ON CONFLICT (id) DO UPDATE SET currency = EXCLUDED.currency, direction = EXCLUDED.direction,
        name = EXCLUDED.name, instructions = EXCLUDED.instructions, is_active = EXCLUDED.is_active, updated_at = NOW()
      RETURNING *
    `;
    await audit(actor.id, 'payment_method_saved', null, { method_id: method.id, currency, direction });
    return json(res, 200, { method });
  }

  if (action === 'toggle_method') {
    if (actor.role !== 'admin' || !validUuid(body.method_id) || typeof body.is_active !== 'boolean') return fail(res, 403, 'Admin privileges and a valid method are required.');
    const [method] = await sql`
      UPDATE p2p_payment_methods SET is_active = ${body.is_active}, updated_at = NOW()
      WHERE id = ${body.method_id} RETURNING id, is_active
    `;
    if (!method) return fail(res, 404, 'Payment method not found.');
    await audit(actor.id, 'payment_method_toggled', null, { method_id: method.id, is_active: method.is_active });
    return json(res, 200, { method });
  }

  if (action === 'read_notifications') {
    if (actor.role !== 'admin') return fail(res, 403, 'Admin privileges required.');
    await sql`
      UPDATE p2p_notifications SET read_at = NOW()
      WHERE admin_id = ${actor.id} AND read_at IS NULL
    `;
    return json(res, 200, { ok: true });
  }

  return fail(res, 400, 'Unknown P2P action.');
}

export default async function handler(req, res, url) {
  try {
    const actor = await getActor(req);
    if (!actor) return fail(res, 401, 'Authentication required.');
    if (req.method === 'GET') return await handleGet(req, res, actor, url);
    if (req.method === 'POST') return await handlePost(req, res, actor);
    return json(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, POST, OPTIONS' });
  } catch (error) {
    console.error('P2P API error:', error);
    return fail(res, 500, 'P2P service is temporarily unavailable.');
  }
}
