export const P2P_VERIFIABLE_STATUSES = Object.freeze([
  'payment_submitted',
  'under_verification',
  'disputed'
]);

export const P2P_REJECTABLE_STATUSES = Object.freeze([
  'payment_submitted',
  'under_verification',
  'payment_verified',
  'disputed'
]);

export function canVerifyP2pPayment(actor, request) {
  const isAdmin = actor.role === 'admin';
  const isAssignedVerifier = actor.agent?.status === 'approved'
    && actor.agent.can_verify_payments === true
    && String(request.agent_id) === String(actor.id);
  return (isAdmin || isAssignedVerifier) && P2P_VERIFIABLE_STATUSES.includes(request.status);
}

export function canDecideP2pDeposit(actor, request, decision) {
  if (actor.role !== 'admin') return false;
  if (decision === 'approved') return request.status === 'payment_verified';
  return decision === 'rejected' && P2P_REJECTABLE_STATUSES.includes(request.status);
}

export function redactP2pInstructions(request) {
  return { ...request, pay_instructions: null, receive_instructions: null };
}
