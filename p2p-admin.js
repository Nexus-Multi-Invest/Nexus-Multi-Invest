const adminP2pToken = localStorage.getItem('nexus_token');
if (!adminP2pToken) window.location.replace('auth.html?mode=login');

const adminP2pState = { data: null, requestId: null, polling: false };
const adminP2pStatusLabels = {
  pending: 'Pending', agent_assigned: 'Agent assigned', awaiting_payment: 'Awaiting payment',
  payment_submitted: 'Payment submitted', under_verification: 'Under verification',
  payment_verified: 'Payment verified',
  approved: 'Approved', rejected: 'Rejected', disputed: 'Disputed', cancelled: 'Cancelled'
};

async function adminP2pApi(method = 'GET', body = null, query = '') {
  const response = await fetch(`/api/p2p${query}`, {
    method, cache: 'no-store',
    headers: {
      Authorization: `Bearer ${adminP2pToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) {
    localStorage.removeItem('nexus_token');
    localStorage.removeItem('nexus_user');
    window.location.replace('auth.html?mode=login');
    throw new Error('Your session expired.');
  }
  if (response.status === 403) {
    window.location.replace('dashboard.html');
    throw new Error('Admin access required.');
  }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

function adminP2pToast(message) {
  const toast = document.getElementById('adminToast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(window.adminP2pToastTimer);
  window.adminP2pToastTimer = setTimeout(() => toast.classList.add('hidden'), 3500);
}

function p2pBadgeClass(status) {
  if (status === 'approved' || status === 'active') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  if (status === 'rejected' || status === 'removed') return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
  if (status === 'disputed' || status === 'suspended' || status === 'pending') return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
}

function appendButton(parent, text, className, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', handler);
  parent.append(button);
  return button;
}

function renderAdminRequests() {
  const requests = adminP2pState.data?.requests || [];
  const statusFilter = document.getElementById('requestFilter').value;
  const shown = requests.filter(request => statusFilter === 'all' || request.status === statusFilter);
  const list = document.getElementById('requestList');
  list.replaceChildren();
  if (!shown.length) {
    list.textContent = 'No requests match this status.';
    return;
  }
  shown.forEach(request => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `w-full rounded-xl border p-3 text-left transition hover:border-sky-500/50 ${request.request_id === adminP2pState.requestId ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-800 bg-[#060c1b]'}`;
    card.addEventListener('click', () => selectAdminRequest(request.request_id));
    const row = document.createElement('div');
    row.className = 'flex flex-wrap items-center justify-between gap-2';
    const code = document.createElement('span');
    code.className = 'font-mono font-bold text-white';
    code.textContent = request.request_code;
    const badge = document.createElement('span');
    badge.className = `rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${p2pBadgeClass(request.status)}`;
    badge.textContent = adminP2pStatusLabels[request.status] || request.status;
    row.append(code, badge);
    const info = document.createElement('p');
    info.className = 'mt-1 text-[11px] text-slate-400';
    info.textContent = `${request.member_name} · ${request.amount} ${request.currency} · ${new Date(request.created_at).toLocaleString()}`;
    const assigned = document.createElement('p');
    assigned.className = 'mt-1 text-[10px] text-slate-500';
    assigned.textContent = `Agent: ${request.agent_name || 'Unassigned'} · ${request.pay_method_name} → ${request.receive_method_name}`;
    card.append(row, info, assigned);
    list.append(card);
  });
}

function renderAgents() {
  const agents = adminP2pState.data?.agents || [];
  const list = document.getElementById('agentList');
  list.replaceChildren();
  if (!agents.length) {
    list.textContent = 'No applications or agents yet.';
    return;
  }
  agents.forEach(agent => {
    const card = document.createElement('article');
    card.className = 'rounded-xl border border-slate-800 bg-[#060c1b] p-3';
    const head = document.createElement('div');
    head.className = 'flex flex-wrap items-center justify-between gap-2';
    const identity = document.createElement('div');
    identity.className = 'min-w-0';
    const name = document.createElement('p');
    name.className = 'truncate font-semibold text-white';
    name.textContent = agent.full_name || agent.email;
    const email = document.createElement('p');
    email.className = 'mt-0.5 truncate text-[10px] text-slate-400';
    email.textContent = agent.email;
    identity.append(name, email);
    const status = document.createElement('span');
    status.className = `rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${p2pBadgeClass(agent.status)}`;
    status.textContent = agent.status;
    head.append(identity, status);
    const availability = document.createElement('p');
    availability.className = 'mt-2 text-[10px] text-slate-400';
    const online = agent.last_seen_at && Date.now() - Date.parse(agent.last_seen_at) < 90_000;
    availability.textContent = `Availability: ${agent.is_available ? 'Available' : 'Unavailable'} · ${online ? 'Online' : 'Offline'} · Payment verification: ${agent.can_verify_payments ? 'permitted' : 'not permitted'}`;
    card.append(head, availability);
    const controls = document.createElement('div');
    controls.className = 'mt-2 flex flex-wrap gap-1.5';
    if (agent.status === 'pending') {
      appendButton(controls, 'Approve', 'rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300', () => updateAgent(agent.user_id, 'approved'));
      appendButton(controls, 'Reject', 'rounded-lg bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-300', () => updateAgent(agent.user_id, 'rejected'));
    }
    if (agent.status === 'approved') {
      const permission = document.createElement('label');
      permission.className = 'flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-[10px] text-slate-300';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(agent.can_verify_payments);
      checkbox.className = 'accent-sky-400';
      checkbox.addEventListener('change', () => setAgentPermission(agent.user_id, checkbox.checked));
      permission.append(checkbox, document.createTextNode('Can verify payments'));
      controls.append(permission);
      appendButton(controls, 'Suspend', 'rounded-lg border border-amber-500/30 px-2.5 py-1 text-[10px] font-semibold text-amber-300', () => updateAgent(agent.user_id, 'suspended'));
      appendButton(controls, 'Remove', 'rounded-lg border border-rose-500/30 px-2.5 py-1 text-[10px] font-semibold text-rose-300', () => updateAgent(agent.user_id, 'removed'));
    }
    if (['suspended', 'rejected'].includes(agent.status)) {
      appendButton(controls, 'Activate', 'rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300', () => updateAgent(agent.user_id, 'approved'));
      appendButton(controls, 'Remove', 'rounded-lg border border-rose-500/30 px-2.5 py-1 text-[10px] font-semibold text-rose-300', () => updateAgent(agent.user_id, 'removed'));
    }
    card.append(controls);
    list.append(card);
  });
}

function renderMethods() {
  const methods = adminP2pState.data?.methods || [];
  const list = document.getElementById('methodList');
  list.replaceChildren();
  if (!methods.length) {
    list.textContent = 'No payment methods are configured. Members cannot create requests until methods are added.';
    return;
  }
  methods.forEach(method => {
    const row = document.createElement('article');
    row.className = 'flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-800 bg-[#060c1b] p-3';
    const details = document.createElement('div');
    details.className = 'min-w-0 flex-1';
    const title = document.createElement('p');
    title.className = 'font-semibold text-white';
    title.textContent = `${method.currency} · ${method.direction === 'pay' ? 'Pay using' : 'Receive using'} · ${method.name}`;
    const instructions = document.createElement('p');
    instructions.className = 'mt-1 whitespace-pre-wrap break-words text-[10px] leading-4 text-slate-400';
    instructions.textContent = method.instructions;
    const status = document.createElement('span');
    status.className = `mt-1 inline-block rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${p2pBadgeClass(method.is_active ? 'active' : 'inactive')}`;
    status.textContent = method.is_active ? 'Active' : 'Inactive';
    details.append(title, instructions, status);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rounded-lg border border-slate-700 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800';
    button.textContent = method.is_active ? 'Deactivate' : 'Activate';
    button.addEventListener('click', () => toggleMethod(method.id, !method.is_active));
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'rounded-lg border border-slate-700 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => editPaymentMethod(method));
    const controls = document.createElement('div');
    controls.className = 'flex gap-1.5';
    controls.append(edit, button);
    row.append(details, controls);
    list.append(row);
  });
}

function renderAudit() {
  const logs = adminP2pState.data?.auditLogs || [];
  const list = document.getElementById('auditList');
  list.replaceChildren();
  if (!logs.length) {
    list.textContent = 'No P2P audit events yet.';
    return;
  }
  logs.forEach(log => {
    const row = document.createElement('div');
    row.className = 'rounded-lg border border-slate-800 bg-[#060c1b] px-3 py-2';
    const summary = document.createElement('p');
    summary.className = 'text-slate-200';
    summary.textContent = `${new Date(log.created_at).toLocaleString()} · ${log.actor_name} · ${log.action}${log.request_code ? ` · ${log.request_code}` : ''}`;
    const details = document.createElement('p');
    details.className = 'mt-1 break-words font-mono text-[10px] text-slate-500';
    details.textContent = JSON.stringify(log.details || {});
    row.append(summary, details);
    list.append(row);
  });
}

function renderWalletLedger() {
  const entries = adminP2pState.data?.walletLedger || [];
  const list = document.getElementById('walletLedgerList');
  list.replaceChildren();
  if (!entries.length) {
    list.textContent = 'No P2P wallet credits have been posted.';
    return;
  }
  entries.forEach(entry => {
    const row = document.createElement('div');
    row.className = 'rounded-lg border border-slate-800 bg-[#060c1b] px-3 py-2';
    const details = document.createElement('p');
    details.className = 'text-slate-200';
    details.textContent = `${entry.request_code} · ${entry.member_name} · +${entry.amount} ${entry.asset}`;
    const actor = document.createElement('p');
    actor.className = 'mt-1 text-[10px] text-slate-500';
    actor.textContent = `Approved by ${entry.actor_name} · ${new Date(entry.created_at).toLocaleString()}`;
    row.append(details, actor);
    list.append(row);
  });
}

function renderAdminStatusActions(request) {
  const box = document.getElementById('adminStatusActions');
  box.replaceChildren();
  const transitions = {
    agent_assigned: ['awaiting_payment', 'disputed'],
    awaiting_payment: ['under_verification', 'disputed'],
    payment_submitted: ['under_verification', 'disputed'],
    under_verification: ['disputed'],
    disputed: ['under_verification', 'awaiting_payment']
  };
  (transitions[request.status] || []).forEach(status => {
    appendButton(
      box,
      `Set ${adminP2pStatusLabels[status]}`,
      'rounded-lg border border-slate-700 px-2.5 py-1.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-800',
      () => changeAdminRequestStatus(request.request_id, status)
    );
  });
  if (['pending', 'agent_assigned', 'awaiting_payment', 'payment_submitted', 'under_verification', 'disputed'].includes(request.status)) {
    appendButton(
      box,
      'Cancel request',
      'rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/10',
      () => cancelAdminRequest(request.request_id)
    );
  }
}

async function selectAdminRequest(requestId) {
  adminP2pState.requestId = requestId;
  renderAdminRequests();
  try {
    const payload = await adminP2pApi('GET', null, `?mode=conversation&request_id=${encodeURIComponent(requestId)}`);
    const { request, messages } = payload;
    document.getElementById('emptyConversation').classList.add('hidden');
    document.getElementById('conversation').classList.remove('hidden');
    document.getElementById('conversationTitle').textContent = request.request_code;
    document.getElementById('conversationMeta').textContent =
      `${request.member_name} · ${request.amount} ${request.currency} · Pay: ${request.pay_method_name} · Receive: ${request.receive_method_name}${request.payment_verified_at ? ` · Receipt verified ${new Date(request.payment_verified_at).toLocaleString()}` : ''}${request.credit_usdt ? ` · Deposit approved and credited: ${request.credit_usdt} USDT` : ''}${request.reviewed_at ? ` · Reviewed ${new Date(request.reviewed_at).toLocaleString()}` : ''}`;
    const badge = document.getElementById('statusBadge');
    badge.className = `rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${p2pBadgeClass(request.status)}`;
    badge.textContent = adminP2pStatusLabels[request.status] || request.status;
    renderAdminStatusActions(request);
    const instructions = document.getElementById('memberPaymentInstructions');
    const configuredInstructions = [
      `Configured instructions (not yet sent to member):`,
      `Pay via ${request.pay_method_name}: ${request.pay_instructions}`,
      `Receive via ${request.receive_method_name}: ${request.receive_instructions}`
    ].join('\n');
    instructions.textContent = configuredInstructions;
    instructions.classList.remove('hidden');
    const sendInstructionsButton = document.getElementById('sendConfiguredInstructionsButton');
    sendInstructionsButton.classList.toggle('hidden', ['approved', 'rejected', 'cancelled'].includes(request.status));
    const assignment = document.getElementById('assignAgentSelect');
    assignment.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = request.agent_id ? `Currently assigned: ${request.agent_name || 'Agent'}` : 'Select approved agent';
    assignment.append(placeholder);
    (adminP2pState.data.agents || []).filter(agent => agent.status === 'approved').forEach(agent => {
      const option = document.createElement('option');
      option.value = agent.user_id;
      option.textContent = `${agent.full_name || agent.email}${agent.is_available ? ' · available' : ' · unavailable'}`;
      assignment.append(option);
    });
    const messagesElement = document.getElementById('chatMessages');
    const wasAtBottom = messagesElement.scrollHeight - messagesElement.scrollTop - messagesElement.clientHeight < 60;
    messagesElement.replaceChildren();
    messages.forEach(message => {
      const bubble = document.createElement('article');
      bubble.className = `max-w-[min(90%,42rem)] rounded-2xl border p-3 ${String(message.author_id) === String(payload.currentUserId) ? 'ml-auto border-sky-500/30 bg-sky-500/10' : 'mr-auto border-slate-700 bg-[#080f22]'}`;
      const text = document.createElement('p');
      text.className = 'whitespace-pre-wrap break-words text-xs leading-5 text-slate-100';
      text.textContent = message.body || '';
      bubble.append(text);
      if (message.attachment) {
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'mt-2 block text-xs font-semibold text-sky-300 underline';
        link.textContent = `View evidence: ${message.attachment.name}`;
        link.addEventListener('click', () => downloadAdminEvidence(message.attachment.messageId));
        bubble.append(link);
      }
      const time = document.createElement('p');
      time.className = 'mt-2 text-[10px] text-slate-500';
      time.textContent = new Date(message.created_at).toLocaleString();
      bubble.append(time);
      messagesElement.append(bubble);
    });
    if (wasAtBottom) messagesElement.scrollTop = messagesElement.scrollHeight;
    const terminal = ['approved', 'rejected', 'cancelled'].includes(request.status);
    document.getElementById('adminMessageForm').classList.toggle('hidden', terminal);
    const canVerify = ['payment_submitted', 'under_verification', 'disputed'].includes(request.status);
    const canDecide = ['payment_submitted', 'under_verification', 'payment_verified', 'disputed'].includes(request.status);
    document.getElementById('verificationPanel').classList.toggle('hidden', !canDecide);
    const receiptControls = document.getElementById('receiptVerificationControls');
    receiptControls.classList.toggle('hidden', !canVerify);
    receiptControls.classList.toggle('grid', canVerify);
    const depositControls = document.getElementById('depositDecisionControls');
    depositControls.classList.toggle('hidden', !canDecide);
    depositControls.classList.toggle('grid', canDecide);
    document.getElementById('approvePaymentButton').classList.toggle('hidden', request.status !== 'payment_verified');
    document.getElementById('verificationDetails').textContent = request.payment_verified_at
      ? `Receipt manually verified by ${request.payment_verified_by_name || 'an authorized verifier'} at ${new Date(request.payment_verified_at).toLocaleString()}. Deposit approval is still pending.`
      : 'Payment evidence submitted; independently confirm receipt in your external account before marking it verified.';
  } catch (error) {
    adminP2pToast(error.message);
  }
}

async function downloadAdminEvidence(messageId) {
  try {
    const payload = await adminP2pApi('GET', null, `?mode=attachment&message_id=${encodeURIComponent(messageId)}`);
    const response = await fetch(payload.attachment.data);
    const blob = await response.blob();
    const url = URL.createObjectURL(new Blob([blob], { type: payload.attachment.type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = payload.attachment.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    adminP2pToast(error.message);
  }
}

async function changeAdminRequestStatus(requestId, status) {
  try {
    await adminP2pApi('POST', { action: 'set_status', request_id: requestId, status });
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
}

async function cancelAdminRequest(requestId) {
  try {
    await adminP2pApi('POST', { action: 'cancel_request', request_id: requestId });
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
}

function renderAdminDashboard() {
  const data = adminP2pState.data;
  if (!data) return;
  const active = data.requests.filter(request => !['approved', 'rejected', 'cancelled'].includes(request.status)).length;
  const pending = data.requests.filter(request => ['pending', 'payment_submitted', 'under_verification', 'payment_verified', 'disputed'].includes(request.status)).length;
  document.getElementById('kpiActive').textContent = active;
  document.getElementById('kpiPending').textContent = pending;
  document.getElementById('kpiAgents').textContent = data.agents.filter(agent => agent.status === 'approved').length;
  document.getElementById('kpiMethods').textContent = data.methods.filter(method => method.is_active).length;
  const notices = data.notifications || [];
  const notice = document.getElementById('notificationCount');
  notice.textContent = notices.length ? `${notices.length} new request${notices.length === 1 ? '' : 's'}` : '';
  notice.classList.toggle('hidden', !notices.length);
  document.getElementById('markNotificationsRead').classList.toggle('hidden', !notices.length);
  renderAdminRequests();
  renderAgents();
  renderMethods();
  renderAudit();
  renderWalletLedger();
}

async function refreshAdminP2p() {
  if (adminP2pState.polling) return;
  adminP2pState.polling = true;
  try {
    adminP2pState.data = await adminP2pApi();
    if (adminP2pState.data.role !== 'admin') {
      window.location.replace('dashboard.html');
      return;
    }
    renderAdminDashboard();
    if (adminP2pState.requestId && adminP2pState.data.requests.some(request => request.request_id === adminP2pState.requestId)) {
      await selectAdminRequest(adminP2pState.requestId);
    }
  } catch (error) {
    if (error.message !== 'Admin access required.' && error.message !== 'Your session expired.') adminP2pToast(error.message);
  } finally {
    adminP2pState.polling = false;
  }
}

async function updateAgent(userId, status) {
  try {
    await adminP2pApi('POST', { action: 'agent_decision', user_id: userId, status });
    adminP2pToast(`Agent ${status}.`);
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
}

async function setAgentPermission(userId, canVerify) {
  try {
    await adminP2pApi('POST', { action: 'agent_settings', user_id: userId, can_verify_payments: canVerify });
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
}

async function toggleMethod(methodId, active) {
  try {
    await adminP2pApi('POST', { action: 'toggle_method', method_id: methodId, is_active: active });
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
}

function editPaymentMethod(method) {
  document.getElementById('methodId').value = method.id;
  document.getElementById('methodCurrency').value = method.currency;
  document.getElementById('methodDirection').value = method.direction;
  document.getElementById('methodName').value = method.name;
  document.getElementById('methodInstructions').value = method.instructions;
  document.getElementById('methodActive').value = String(method.is_active);
  document.querySelector('#methodForm button[type="submit"], #methodForm button:not([type])').textContent = 'Save payment method';
  document.getElementById('cancelMethodEdit').classList.remove('hidden');
  document.getElementById('methodForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetMethodForm() {
  document.getElementById('methodForm').reset();
  document.getElementById('methodId').value = '';
  document.getElementById('methodActive').value = 'true';
  document.querySelector('#methodForm button[type="submit"], #methodForm button:not([type])').textContent = 'Add payment method';
  document.getElementById('cancelMethodEdit').classList.add('hidden');
}

document.getElementById('refreshAdmin').addEventListener('click', refreshAdminP2p);
document.getElementById('markNotificationsRead').addEventListener('click', async () => {
  try {
    await adminP2pApi('POST', { action: 'read_notifications' });
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('cancelMethodEdit').addEventListener('click', resetMethodForm);
document.getElementById('requestFilter').addEventListener('change', renderAdminRequests);
document.getElementById('assignAgentButton').addEventListener('click', async () => {
  const agentId = document.getElementById('assignAgentSelect').value;
  if (!agentId || !adminP2pState.requestId) return adminP2pToast('Select an approved agent first.');
  try {
    await adminP2pApi('POST', { action: 'assign_agent', request_id: adminP2pState.requestId, agent_id: agentId });
    adminP2pToast('Conversation assigned.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('adminMessageForm').addEventListener('submit', async event => {
  event.preventDefault();
  const input = document.getElementById('adminMessageInput');
  if (!adminP2pState.requestId || !input.value.trim()) return;
  try {
    await adminP2pApi('POST', { action: 'send_message', request_id: adminP2pState.requestId, message: input.value.trim() });
    input.value = '';
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('sendConfiguredInstructionsButton').addEventListener('click', async () => {
  if (!adminP2pState.requestId) return;
  try {
    await adminP2pApi('POST', {
      action: 'send_configured_instructions',
      request_id: adminP2pState.requestId
    });
    adminP2pToast('Configured payment instructions sent in the conversation.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('verifyPaymentButton').addEventListener('click', async () => {
  if (!adminP2pState.requestId) return;
  try {
    await adminP2pApi('POST', {
      action: 'verify_payment',
      request_id: adminP2pState.requestId,
      note: document.getElementById('verificationNote').value
    });
    adminP2pToast('Receipt verified. The deposit still requires admin approval.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('approvePaymentButton').addEventListener('click', async () => {
  if (!adminP2pState.requestId) return;
  try {
    await adminP2pApi('POST', {
      action: 'decide_payment', request_id: adminP2pState.requestId, decision: 'approved',
      credit_usdt: document.getElementById('creditInput').value, note: document.getElementById('decisionNote').value
    });
    adminP2pToast('Deposit approved; USDT wallet credit was recorded.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('rejectPaymentButton').addEventListener('click', async () => {
  if (!adminP2pState.requestId) return;
  try {
    await adminP2pApi('POST', {
      action: 'decide_payment', request_id: adminP2pState.requestId, decision: 'rejected',
      note: document.getElementById('decisionNote').value
    });
    adminP2pToast('Payment rejected.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('addAgentForm').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    await adminP2pApi('POST', { action: 'agent_add', email: document.getElementById('agentEmail').value });
    document.getElementById('agentEmail').value = '';
    adminP2pToast('Existing member added as an approved P2P agent.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});
document.getElementById('methodForm').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    await adminP2pApi('POST', {
      action: 'save_method',
      currency: document.getElementById('methodCurrency').value,
      direction: document.getElementById('methodDirection').value,
      name: document.getElementById('methodName').value,
      instructions: document.getElementById('methodInstructions').value,
      is_active: document.getElementById('methodActive').value === 'true',
      ...(document.getElementById('methodId').value ? { id: document.getElementById('methodId').value } : {})
    });
    resetMethodForm();
    adminP2pToast('Payment method saved.');
    await refreshAdminP2p();
  } catch (error) {
    adminP2pToast(error.message);
  }
});

if (window.lucide) lucide.createIcons();
refreshAdminP2p();
window.setInterval(refreshAdminP2p, 5000);
