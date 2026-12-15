import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDecideP2pDeposit,
  canVerifyP2pPayment,
  redactP2pInstructions
} from '../lib/p2p-workflow.js';

const request = { agent_id: 'agent-1', status: 'payment_submitted' };

test('only admins or explicitly permitted assigned agents can verify submitted payment', () => {
  const verifier = {
    id: 'agent-1',
    role: 'member',
    agent: { status: 'approved', can_verify_payments: true }
  };
  assert.equal(canVerifyP2pPayment(verifier, request), true);
  assert.equal(canVerifyP2pPayment({ ...verifier, id: 'agent-2' }, request), false);
  assert.equal(canVerifyP2pPayment({ ...verifier, agent: { status: 'approved', can_verify_payments: false } }, request), false);
  assert.equal(canVerifyP2pPayment({ id: 'member-1', role: 'member' }, request), false);
  assert.equal(canVerifyP2pPayment({ id: 'admin-1', role: 'admin' }, request), true);
});

test('receipt verification and deposit approval are distinct manual decisions', () => {
  const admin = { id: 'admin-1', role: 'admin' };
  const agent = {
    id: 'agent-1',
    role: 'member',
    agent: { status: 'approved', can_verify_payments: true }
  };
  assert.equal(canDecideP2pDeposit(admin, request, 'approved'), false);
  assert.equal(canDecideP2pDeposit(agent, { ...request, status: 'payment_verified' }, 'approved'), false);
  assert.equal(canDecideP2pDeposit(admin, { ...request, status: 'payment_verified' }, 'approved'), true);
  assert.equal(canDecideP2pDeposit(admin, request, 'rejected'), true);
  assert.equal(canDecideP2pDeposit(agent, request, 'rejected'), false);
});

test('member request payloads never expose configured payment instructions', () => {
  const safeRequest = redactP2pInstructions({
    request_id: 'request-1',
    pay_instructions: 'private bank account details',
    receive_instructions: 'private wallet details'
  });
  assert.equal(safeRequest.pay_instructions, null);
  assert.equal(safeRequest.receive_instructions, null);
  assert.equal(safeRequest.request_id, 'request-1');
});
