import test from 'node:test';
import assert from 'node:assert/strict';
import {
  P2P_CURRENCIES,
  parseP2pAttachment,
  validP2pAmount,
  validP2pUuid
} from '../lib/p2p-validation.js';

test('uses confirmed ISO currencies and validates precise positive amounts', () => {
  assert.deepEqual(P2P_CURRENCIES, ['USD', 'GBP', 'EUR', 'BDT', 'INR', 'CNY', 'AUD', 'CAD', 'HKD']);
  assert.ok(P2P_CURRENCIES.includes('CNY'));
  assert.equal(P2P_CURRENCIES.includes('YUN'), false);
  assert.equal(validP2pUuid('9c773c2c-cdd6-4f37-9eab-e2e78cb23cf2'), true);
  assert.equal(validP2pUuid('not-a-uuid'), false);
  assert.equal(validP2pAmount('12.12345678'), true);
  assert.equal(validP2pAmount('0.00000001'), true);
  assert.equal(validP2pAmount('0'), false);
  assert.equal(validP2pAmount('-1'), false);
  assert.equal(validP2pAmount('1.123456789'), false);
  assert.equal(validP2pAmount('1000000000001'), false);
});

test('accepts a signature-verified attachment and sanitizes its filename', () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  const parsed = parseP2pAttachment({
    attachment: {
      name: '../../payment proof.png',
      type: 'image/png',
      data: `data:image/png;base64,${png.toString('base64')}`
    }
  });
  assert.equal(parsed.name, '.._.._payment_proof.png');
  assert.equal(parsed.type, 'image/png');
  assert.equal(Buffer.from(parsed.data, 'base64').subarray(0, 8).equals(png.subarray(0, 8)), true);
});

test('rejects spoofed, unsupported, and oversized payment evidence', () => {
  assert.throws(() => parseP2pAttachment({
    attachment: { name: 'evidence.png', type: 'image/png', data: Buffer.from('not a PNG').toString('base64') }
  }), /contents do not match/);
  assert.throws(() => parseP2pAttachment({
    attachment: { name: 'evidence.svg', type: 'image/svg+xml', data: Buffer.from('<svg/>').toString('base64') }
  }), /must be a JPEG, PNG, WebP, or PDF/);
  const oversized = Buffer.alloc(3 * 1024 * 1024 + 1, 1);
  assert.throws(() => parseP2pAttachment({
    attachment: { name: 'large.png', type: 'image/png', data: oversized.toString('base64') }
  }), /exceeds the 3 MB limit/);
});
