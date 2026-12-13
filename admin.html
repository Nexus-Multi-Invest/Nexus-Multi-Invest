import { sql, verifyAuth, json } from '../lib/db.js';

export default async function handler(req, res) {
  const auth = await verifyAuth(req);
  if (!auth || auth.role !== 'admin') {
    return json(res, 403, { error: 'Admin privileges required.' });
  }

  try {
    if (req.method === 'GET') {
      const users = await sql`SELECT id, full_name, email, phone, role, kyc_status, trade_locked, account_status, usdt_balance, btc_balance, eth_balance, created_at FROM users ORDER BY created_at DESC`;
      const kyc = await sql`
        SELECT k.*, u.full_name, u.email
        FROM kyc_submissions k JOIN users u ON u.id = k.user_id
        ORDER BY k.created_at DESC
      `;
      const transactions = await sql`
        SELECT t.*, u.full_name, u.email
        FROM transactions t JOIN users u ON u.id = t.user_id
        ORDER BY t.created_at DESC
      `;
      const trades = await sql`
        SELECT tr.*, u.full_name, u.email
        FROM trades tr JOIN users u ON u.id = tr.user_id
        ORDER BY tr.created_at DESC
      `;
      const approvals = await sql`
        SELECT a.*, u.full_name, u.email
        FROM approvals a JOIN users u ON u.id = a.user_id
        ORDER BY a.created_at DESC
      `;
      const auditLogs = await sql`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 30`;

      return json(res, 200, { users, kyc, transactions, trades, approvals, auditLogs });
    }

    if (req.method === 'POST') {
      const { action, bypass = false } = req.body || {};

      // 1. User Management (Balance, Lock, Status)
      if (action === 'update_user') {
        const { user_id, usdt_delta, trade_locked, account_status } = req.body;
        if (typeof usdt_delta === 'number') {
          await sql`UPDATE users SET usdt_balance = GREATEST(0, usdt_balance + ${usdt_delta}) WHERE id = ${user_id}`;
        }
        if (typeof trade_locked === 'boolean') {
          await sql`UPDATE users SET trade_locked = ${trade_locked} WHERE id = ${user_id}`;
        }
        if (account_status) {
          await sql`UPDATE users SET account_status = ${account_status} WHERE id = ${user_id}`;
        }
        await sql`
          INSERT INTO audit_logs (admin_id, action, target_table, target_id, bypass_used, details)
          VALUES (${auth.id}, 'update_user', 'users', ${user_id}, ${bypass}, ${JSON.stringify(req.body)}::jsonb)
        `;
        return json(res, 200, { ok: true });
      }

      // 2. KYC Decision
      if (action === 'decide_kyc') {
        const { kyc_id, user_id, decision, rejection_reason } = req.body;
        await sql`
          UPDATE kyc_submissions
          SET status = ${decision}, rejection_reason = ${rejection_reason || null}, reviewed_by = ${auth.id}, reviewed_at = NOW()
          WHERE id = ${kyc_id}
        `;
        await sql`UPDATE users SET kyc_status = ${decision} WHERE id = ${user_id}`;
        await sql`
          INSERT INTO audit_logs (admin_id, action, target_table, target_id, bypass_used, details)
          VALUES (${auth.id}, ${`kyc_${decision}`}, 'kyc_submissions', ${kyc_id}, ${bypass}, ${JSON.stringify({ user_id })}::jsonb)
        `;
        return json(res, 200, { ok: true });
      }

      // 3. Deposit / Withdraw Approval
      if (action === 'decide_finance') {
        const { tx_id, decision } = req.body;
        const [tx] = await sql`SELECT * FROM transactions WHERE id = ${tx_id}`;
        if (!tx) return json(res, 404, { error: 'Transaction not found.' });

        await sql`
          UPDATE transactions SET status = ${decision}, reviewed_by = ${auth.id}, reviewed_at = NOW()
          WHERE id = ${tx_id}
        `;

        if (decision === 'approved' && tx.asset === 'USDT') {
          if (tx.tx_type === 'deposit') {
            await sql`UPDATE users SET usdt_balance = usdt_balance + ${tx.amount} WHERE id = ${tx.user_id}`;
          } else if (tx.tx_type === 'withdraw') {
            await sql`UPDATE users SET usdt_balance = GREATEST(0, usdt_balance - ${tx.amount}) WHERE id = ${tx.user_id}`;
          }
        }

        await sql`
          INSERT INTO audit_logs (admin_id, action, target_table, target_id, bypass_used, details)
          VALUES (${auth.id}, ${`finance_${decision}`}, 'transactions', ${tx_id}, ${bypass}, ${JSON.stringify(tx)}::jsonb)
        `;
        return json(res, 200, { ok: true });
      }

      // 4. Trade Control (Force Fill, Cancel, Adjust PnL)
      if (action === 'control_trade') {
        const { trade_id, status, pnl_usd } = req.body;
        const [trade] = await sql`
          UPDATE trades
          SET status = COALESCE(${status || null}, status),
              pnl_usd = COALESCE(${pnl_usd ?? null}, pnl_usd),
              controlled_by = ${auth.id}
          WHERE id = ${trade_id}
          RETURNING *
        `;
        if (trade && status === 'filled') {
          const payout = Number(trade.amount_usd) + Number(trade.pnl_usd || 0);
          await sql`UPDATE users SET usdt_balance = GREATEST(0, usdt_balance + ${payout}) WHERE id = ${trade.user_id}`;
        }
        await sql`
          INSERT INTO audit_logs (admin_id, action, target_table, target_id, bypass_used, details)
          VALUES (${auth.id}, 'control_trade', 'trades', ${trade_id}, ${bypass}, ${JSON.stringify({ status, pnl_usd })}::jsonb)
        `;
        return json(res, 200, { ok: true });
      }

      // 5. Subscription / Buy / Sell / Invest Approval
      if (action === 'decide_approval') {
        const { approval_id, decision } = req.body;
        const [app] = await sql`
          UPDATE approvals
          SET status = ${decision}, reviewed_by = ${auth.id}, reviewed_at = NOW()
          WHERE id = ${approval_id}
          RETURNING *
        `;
        if (app && decision === 'approved' && Number(app.amount_usd) > 0) {
          await sql`UPDATE users SET usdt_balance = GREATEST(0, usdt_balance - ${app.amount_usd}) WHERE id = ${app.user_id}`;
        }
        await sql`
          INSERT INTO audit_logs (admin_id, action, target_table, target_id, bypass_used, details)
          VALUES (${auth.id}, ${`approval_${decision}`}, 'approvals', ${approval_id}, ${bypass}, ${JSON.stringify(app || {})}::jsonb)
        `;
        return json(res, 200, { ok: true });
      }

      // 6. Neon Bypass Bulk Overrides
      if (action === 'neon_bypass_bulk') {
        const { mode } = req.body;
        if (mode === 'approve_all_kyc') {
          await sql`UPDATE kyc_submissions SET status = 'approved', reviewed_by = ${auth.id}, reviewed_at = NOW() WHERE status = 'pending'`;
          await sql`UPDATE users SET kyc_status = 'approved' WHERE kyc_status = 'pending'`;
        } else if (mode === 'settle_all_trades') {
          await sql`UPDATE trades SET status = 'filled', controlled_by = ${auth.id} WHERE status IN ('open', 'pending')`;
        } else if (mode === 'approve_all_requests') {
          await sql`UPDATE approvals SET status = 'approved', reviewed_by = ${auth.id}, reviewed_at = NOW() WHERE status = 'pending'`;
        }
        await sql`
          INSERT INTO audit_logs (admin_id, action, target_table, bypass_used, details)
          VALUES (${auth.id}, ${`bypass_${mode}`}, 'multiple', TRUE, ${JSON.stringify({ mode })}::jsonb)
        `;
        return json(res, 200, { ok: true });
      }
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
}
