import bcrypt from 'bcryptjs';
import { sql, signToken, verifyAuth, json } from '../lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

  const { action } = req.body || {};

  try {
    // 1. SIGN UP
    if (action === 'signup') {
      const { full_name, email, phone, investment_goal, password } = req.body;
      if (!full_name || !email || !password) {
        return json(res, 400, { error: 'Full name, email, and password are required.' });
      }

      const password_hash = await bcrypt.hash(password, 10);
      const rows = await sql`
        INSERT INTO users (full_name, email, phone, investment_goal, password_hash)
        VALUES (${full_name}, ${email.toLowerCase().trim()}, ${phone || null}, ${investment_goal || null}, ${password_hash})
        RETURNING id, full_name, email, phone, role, kyc_status, usdt_balance, btc_balance, eth_balance
      `;
      const user = rows[0];
      const token = await signToken({ id: user.id, email: user.email, role: user.role });
      return json(res, 201, { token, user });
    }

    // 2. LOGIN
    if (action === 'login') {
      const { email, password } = req.body;
      const rows = await sql`
        SELECT id, full_name, email, phone, password_hash, role, kyc_status, account_status,
               usdt_balance, btc_balance, eth_balance
        FROM users
        WHERE email = ${String(email || '').toLowerCase().trim()}
        LIMIT 1
      `;
      const user = rows[0];
      if (!user || !user.password_hash) {
        return json(res, 401, { error: 'Invalid email or password.' });
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) return json(res, 401, { error: 'Invalid email or password.' });
      if (user.account_status === 'suspended') {
        return json(res, 403, { error: 'Account suspended. Contact support.' });
      }

      delete user.password_hash;
      const token = await signToken({ id: user.id, email: user.email, role: user.role });
      return json(res, 200, { token, user });
    }

    // 3. SUBMIT KYC
    if (action === 'kyc_submit') {
      const auth = await verifyAuth(req);
      if (!auth) return json(res, 401, { error: 'Unauthorized' });

      const { document_type, front_url, back_url, selfie_url } = req.body;
      await sql`
        INSERT INTO kyc_submissions (user_id, document_type, front_url, back_url, selfie_url)
        VALUES (${auth.id}, ${document_type}, ${front_url}, ${back_url || null}, ${selfie_url})
      `;
      await sql`
        UPDATE users SET kyc_status = 'pending' WHERE id = ${auth.id}
      `;
      return json(res, 200, { ok: true, kyc_status: 'pending' });
    }

    // 4. GET CURRENT PROFILE
    if (action === 'me') {
      const auth = await verifyAuth(req);
      if (!auth) return json(res, 401, { error: 'Unauthorized' });

      const rows = await sql`
        SELECT id, full_name, email, phone, role, kyc_status, trade_locked, account_status,
               usdt_balance, btc_balance, eth_balance
        FROM users WHERE id = ${auth.id} LIMIT 1
      `;
      return json(res, 200, { user: rows[0] || null });
    }

    return json(res, 400, { error: 'Unknown action.' });
  } catch (err) {
    if (err.code === '23505') return json(res, 409, { error: 'Email already registered.' });
    return json(res, 500, { error: err.message });
  }
}
