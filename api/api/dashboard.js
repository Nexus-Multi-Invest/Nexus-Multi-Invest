import { sql, verifyAuth, json } from '../lib/db.js';

export default async function handler(req, res) {
  const auth = await verifyAuth(req);
  if (!auth) return json(res, 401, { error: 'Unauthorized' });

  try {
    if (req.method === 'GET') {
      const [user] = await sql`
        SELECT id, full_name, email, role, kyc_status, trade_locked, usdt_balance, btc_balance, eth_balance
        FROM users WHERE id = ${auth.id}
      `;
      const trades = await sql`
        SELECT * FROM trades WHERE user_id = ${auth.id} ORDER BY created_at DESC LIMIT 50
      `;
      const transactions = await sql`
        SELECT * FROM transactions WHERE user_id = ${auth.id} ORDER BY created_at DESC LIMIT 30
      `;
      const approvals = await sql`
        SELECT * FROM approvals WHERE user_id = ${auth.id} ORDER BY created_at DESC LIMIT 30
      `;
      return json(res, 200, { user, trades, transactions, approvals });
    }

    if (req.method === 'POST') {
      const { action } = req.body || {};

      // Place Trade (Buy / Sell)
      if (action === 'place_trade') {
        const { symbol, category, side, amount_usd, entry_price } = req.body;
        const [user] = await sql`SELECT usdt_balance, trade_locked FROM users WHERE id = ${auth.id}`;
        if (!user) return json(res, 404, { error: 'User not found.' });
        if (user.trade_locked) return json(res, 403, { error: 'Trading is currently locked on your account.' });
        if (side === 'Buy' && Number(user.usdt_balance) < Number(amount_usd)) {
          return json(res, 400, { error: 'Insufficient USDT balance.' });
        }

        if (side === 'Buy') {
          await sql`UPDATE users SET usdt_balance = usdt_balance - ${amount_usd} WHERE id = ${auth.id}`;
        }

        const [trade] = await sql`
          INSERT INTO trades (user_id, symbol, category, side, amount_usd, entry_price, status)
          VALUES (${auth.id}, ${symbol}, ${category || 'crypto'}, ${side}, ${amount_usd}, ${entry_price}, 'open')
          RETURNING *
        `;
        return json(res, 201, { trade });
      }

      // Deposit or Withdraw Request (goes to Admin queue)
      if (action === 'finance_request') {
        const { tx_type, asset, amount, tx_ref } = req.body;
        const [tx] = await sql`
          INSERT INTO transactions (user_id, tx_type, asset, amount, tx_ref, status)
          VALUES (${auth.id}, ${tx_type}, ${asset || 'USDT'}, ${amount}, ${tx_ref || null}, 'pending')
          RETURNING *
        `;
        return json(res, 201, { transaction: tx });
      }

      // Subscription / Invest / Custom Asset Approval Request
      if (action === 'approval_request') {
        const { request_type, title, amount_usd, metadata } = req.body;
        const [item] = await sql`
          INSERT INTO approvals (user_id, request_type, title, amount_usd, metadata, status)
          VALUES (${auth.id}, ${request_type}, ${title}, ${amount_usd || 0}, ${JSON.stringify(metadata || {})}::jsonb, 'pending')
          RETURNING *
        `;
        return json(res, 201, { approval: item });
      }
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
}
