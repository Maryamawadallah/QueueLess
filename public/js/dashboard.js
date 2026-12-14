// Role-based dashboards: Customer, Receptionist, Service Provider.
// (Admin views live in admin.js.) The server enforces permissions;
// this file only decides what to show.
let PROFILE = null;
let CURRENT_VIEW = null;
let AVAILABLE_QUEUES = [];
let PRESELECTED_SERVICE = '';

const statCard = (label, value, icon) => `
  <div class="col-md-3 col-sm-6"><div class="stat-card">
    <div class="d-flex justify-content-between align-items-start">
      <div><div class="stat-value">${esc(value)}</div><div class="stat-label">${esc(label)}</div></div>
      <div class="feature-icon mb-0"><i class="bi ${icon}"></i></div>
    </div></div></div>`;

const emptyState = (msg) => `<div class="empty-state"><i class="bi bi-inbox"></i>${esc(msg)}</div>`;

function formatGraceLeft(calledAt, graceMin = 10) {
  const left = Number(graceMin || 10) * 60000 - (Date.now() - new Date(calledAt).getTime());
  if (left <= 0) return '00:00';
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function graceAlertHtml(entry, graceMin = 10) {
  if (!entry || entry.status !== 'called' || !entry.called_at) return '';
  const mins = Number(graceMin || 10);
  return `<div class="alert alert-warning mt-3 mb-0 fw-semibold">
    <i class="bi bi-alarm me-2"></i>Your turn is now. Please arrive within
    <span class="grace-timer" data-called="${esc(entry.called_at)}" data-grace="${mins}">${formatGraceLeft(entry.called_at, mins)}</span>
    minutes or your ticket becomes no-show.</div>`;
}

function queueCards(queues, actionHtml) {
  if (!queues.length) return emptyState('No queues available right now.');
  return `<div class="row g-3">${queues.map((q) => `
    <div class="col-md-6 col-xl-4"><div class="feature-card">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <h5 class="mb-1">${esc(q.service_name)}</h5>${statusBadge(q.status)}
      </div>
      <p class="text-muted small mb-2">${esc(q.service_description)}</p>
      <p class="mb-1"><i class="bi bi-person-badge text-teal me-1"></i>${esc(q.provider_name)}
        <span class="text-muted">(${esc(q.specialization)})</span></p>
      <p class="mb-1"><i class="bi bi-geo-alt text-teal me-1"></i>${esc(q.location_name)}</p>
      <p class="mb-2"><i class="bi bi-people text-teal me-1"></i>${q.waiting_count} waiting
        · <i class="bi bi-clock text-teal"></i> ~${q.estimated_wait} min wait</p>
      ${actionHtml ? actionHtml(q) : ''}
    </div></div>`).join('')}</div>`;
}

function queueBrowserHtml(queues, preselectedService = '') {
  AVAILABLE_QUEUES = queues;
  const services = [...new Set(queues.map((q) => q.service_name))];
  const svc = services.includes(preselectedService) ? preselectedService : '';
  const providers = [...new Set(
    queues.filter((q) => !svc || q.service_name === svc).map((q) => q.provider_name)
  )];
  const initialList = queues.filter((q) => !svc || q.service_name === svc);
  const joinBtn = (q) => `<button class="btn btn-teal w-100" data-action="join" data-id="${q.id}">Join Queue</button>`;

  return `<div class="queue-browser">
    <div class="card-panel mb-3">
      <div class="row g-2">
        <div class="col-md-6">
          <label class="form-label fw-semibold">1. Choose service</label>
          <select class="form-select" data-queue-filter="service">
            <option value="">All services</option>
            ${services.map((s) => `<option value="${esc(s)}" ${s === svc ? 'selected' : ''}>${esc(s)}</option>`).join('')}
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label fw-semibold">2. Choose doctor / provider</label>
          <select class="form-select" data-queue-filter="provider">
            <option value="">All providers</option>
            ${providers.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}
          </select>
        </div>
      </div>
    </div>
    <div class="queues-list">${queueCards(initialList, joinBtn)}</div>
  </div>`;
}

function entriesTable(entries, actionsHtml) {
  if (!entries.length) return emptyState('No queue entries yet.');
  return `<div class="table-responsive"><table class="table align-middle mb-0">
    <thead><tr><th>Number</th><th>Customer</th><th>Service</th><th>Position</th>
    <th>Priority</th><th>Status</th><th>Joined</th><th></th></tr></thead>
    <tbody>${entries.map((e) => `<tr>
      <td><strong>${esc(e.queue_number)}</strong></td>
      <td>${esc(e.customer_name)}</td>
      <td>${esc(e.queue?.service_name || '')}<br><small class="text-muted">${esc(e.queue?.provider_name || '')}</small></td>
      <td>${e.status === 'serving' ? 'Serving' : (e.position || '—')}</td>
      <td>${priorityBadge(e.priority_level)}</td>
      <td>${statusBadge(e.status)}</td>
      <td><small>${fmtTime(e.joined_at)}</small></td>
      <td class="text-nowrap">${actionsHtml ? actionsHtml(e) : ''}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

/* ---------------- Customer views ---------------- */
const customerViews = [
  { id: 'home', label: 'Dashboard', icon: 'bi-speedometer2', async render() {
      const [dash, queues] = await Promise.all([API.get('/customer/dashboard'), API.get('/queues')]);
      const active = dash.active.find((e) => e.status === 'called') || dash.active[0];
      const grace = dash.gracePeriod || 10;
      return `
        <h3 class="fw-bold">Welcome, ${esc(PROFILE.full_name)} 👋</h3>
        <p class="text-muted">Join a queue remotely and track your turn in real time.</p>
        <div class="row g-3 mb-4">
          ${statCard('Active Queue', active ? active.queue_number : '—', 'bi-ticket-perforated')}
          ${statCard('Your Position', active ? (active.status === 'serving' ? 'Serving' : active.position) : '—', 'bi-list-ol')}
          ${statCard('Est. Waiting (min)', active ? active.estimated_waiting_time : '—', 'bi-hourglass-split')}
          ${statCard('Unread Notifications', dash.unread, 'bi-bell')}
        </div>
        ${active ? `<div class="card-panel"><h5>Current Active Queue</h5>
          <div class="d-flex flex-wrap align-items-center gap-4">
            <div class="queue-number">${esc(active.queue_number)}</div>
            <div><strong>${esc(active.queue.service_name)}</strong> with ${esc(active.queue.provider_name)}<br>
            <span class="text-muted">${esc(active.queue.location_name)}</span><br>${statusBadge(active.status)}</div>
            <div class="ms-auto d-flex gap-2">
              <button class="btn btn-teal" data-action="arrive" data-id="${active.id}">Confirm Arrival</button>
              <button class="btn btn-outline-danger" data-action="cancel-entry" data-id="${active.id}">Cancel</button>
            </div></div>${graceAlertHtml(active, grace)}</div>` : ''}
        <h5 class="fw-bold mt-4 mb-3">Available Queues</h5>
        ${queueBrowserHtml(queues.queues)}`;
  }},
  { id: 'services', label: 'Browse Services', icon: 'bi-grid', async render() {
      const [{ services }, { queues }] = await Promise.all([API.get('/services'), API.get('/queues')]);
      return `<h3 class="fw-bold mb-3">Services & Locations</h3>
        <div class="row g-3 mb-4">${services.map((s) => `
          <div class="col-md-4"><div class="feature-card d-flex flex-column">
            <div class="feature-icon"><i class="bi bi-clipboard2-pulse"></i></div>
            <h5>${esc(s.name)}</h5><p class="text-muted">${esc(s.description || '')}</p>
            <div class="mt-auto d-flex justify-content-between align-items-center gap-2 pt-2">
              <span class="badge bg-light text-dark"><i class="bi bi-clock me-1"></i>Avg ${s.average_duration} min</span>
              <button class="btn btn-sm btn-outline-teal" data-action="pick-service" data-service="${esc(s.name)}">Choose Service</button>
            </div>
          </div></div>`).join('')}</div>
        <h5 class="fw-bold mb-3">Providers & Locations</h5>
        ${queueCards(queues)}`;
  }},
  { id: 'queues', label: 'Available Queues', icon: 'bi-people', async render() {
      const { queues } = await API.get('/queues');
      const svc = PRESELECTED_SERVICE;
      PRESELECTED_SERVICE = '';
      return `<h3 class="fw-bold mb-1">Available Queues</h3>
        <p class="text-muted mb-3">Step 1: choose a service or doctor. Step 2: join their queue.</p>
        ${queueBrowserHtml(queues, svc)}`;
  }},
  { id: 'myqueue', label: 'My Queue', icon: 'bi-ticket-perforated', async render() {
      const { active, gracePeriod } = await API.get('/customer/entries');
      const grace = gracePeriod || 10;
      if (!active.length) return `<h3 class="fw-bold mb-3">My Queue</h3>
        <div class="card-panel">${emptyState('You are not in any queue right now.')}
        <div class="text-center"><button class="btn btn-teal" data-nav="queues">Browse Queues</button></div></div>`;
      return `<h3 class="fw-bold mb-3">My Queue</h3>${active.map((e) => `
        <div class="card-panel"><div class="row align-items-center text-center g-3">
          <div class="col-md-3"><div class="text-muted small">QUEUE NUMBER</div>
            <div class="queue-number">${esc(e.queue_number)}</div>${statusBadge(e.status)}</div>
          <div class="col-md-3"><div class="text-muted small">POSITION</div>
            <div class="fs-2 fw-bold">${e.status === 'serving' ? 'Now' : e.position}</div></div>
          <div class="col-md-3"><div class="text-muted small">EST. WAITING TIME</div>
            <div class="fs-2 fw-bold">${e.estimated_waiting_time} min</div></div>
          <div class="col-md-3 d-grid gap-2">
            <button class="btn btn-teal" data-action="arrive" data-id="${e.id}">Confirm Arrival</button>
            <button class="btn btn-outline-danger" data-action="cancel-entry" data-id="${e.id}">Cancel Queue</button>
          </div></div>
          ${graceAlertHtml(e, grace)}
          <hr><p class="mb-0 text-muted">${esc(e.queue.service_name)} · ${esc(e.queue.provider_name)} ·
            ${esc(e.queue.location_name)} · Joined ${fmtTime(e.joined_at)}</p></div>`).join('')}`;
  }},
  { id: 'history', label: 'Queue History', icon: 'bi-clock-history', async render() {
      const { history } = await API.get('/customer/entries');
      return `<h3 class="fw-bold mb-3">Queue History</h3>
        <div class="card-panel">${entriesTable(history, (e) =>
          ['no_show', 'cancelled'].includes(e.status) && e.queue?.status === 'open'
            ? `<button class="btn btn-sm btn-teal" data-action="join" data-id="${e.queue_id}">Rejoin Queue</button>` : '')}</div>`;
  }},
  { id: 'notifications', label: 'Notifications', icon: 'bi-bell', async render() {
      const { notifications } = await API.get('/customer/notifications');
      if (!notifications.length) return `<h3 class="fw-bold mb-3">Notifications</h3>
        <div class="card-panel">${emptyState('No notifications yet.')}</div>`;
      return `<h3 class="fw-bold mb-3">Notifications</h3><div class="card-panel">
        ${notifications.map((n) => `<div class="d-flex justify-content-between align-items-start border-bottom py-2">
          <div>${n.is_read ? '' : '<span class="badge bg-danger me-2">New</span>'}${esc(n.message)}
            <br><small class="text-muted">${fmtTime(n.created_at)}</small></div>
          ${n.is_read ? '' : `<button class="btn btn-sm btn-outline-teal" data-action="mark-read" data-id="${n.id}">Mark read</button>`}
        </div>`).join('')}</div>`;
  }},
  { id: 'profile', label: 'Profile', icon: 'bi-person', async render() {
      return `<h3 class="fw-bold mb-3">My Profile</h3><div class="card-panel" style="max-width:560px">
        <form id="profileForm">
          <div class="mb-3"><label class="form-label">Full Name</label>
            <input class="form-control" name="full_name" value="${esc(PROFILE.full_name)}" required></div>
          <div class="mb-3"><label class="form-label">Email</label>
            <input class="form-control" value="${esc(PROFILE.email)}" disabled></div>
          <div class="mb-3"><label class="form-label">Phone</label>
            <input class="form-control" name="phone" value="${esc(PROFILE.phone || '')}"></div>
          <div class="mb-3"><label class="form-label">Role</label>
            <input class="form-control" value="${esc(PROFILE.role)}" disabled></div>
          <button class="btn btn-teal">Save Changes</button>
        </form></div>`;
  }},
];

/* ---------------- Receptionist views ---------------- */
const receptionistViews = [
  { id: 'home', label: 'Dashboard', icon: 'bi-speedometer2', async render() {
      const d = await API.get('/receptionist/dashboard');
      return `<h3 class="fw-bold">Reception Dashboard</h3>
        <p class="text-muted">Welcome, ${esc(PROFILE.full_name)}.</p>
        <div class="row g-3 mb-4">
          ${statCard('Active Queues', d.activeQueues, 'bi-people')}
          ${statCard('Waiting Customers', d.waiting, 'bi-hourglass-split')}
          ${statCard('Arrived Customers', d.arrived, 'bi-geo-alt')}
          ${statCard('Completed Services', d.completedToday, 'bi-check2-circle')}
        </div>${queueCards(d.queues)}`;
  }},
  { id: 'manage', label: 'Manage Queue', icon: 'bi-list-task', async render() {
      const { active } = await API.get('/receptionist/entries');
      return `<h3 class="fw-bold mb-3">Manage Queue</h3><div class="card-panel">
        ${entriesTable(active, (e) => `
          <select class="form-select form-select-sm d-inline-block w-auto" data-change="entry-status" data-id="${e.id}">
            ${['waiting','arrived','late','no_show'].map((s) =>
              `<option value="${s}" ${e.status === s ? 'selected' : ''}>${s.replace('_','-')}</option>`).join('')}
          </select>
          <select class="form-select form-select-sm d-inline-block w-auto" data-change="entry-priority" data-id="${e.id}">
            ${[0,1,2].map((p) => `<option value="${p}" ${e.priority_level === p ? 'selected' : ''}>${priorityBadge(p)}</option>`).join('')}
          </select>`)}
        <p class="text-muted small mt-2 mb-0">Changing priority re-orders the queue automatically.</p></div>`;
  }},
  { id: 'walkin', label: 'Add Walk-in', icon: 'bi-person-plus', async render() {
      const { queues } = await API.get('/receptionist/entries');
      return `<h3 class="fw-bold mb-3">Add Walk-in Customer</h3>
        <div class="card-panel" style="max-width:560px"><form id="walkinForm">
          <div class="mb-3"><label class="form-label">Customer Name</label>
            <input class="form-control" name="full_name" required></div>
          <div class="mb-3"><label class="form-label">Phone (optional)</label>
            <input class="form-control" name="phone"></div>
          <div class="mb-3"><label class="form-label">Queue</label>
            <select class="form-select" name="queue_id" required>
              ${queues.map((q) => `<option value="${q.id}">${esc(q.service_name)} – ${esc(q.provider_name)} (${q.waiting_count} waiting)</option>`).join('')}
            </select></div>
          <div class="mb-3"><label class="form-label">Priority</label>
            <select class="form-select" name="priority_level">
              <option value="0">Normal</option><option value="1">Priority</option><option value="2">Urgent</option>
            </select></div>
          <button class="btn btn-teal">Add to Queue</button>
        </form></div>`;
  }},
  { id: 'history', label: 'Queue History', icon: 'bi-clock-history', async render() {
      const { history } = await API.get('/receptionist/entries');
      return `<h3 class="fw-bold mb-3">Queue History</h3>
        <div class="card-panel">${entriesTable(history)}</div>`;
  }},
];

/* ---------------- Provider views ---------------- */
const providerViews = [
  { id: 'home', label: 'Dashboard', icon: 'bi-speedometer2', async render() {
      const d = await API.get('/provider/dashboard');
      return `<h3 class="fw-bold">Provider Dashboard</h3>
        <p class="text-muted">Welcome, ${esc(PROFILE.full_name)}.</p>
        <div class="row g-3 mb-4">
          ${statCard('Assigned Queues', d.assignedQueues, 'bi-people')}
          ${statCard('Waiting Customers', d.waiting, 'bi-hourglass-split')}
          ${statCard('Now Serving', d.serving ? d.serving.queue_number : '—', 'bi-person-check')}
          ${statCard('Completed Services', d.completed, 'bi-check2-circle')}
        </div>
        <div class="d-flex flex-wrap gap-2 mb-4">
          <button class="btn btn-teal btn-lg" data-action="call-next">
            <i class="bi bi-megaphone me-2"></i>Call Next Customer</button>
          <button class="btn btn-outline-teal btn-lg" data-nav="myservices">
            <i class="bi bi-plus-circle me-2"></i>Add Service</button>
        </div>
        ${queueCards(d.queues)}`;
  }},
  { id: 'assigned', label: 'Assigned Queue', icon: 'bi-list-task', async render() {
      const { active } = await API.get('/provider/entries');
      return `<h3 class="fw-bold mb-3">Assigned Queue</h3>
        <button class="btn btn-teal mb-3" data-action="call-next">
          <i class="bi bi-megaphone me-2"></i>Call Next Customer</button>
        <div class="card-panel">${entriesTable(active, (e) =>
          e.status === 'serving'
            ? `<button class="btn btn-sm btn-success" data-action="complete" data-id="${e.id}">Complete Service</button>`
            : ['called', 'arrived', 'late'].includes(e.status)
              ? `<button class="btn btn-sm btn-teal" data-action="start" data-id="${e.id}">Start Service</button>`
              : '<small class="text-muted">Press Call Next</small>')}</div>`;
  }},
  { id: 'myservices', label: 'My Services', icon: 'bi-plus-circle', async render() {
      const { services, locations, queues, defaultLocationId } = await API.get('/provider/services');
      return `<h3 class="fw-bold mb-3">My Services</h3>
        <div class="card-panel"><h5>Add New Service</h5>
          <form id="providerServiceForm">
            <div class="row g-3">
              <div class="col-md-4"><label class="form-label">Service Name</label>
                <input class="form-control" name="name" list="providerServiceSuggestions" required placeholder="e.g. Cardiology Checkup">
                <datalist id="providerServiceSuggestions">
                  ${services.map((s) => `<option value="${esc(s.name)}">`).join('')}
                </datalist></div>
              <div class="col-md-4"><label class="form-label">Location</label>
                <select class="form-select" name="location_id" required>
                  ${locations.map((l) => `<option value="${l.id}" ${l.id === defaultLocationId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
                </select></div>
              <div class="col-md-4"><label class="form-label">Average Duration (min)</label>
                <input class="form-control" type="number" min="1" name="average_duration" value="15" required></div>
              <div class="col-12"><label class="form-label">Description</label>
                <input class="form-control" name="description" placeholder="Brief description of the service"></div>
            </div>
            <button class="btn btn-teal mt-3"><i class="bi bi-plus-lg me-1"></i>Add Service</button>
          </form></div>
        <h5 class="fw-bold mt-4 mb-3">My Active Services & Queues</h5>
        ${queueCards(queues)}`;
  }},
  { id: 'history', label: 'Service History', icon: 'bi-clock-history', async render() {
      const { history } = await API.get('/provider/entries');
      return `<h3 class="fw-bold mb-3">Service History</h3>
        <div class="card-panel">${entriesTable(history)}</div>`;
  }},
];

const VIEWS = { customer: customerViews, receptionist: receptionistViews, provider: providerViews };
const ROLE_LABELS = { customer: 'Customer', receptionist: 'Receptionist', provider: 'Service Provider', admin: 'Administrator' };

async function showView(viewId, { silent = false } = {}) {
  const views = VIEWS[PROFILE.role] || [];
  const view = views.find((v) => v.id === viewId) || views[0];
  CURRENT_VIEW = view.id;
  document.getElementById('pageTitle').textContent = view.label;
  document.querySelectorAll('#sideMenu .menu-item').forEach((a) =>
    a.classList.toggle('active', a.dataset.view === view.id));
  const content = document.getElementById('content');
  const prevSvc = silent ? content.querySelector('[data-queue-filter="service"]')?.value : '';
  const prevProv = silent ? content.querySelector('[data-queue-filter="provider"]')?.value : '';
  if (!silent) {
    content.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-teal"></div></div>';
  }
  try {
    content.innerHTML = await view.render();
    if (silent && (prevSvc || prevProv)) {
      const svcEl = content.querySelector('[data-queue-filter="service"]');
      const provEl = content.querySelector('[data-queue-filter="provider"]');
      if (svcEl && prevSvc) {
        svcEl.value = prevSvc;
        svcEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (provEl && prevProv) {
        provEl.value = prevProv;
        provEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    bindForms();
  } catch (err) {
    if (!silent) content.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
  }
}

function bindForms() {
  const profileForm = document.getElementById('profileForm');
  if (profileForm) profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(profileForm));
    try {
      const { profile } = await API.put('/auth/me', data);
      PROFILE = profile;
      localStorage.setItem('ql_profile', JSON.stringify(profile));
      toast('Profile updated');
    } catch (err) { toast(err.message, 'error'); }
  });

  const walkinForm = document.getElementById('walkinForm');
  if (walkinForm) walkinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(walkinForm));
    try {
      const { entry } = await API.post('/receptionist/walk-in', data);
      toast(`Walk-in added with number ${entry.queue_number}`);
      showView('manage');
    } catch (err) { toast(err.message, 'error'); }
  });

  const providerServiceForm = document.getElementById('providerServiceForm');
  if (providerServiceForm) providerServiceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(providerServiceForm));
    data.average_duration = Number(data.average_duration || 15);
    try {
      const res = await API.post('/provider/services', data);
      toast(res.message || 'Service added');
      showView('myservices');
    } catch (err) { toast(err.message, 'error'); }
  });

  if (typeof bindAdminForms === 'function') bindAdminForms();
}

// Global click/change delegation for action buttons.
document.addEventListener('click', async (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) return showView(nav.dataset.nav);
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  try {
    if (action === 'pick-service') {
      PRESELECTED_SERVICE = btn.dataset.service || '';
      return showView('queues');
    }
    if (action === 'join') {
      const { entry } = await API.post('/customer/join', { queue_id: id });
      toast(`You joined the queue. Your number is ${entry.queue_number}`);
      refreshBell();
      return showView('myqueue');
    }
    if (action === 'arrive') { await API.post(`/customer/entries/${id}/arrive`); toast('Arrival confirmed'); refreshBell(); }
    if (action === 'cancel-entry') {
      if (!confirm('Cancel your queue entry?')) return;
      await API.post(`/customer/entries/${id}/cancel`); toast('Entry cancelled'); refreshBell();
    }
    if (action === 'mark-read') { await API.patch(`/customer/notifications/${id}/read`); refreshBell(); }
    if (action === 'call-next') {
      const data = await API.post('/provider/call-next', {});
      toast(data.message);
      return showView('assigned');
    }
    if (action === 'start') { await API.post(`/provider/entries/${id}/start`); toast('Service started'); }
    if (action === 'complete') { const d = await API.post(`/provider/entries/${id}/complete`); toast(d.message); }
    if (typeof handleAdminAction === 'function' && await handleAdminAction(action, id, btn)) return;
    showView(CURRENT_VIEW);
  } catch (err) { toast(err.message, 'error'); }
});

document.addEventListener('change', async (e) => {
  const filterEl = e.target.closest('[data-queue-filter]');
  if (filterEl) {
    const scope = filterEl.closest('.queue-browser');
    const svcSelect = scope?.querySelector('[data-queue-filter="service"]');
    const provSelect = scope?.querySelector('[data-queue-filter="provider"]');
    const svc = svcSelect?.value || '';

    if (filterEl.dataset.queueFilter === 'service' && provSelect) {
      const prevProv = provSelect.value;
      const validProviders = [...new Set(
        AVAILABLE_QUEUES.filter((q) => !svc || q.service_name === svc).map((q) => q.provider_name)
      )];
      provSelect.innerHTML = `<option value="">All providers</option>` +
        validProviders.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
      provSelect.value = validProviders.includes(prevProv) ? prevProv : '';
    }

    const prov = provSelect?.value || '';
    const filtered = AVAILABLE_QUEUES.filter((q) =>
      (!svc || q.service_name === svc) && (!prov || q.provider_name === prov));
    const listEl = scope?.querySelector('.queues-list');
    if (listEl) {
      listEl.innerHTML = queueCards(filtered, (q) => `<button class="btn btn-teal w-100" data-action="join" data-id="${q.id}">Join Queue</button>`);
    }
    return;
  }

  const el = e.target.closest('[data-change]');
  if (!el) return;
  try {
    if (el.dataset.change === 'entry-status') {
      await API.patch(`/receptionist/entries/${el.dataset.id}/status`, { status: el.value });
      toast('Status updated');
    }
    if (el.dataset.change === 'entry-priority') {
      await API.patch(`/receptionist/entries/${el.dataset.id}/priority`, { priority_level: Number(el.value) });
      toast('Priority updated, queue re-ordered');
    }
    showView(CURRENT_VIEW);
  } catch (err) { toast(err.message, 'error'); }
});

async function initDashboard() {
  if (!API.token()) { location.href = '/login'; return; }
  try {
    const { profile } = await API.get('/auth/me');
    PROFILE = profile;
  } catch { API.logout(); return; }

  document.getElementById('roleLabel').textContent = `${ROLE_LABELS[PROFILE.role]} Dashboard`;
  document.getElementById('userChip').innerHTML =
    `<i class="bi bi-person-circle me-1"></i>${esc(PROFILE.full_name)} · ${esc(ROLE_LABELS[PROFILE.role])}`;
  document.getElementById('logoutBtn').addEventListener('click', (e) => { e.preventDefault(); API.logout(); });

  const views = VIEWS[PROFILE.role] || [];
  document.getElementById('sideMenu').innerHTML = views.map((v) =>
    `<a href="#" class="menu-item" data-view="${v.id}"><i class="bi ${v.icon}"></i>${v.label}</a>`).join('');
  document.querySelectorAll('#sideMenu .menu-item').forEach((a) =>
    a.addEventListener('click', (e) => { e.preventDefault(); showView(a.dataset.view); }));
  showView(views[0]?.id);
}

document.addEventListener('DOMContentLoaded', initDashboard);

/* Auto-refresh live queue views without interrupting forms or active inputs */
setInterval(() => {
  if (
    document.visibilityState === 'visible' &&
    PROFILE &&
    CURRENT_VIEW &&
    !document.querySelector('#content form') &&
    !document.activeElement?.closest('#content input, #content select, #content textarea')
  ) {
    showView(CURRENT_VIEW, { silent: true });
  }
}, 15000);

/* Notification bell + toast */
let __qlSeenNotif = null;
async function refreshBell() {
  if (!PROFILE || PROFILE.role !== 'customer') return;
  try {
    const { notifications } = await API.get('/customer/notifications');
    const unread = notifications.filter((n) => !n.is_read);
    const badge = document.getElementById('bellBadge');
    if (badge) {
      badge.textContent = unread.length;
      badge.classList.toggle('d-none', unread.length === 0);
    }
    if (__qlSeenNotif === null) {
      __qlSeenNotif = unread[0]?.id || '';
    } else if (unread.length && unread[0].id !== __qlSeenNotif) {
      __qlSeenNotif = unread[0].id;
      showToast(unread[0].message);
    }
  } catch (e) { /* silent */ }
}
function showToast(message) {
  const t = document.createElement('div');
  t.className = 'ql-toast';
  t.innerHTML = '<i class="bi bi-bell-fill me-2"></i>' + esc(message);
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 50);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 6000);
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#bellBtn') && PROFILE && PROFILE.role === 'customer') showView('notifications');
});
setInterval(refreshBell, 10000);
setTimeout(refreshBell, 1500);

/* Grace countdown timer for called customers */
setInterval(() => {
  document.querySelectorAll('.grace-timer').forEach((el) => {
    const text = formatGraceLeft(el.dataset.called, el.dataset.grace);
    el.textContent = text;
    if (text === '00:00' && !el.dataset.expired) {
      el.dataset.expired = '1';
      if (typeof showView === 'function' && CURRENT_VIEW) {
        setTimeout(() => showView(CURRENT_VIEW, { silent: true }), 1500);
      }
    }
  });
}, 1000);
