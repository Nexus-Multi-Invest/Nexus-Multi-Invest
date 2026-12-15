import { Buffer } from 'node:buffer';

export const P2P_CURRENCIES = Object.freeze(['USD', 'GBP', 'EUR', 'BDT', 'INR', 'CNY', 'AUD', 'CAD', 'HKD']);
export const P2P_ACTIVE_STATUSES = Object.freeze([
  'pending',
  'agent_assigned',
  'awaiting_payment',
  'payment_submitted',
  'under_verification',
  'payment_verified',
  'disputed'
]);
export const P2P_TERMINAL_STATUSES = Object.freeze(['approved', 'rejected', 'cancelled']);
export const P2P_MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
const allowedAttachmentTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export function validP2pUuid(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function validP2pAmount(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  const text = String(value).trim();
  if (!/^\d{1,13}(?:\.\d{1,8})?$/.test(text)) return false;
  const amount = Number(text);
  return Number.isFinite(amount) && amount > 0 && amount <= 1_000_000_000_000;
}

export function parseP2pAttachment(body) {
  const raw = body?.attachment;
  if (!raw) return null;
  if (!allowedAttachmentTypes.has(raw.type) || typeof raw.name !== 'string' || typeof raw.data !== 'string') {
    throw new Error('Attachment must be a JPEG, PNG, WebP, or PDF file.');
  }
  const data = raw.data.replace(/^data:[^;]+;base64,/, '');
  if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length > Math.ceil(P2P_MAX_ATTACHMENT_BYTES * 4 / 3)) {
    throw new Error('Attachment is invalid or exceeds the 3 MB limit.');
  }
  const buffer = Buffer.from(data, 'base64');
  if (!buffer.length || buffer.length > P2P_MAX_ATTACHMENT_BYTES) {
    throw new Error('Attachment is invalid or exceeds the 3 MB limit.');
  }
  const isValid =
    (raw.type === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    || (raw.type === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    || (raw.type === 'image/webp' && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP')
    || (raw.type === 'application/pdf' && buffer.subarray(0, 5).toString() === '%PDF-');
  if (!isValid) throw new Error('Attachment contents do not match the selected file type.');
  const safeName = raw.name.replace(/[^\w.-]/g, '_').slice(0, 120) || 'payment-evidence';
  return { name: safeName, type: raw.type, data: buffer.toString('base64') };
}
