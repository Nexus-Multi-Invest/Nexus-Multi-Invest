const p2pToken = localStorage.getItem('nexus_token');
if (!p2pToken) window.location.replace('auth.html?mode=login');

const p2pState = {
  role: 'member',
  agent: null,
  methods: [],
  methodsLoadedAt: 0,
  methodsCurrency: '',
  methodsLoadError: '',
  methodLoadVersion: 0,
  requests: [],
  selectedRequestId: null,
  selectedFile: null,
  pollBusy: false
};

const p2pStatusLabels = {
  pending: 'Pending',
  agent_assigned: 'Agent assigned',
  awaiting_payment: 'Awaiting payment',
  payment_submitted: 'Payment submitted',
  under_verification: 'Under verification',
  payment_verified: 'Payment verified',
  approved: 'Approved',
  rejected: 'Rejected',
  disputed: 'Disputed',
  cancelled: 'Cancelled'
};

async function p2pApi(method = 'GET', body = null, query = '') {
  const response = await fetch(`/api/p2p${query}`, {
    method,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${p2pToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (response.status === 401) {
    localStorage.removeItem('nexus_token');
    localStorage.removeItem('nexus_user');
    window.location.replace('auth.html?mode=login');
    throw new Error('Your session expired.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

function p2pToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(window.p2pToastTimer);
  window.p2pToastTimer = setTimeout(() => toast.classList.add('hidden'), 3500);
}

function updateMethodSelects() {
  const currency = document.getElementById('currencySelect').value;
  const paySelect = document.getElementById('payMethodSelect');
  const receiveSelect = document.getElementById('receiveMethodSelect');
  for (const [direction, id, label] of [
    ['pay', 'payMethodSelect', 'No configured payment methods for this currency'],
    ['receive', 'receiveMethodSelect', 'No configured receive methods for this currency']
  ]) {
    const select = document.getElementById(id);
    const currentValue = select.value;
    const methods = p2pState.methods.filter(item => item.currency === currency && item.direction === direction);
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = methods.length ? 'Select a method' : label;
    placeholder.disabled = true;
    placeholder.selected = true;
    select.append(placeholder);
    methods.forEach(method => {
      const option = document.createElement('option');
      option.value = method.id;
      option.textContent = method.name;
      const otherSelection = direction === 'pay' ? receiveSelect.value : paySelect.value;
      option.disabled = Boolean(otherSelection && option.value === otherSelection);
      select.append(option);
    });
    if (methods.some(method => method.id === currentValue)) select.value = currentValue;
    select.disabled = methods.length === 0;
  }
  const hasMethods = !paySelect.disabled && !receiveSelect.disabled
    && Boolean(paySelect.value) && Boolean(receiveSelect.value)
    && paySelect.value !== receiveSelect.value;
  const payMethods = p2pState.methods.filter(item => item.currency === currency && item.direction === 'pay');
  const receiveMethods = p2pState.methods.filter(item => item.currency === currency && item.direction === 'receive');
  document.getElementById('continueButton').disabled = !hasMethods;
  document.getElementById('methodNotice').textContent = p2pState.methodsCurrency !== currency
    ? 'Loading payment methods for this currency…'
    : !payMethods.length && !receiveMethods.length
      ? 'No active payment methods are configured for this currency. Please choose another currency or contact support.'
      : !payMethods.length
        ? 'No active “pay using” methods are configured for this currency.'
        : !receiveMethods.length
          ? 'No active “receive using” methods are configured for this currency.'
          : paySelect.value && receiveSelect.value && paySelect.value === receiveSelect.value
            ? 'Choose two different payment methods.'
            : hasMethods ? '' : 'Select a method for both payment directions to continue.';
}

async function loadMethodsForCurrency(force = false) {
  const currency = document.getElementById('currencySelect').value;
  const isFresh = p2pState.methodsCurrency === currency
    && Date.now() - p2pState.methodsLoadedAt < 15000;
  if (!force && isFresh) {
    if (p2pState.methodsLoadError) {
      document.getElementById('methodNotice').textContent =
        `Unable to load payment methods: ${p2pState.methodsLoadError}`;
    } else {
      updateMethodSelects();
    }
    return;
  }

  const loadVersion = ++p2pState.methodLoadVersion;
  p2pState.methodsCurrency = '';
  p2pState.methods = [];
  p2pState.methodsLoadedAt = 0;
  p2pState.methodsLoadError = '';
  for (const id of ['payMethodSelect', 'receiveMethodSelect']) {
    const select = document.getElementById(id);
    select.replaceChildren(new Option('Loading configured methods…', ''));
    select.disabled = true;
  }
  document.getElementById('continueButton').disabled = true;
  document.getElementById('methodNotice').textContent = 'Loading payment methods for this currency…';

  try {
    const payload = await p2pApi('GET', null, `?mode=methods&currency=${encodeURIComponent(currency)}`);
    if (loadVersion !== p2pState.methodLoadVersion
      || currency !== document.getElementById('currencySelect').value) return;
    if (!Array.isArray(payload.methods)) throw new Error('The payment methods response was invalid.');
    p2pState.methods = payload.methods;
    p2pState.methodsCurrency = currency;
    p2pState.methodsLoadedAt = Date.now();
    p2pState.methodsLoadError = '';
    updateMethodSelects();
  } catch (error) {
    if (loadVersion !== p2pState.methodLoadVersion) return;
    p2pState.methodsCurrency = currency;
    p2pState.methodsLoadedAt = Date.now();
    p2pState.methodsLoadError = error.message;
    document.getElementById('methodNotice').textContent = `Unable to load payment methods: ${error.message}`;
    p2pToast(error.message);
  }
}

function statusClass(status) {
  if (status === 'approved') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  if (status === 'rejected' || status === 'cancelled') return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
  if (status === 'disputed') return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
}

function renderRequests() {
  const container = document.getElementById('requestList');
  if (!p2pState.requests.length) {
    container.textContent = p2pState.role === 'agent'
      ? 'No requests are assigned to you.'
      : 'No P2P requests yet.';
    return;
  }
  container.replaceChildren();
  p2pState.requests.forEach(request => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `w-full rounded-xl border p-3 text-left transition hover:border-sky-500/50 ${request.request_id === p2pState.selectedRequestId ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-800 bg-[#060c1b]'}`;
    button.addEventListener('click', () => openP2pConversation(request.request_id));
    const top = document.createElement('div');
    top.className = 'flex items-center justify-between gap-2';
    const code = document.createElement('span');
    code.className = 'font-mono font-bold text-white';
    code.textContent = request.request_code;
    const status = document.createElement('span');
    status.className = `rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${statusClass(request.status)}`;
    status.textContent = p2pStatusLabels[request.status] || request.status;
    top.append(code, status);
    const info = document.createElement('p');
    info.className = 'mt-1 text-[11px] text-slate-400';
    info.textContent = `${request.amount} ${request.currency} · ${new Date(request.created_at).toLocaleString()}`;
    button.append(top, info);
    container.append(button);
  });
}

function renderConversation(payload) {
  const { request, messages } = payload;
  document.getElementById('emptyConversation').classList.add('hidden');
  document.getElementById('conversation').classList.remove('hidden');
  document.getElementById('conversationTitle').textContent = request.request_code;
  document.getElementById('conversationMeta').textContent =
    `${request.amount} ${request.currency} · Pay: ${request.pay_method_name} · Receive: ${request.receive_method_name}${request.payment_verified_at ? ` · Receipt verified ${new Date(request.payment_verified_at).toLocaleString()}` : ''}${request.credit_usdt ? ` · Deposit approved and credited: ${request.credit_usdt} USDT` : ''}${request.reviewed_at ? ` · Reviewed ${new Date(request.reviewed_at).toLocaleString()}` : ''}`;
  const stageDetails = {
    payment_submitted: 'Payment evidence submitted; external receipt has not been verified yet. No wallet credit has been made.',
    under_verification: 'An authorized verifier is checking external receipt. No wallet credit has been made.',
    payment_verified: 'External receipt verified; waiting for admin deposit approval. No wallet credit has been made.',
    approved: 'Deposit approved and the recorded USDT amount was credited to your Nexus wallet.',
    rejected: 'Deposit rejected. No Nexus wallet credit was made.'
  };
  document.getElementById('requestStageDetails').textContent = stageDetails[request.status] || '';
  const status = document.getElementById('statusBadge');
  status.className = `rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusClass(request.status)}`;
  status.textContent = p2pStatusLabels[request.status] || request.status;
  const instructions = document.getElementById('paymentInstructions');
  if (request.pay_instructions || request.receive_instructions) {
    instructions.textContent = [
      request.pay_instructions ? `Pay using ${request.pay_method_name}: ${request.pay_instructions}` : '',
      request.receive_instructions ? `Receive using ${request.receive_method_name}: ${request.receive_instructions}` : ''
    ].filter(Boolean).join('\n');
    instructions.classList.remove('hidden');
  } else {
    instructions.classList.add('hidden');
  }
  document.getElementById('agentStatusLine').textContent = request.agent_name
    ? `Assigned agent: ${request.agent_name}${request.agent_online ? ' · Online' : ' · Offline'}`
    : 'Waiting for an available approved agent. Admins can see this request in the P2P queue.';

  const messagesElement = document.getElementById('chatMessages');
  const wasAtBottom = messagesElement.scrollHeight - messagesElement.scrollTop - messagesElement.clientHeight < 60;
  messagesElement.replaceChildren();
  messages.forEach(message => {
    const own = String(message.author_id) === String(payload.currentUserId);
    const bubble = document.createElement('article');
    bubble.className = `max-w-[min(90%,42rem)] rounded-2xl border p-3 ${own ? 'ml-auto border-sky-500/30 bg-sky-500/10' : 'mr-auto border-slate-700 bg-[#080f22]'}`;
    const body = document.createElement('p');
    body.className = 'whitespace-pre-wrap break-words text-xs leading-5 text-slate-100';
    body.textContent = message.body || '';
    const time = document.createElement('p');
    time.className = 'mt-2 text-[10px] text-slate-500';
    time.textContent = new Date(message.created_at).toLocaleString();
    bubble.append(body);
    if (message.attachment) {
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'mt-2 block text-left text-xs font-semibold text-sky-300 underline';
      link.textContent = `View evidence: ${message.attachment.name}`;
      link.addEventListener('click', () => downloadEvidence(message.attachment.messageId));
      bubble.append(link);
    }
    bubble.append(time);
    messagesElement.append(bubble);
  });
  if (wasAtBottom) messagesElement.scrollTop = messagesElement.scrollHeight;

  const canChat = !['approved', 'rejected', 'cancelled'].includes(request.status);
  document.getElementById('messageForm').classList.toggle('hidden', !canChat);
  renderAgentActions(request);
  const canVerify = p2pState.role === 'admin'
    || (p2pState.role === 'agent' && p2pState.agent?.can_verify_payments && String(request.agent_id) === String(payload.currentUserId));
  document.getElementById('verificationPanel').classList.toggle('hidden',
    !canVerify || !['payment_submitted', 'under_verification', 'disputed'].includes(request.status));
}

function renderAgentActions(request) {
  const box = document.getElementById('agentActions');
  box.replaceChildren();
  if (p2pState.role === 'member' && !['approved', 'rejected', 'cancelled'].includes(request.status)) {
    if (request.status !== 'disputed') {
      const dispute = document.createElement('button');
      dispute.type = 'button';
      dispute.className = 'rounded-lg border border-amber-500/30 px-3 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/10';
      dispute.textContent = 'Open dispute';
      dispute.addEventListener('click', () => updateMemberRequest(request.request_id, 'open_dispute'));
      box.append(dispute);
    }
    if (['pending', 'agent_assigned', 'awaiting_payment'].includes(request.status)) {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'rounded-lg border border-rose-500/30 px-3 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/10';
      cancel.textContent = 'Cancel request';
      cancel.addEventListener('click', () => updateMemberRequest(request.request_id, 'cancel_request'));
      box.append(cancel);
    }
    box.classList.remove('hidden');
    return;
  }
  const transitions = {
    agent_assigned: ['awaiting_payment', 'disputed'],
    awaiting_payment: ['under_verification', 'disputed'],
    payment_submitted: ['under_verification', 'disputed'],
    under_verification: ['disputed'],
    disputed: ['under_verification', 'awaiting_payment']
  };
  if (!(p2pState.role === 'admin' || p2pState.role === 'agent') || !transitions[request.status]) {
    box.classList.add('hidden');
    return;
  }
  transitions[request.status].forEach(nextStatus => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rounded-lg border border-slate-700 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800';
    button.textContent = `Mark ${p2pStatusLabels[nextStatus]}`;
    button.addEventListener('click', () => changeRequestStatus(request.request_id, nextStatus));
    box.append(button);
  });
  box.classList.remove('hidden');
}

async function downloadEvidence(messageId) {
  try {
    const payload = await p2pApi('GET', null, `?mode=attachment&message_id=${encodeURIComponent(messageId)}`);
    const { name, type, data } = payload.attachment;
    const response = await fetch(data);
    const blob = await response.blob();
    const url = URL.createObjectURL(new Blob([blob], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    p2pToast(error.message);
  }
}

async function openP2pConversation(requestId) {
  p2pState.selectedRequestId = requestId;
  renderRequests();
  try {
    const payload = await p2pApi('GET', null, `?mode=conversation&request_id=${encodeURIComponent(requestId)}`);
    renderConversation(payload);
  } catch (error) {
    p2pToast(error.message);
  }
}

async function refreshP2p() {
  if (p2pState.pollBusy) return;
  p2pState.pollBusy = true;
  try {
    const [overview] = await Promise.all([
      p2pApi(),
      loadMethodsForCurrency()
    ]);
    p2pState.role = overview.role;
    p2pState.agent = overview.agent;
    const roleBadge = document.getElementById('roleBadge');
    roleBadge.textContent = overview.role;
    document.getElementById('adminLink').classList.toggle('hidden', overview.role !== 'admin');
    document.getElementById('availabilityWrap').classList.toggle('hidden', overview.role !== 'agent');
    document.getElementById('availabilityWrap').classList.toggle('flex', overview.role === 'agent');
    document.getElementById('availabilityToggle').checked = Boolean(overview.agent?.is_available);
    const applicationButton = document.getElementById('applyAgentButton');
    const agentApplicationStatus = overview.agent?.status;
    applicationButton.classList.toggle('hidden', overview.role !== 'member');
    applicationButton.disabled = ['pending', 'suspended'].includes(agentApplicationStatus);
    applicationButton.textContent = agentApplicationStatus === 'pending'
      ? 'Agent application pending'
      : agentApplicationStatus === 'suspended' ? 'Agent suspended · contact admin' : 'Apply as P2P agent';
    p2pState.requests = overview.requests || [];
    const hasOpenRequest = p2pState.requests.some(request => !['approved', 'rejected', 'cancelled'].includes(request.status));
    document.getElementById('createPanel').classList.toggle('hidden', overview.role === 'agent' || overview.role === 'admin' || hasOpenRequest);
    renderRequests();
    updateMethodSelects();
    if (p2pState.selectedRequestId && p2pState.requests.some(item => item.request_id === p2pState.selectedRequestId)) {
      const conversation = await p2pApi('GET', null, `?mode=conversation&request_id=${encodeURIComponent(p2pState.selectedRequestId)}`);
      renderConversation(conversation);
    } else if (p2pState.selectedRequestId) {
      p2pState.selectedRequestId = null;
      document.getElementById('conversation').classList.add('hidden');
      document.getElementById('emptyConversation').classList.remove('hidden');
    }
  } catch (error) {
    if (error.message !== 'Your session expired.') p2pToast(error.message);
  } finally {
    p2pState.pollBusy = false;
  }
}

async function createP2pRequest() {
  const button = document.getElementById('continueButton');
  button.disabled = true;
  try {
    const amount = document.getElementById('amountInput').value;
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) throw new Error('Enter a valid deposit amount.');
    const idempotencyKey = crypto.randomUUID();
    const result = await p2pApi('POST', {
      action: 'create_request',
      currency: document.getElementById('currencySelect').value,
      amount,
      pay_method_id: document.getElementById('payMethodSelect').value,
      receive_method_id: document.getElementById('receiveMethodSelect').value,
      idempotency_key: idempotencyKey
    });
    p2pState.selectedRequestId = result.request.request_id;
    await refreshP2p();
    await openP2pConversation(result.request.request_id);
    p2pToast('P2P request created.');
  } catch (error) {
    p2pToast(error.message);
  } finally {
    button.disabled = false;
    updateMethodSelects();
  }
}

async function sendP2pMessage(event) {
  event.preventDefault();
  if (!p2pState.selectedRequestId) return;
  const input = document.getElementById('messageInput');
  const message = input.value.trim();
  if (!message && !p2pState.selectedFile) return;
  try {
    await p2pApi('POST', {
      action: 'send_message',
      request_id: p2pState.selectedRequestId,
      message,
      ...(p2pState.selectedFile ? { attachment: p2pState.selectedFile } : {})
    });
    input.value = '';
    p2pState.selectedFile = null;
    document.getElementById('evidenceInput').value = '';
    document.getElementById('selectedFile').textContent = '';
    await refreshP2p();
  } catch (error) {
    p2pToast(error.message);
  }
}

async function changeRequestStatus(requestId, status) {
  try {
    await p2pApi('POST', { action: 'set_status', request_id: requestId, status });
    await refreshP2p();
  } catch (error) {
    p2pToast(error.message);
  }
}

async function updateMemberRequest(requestId, action) {
  try {
    await p2pApi('POST', { action, request_id: requestId });
    await refreshP2p();
  } catch (error) {
    p2pToast(error.message);
  }
}

async function verifyP2pPayment() {
  if (!p2pState.selectedRequestId) return;
  try {
    await p2pApi('POST', {
      action: 'verify_payment',
      request_id: p2pState.selectedRequestId,
      note: document.getElementById('verificationNote').value
    });
    p2pToast('Payment receipt marked verified. Deposit approval is still required.');
    await refreshP2p();
  } catch (error) {
    p2pToast(error.message);
  }
}

document.getElementById('currencySelect').addEventListener('change', () => loadMethodsForCurrency(true));
document.getElementById('payMethodSelect').addEventListener('change', updateMethodSelects);
document.getElementById('receiveMethodSelect').addEventListener('change', updateMethodSelects);
document.getElementById('continueButton').addEventListener('click', createP2pRequest);
document.getElementById('refreshButton').addEventListener('click', refreshP2p);
document.getElementById('messageForm').addEventListener('submit', sendP2pMessage);
document.getElementById('verifyPaymentButton').addEventListener('click', verifyP2pPayment);
document.getElementById('availabilityToggle').addEventListener('change', async event => {
  try {
    await p2pApi('POST', { action: 'availability', available: event.target.checked });
    await refreshP2p();
  } catch (error) {
    event.target.checked = !event.target.checked;
    p2pToast(error.message);
  }
});
document.getElementById('applyAgentButton').addEventListener('click', async () => {
  try {
    await p2pApi('POST', { action: 'apply_agent' });
    p2pToast('Agent application submitted for admin review.');
    await refreshP2p();
  } catch (error) {
    p2pToast(error.message);
  }
});
document.getElementById('evidenceInput').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 3 * 1024 * 1024) {
    event.target.value = '';
    p2pToast('Files must be 3 MB or smaller.');
    return;
  }
  if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
    event.target.value = '';
    p2pToast('Choose a JPEG, PNG, WebP, or PDF file.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    p2pState.selectedFile = { name: file.name, type: file.type, data: String(reader.result) };
    document.getElementById('selectedFile').textContent = `Attached: ${file.name}`;
  };
  reader.onerror = () => p2pToast('Unable to read the selected file.');
  reader.readAsDataURL(file);
});

if (window.lucide) lucide.createIcons();
refreshP2p();
window.setInterval(refreshP2p, 5000);
