// Administrator views: users, providers, services, locations,
// queues, policies, reports, history.
function crudPanel(path, title, formFields, columns, rowCells) {
  return async () => {
    const data = await API.get(`/admin/${path}`);
    const items = data.items;
    return `<h3 class="fw-bold mb-3">${title}</h3>
      <div class="card-panel"><h5>Add / Edit</h5>
        <form id="adminCrudForm" data-path="${path}">
          <input type="hidden" name="id">
          <div class="row g-3">${formFields(data)}</div>
          <button class="btn btn-teal mt-3">Save</button>
          <button type="button" class="btn btn-outline-secondary mt-3" data-action="crud-reset">Clear</button>
        </form></div>
      <div class="card-panel"><div class="table-responsive">
        <table class="table align-middle mb-0"><thead><tr>
          ${columns.map((c) => `<th>${c}</th>`).join('')}<th></th></tr></thead>
        <tbody>${items.length ? items.map((item) => `<tr>
          ${rowCells(item, data)}
          <td class="text-nowrap">
            <button class="btn btn-sm btn-outline-teal" data-action="crud-edit"
              data-item='${esc(JSON.stringify(item))}'>Edit</button>
            <button class="btn btn-sm btn-outline-danger" data-action="crud-delete"
              data-path="${path}" data-id="${item.id}">Deactivate</button>
          </td></tr>`).join('') : `<tr><td colspan="${columns.length + 1}">${emptyState('Nothing here yet.')}</td></tr>`}
        </tbody></table></div></div>`;
  };
}

const field = (label, name, type = 'text', extra = '') => `
  <div class="col-md-4"><label class="form-label">${label}</label>
  <input class="form-control" type="${type}" name="${name}" ${extra}></div>`;

const selectField = (label, name, options) => `
  <div class="col-md-4"><label class="form-label">${label}</label>
  <select class="form-select" name="${name}">
    ${options.map((o) => `<option value="${o.id}">${esc(o.name || o.display_name)}</option>`).join('')}
  </select></div>`;

const activeBadge = (item) => item.is_active === false
  ? '<span class="badge bg-secondary">Inactive</span>'
  : '<span class="badge bg-success">Active</span>';

const adminViews = [
  { id: 'home', label: 'Dashboard', icon: 'bi-speedometer2', async render() {
      const d = await API.get('/admin/dashboard');
      return `<h3 class="fw-bold">Admin Dashboard</h3>
        <p class="text-muted">Welcome, ${esc(PROFILE.full_name)}.</p>
        <div class="row g-3">
          ${statCard('Total Customers', d.totalCustomers, 'bi-people')}
          ${statCard('Total Staff', d.totalStaff, 'bi-person-badge')}
          ${statCard('Active Queues', d.activeQueues, 'bi-list-task')}
          ${statCard('Completed Services', d.completed, 'bi-check2-circle')}
          ${statCard('Cancelled Entries', d.cancelled, 'bi-x-circle')}
          ${statCard('No-show Entries', d.noShow, 'bi-person-x')}
        </div>`;
  }},
  { id: 'users', label: 'Manage Users', icon: 'bi-people', async render() {
      const { users, locations } = await API.get('/admin/users');
      return `<h3 class="fw-bold mb-3">Manage Users</h3>
        <div class="card-panel"><h5>Add Staff Account</h5>
          <form id="staffForm"><div class="row g-3">
            ${field('Full Name', 'full_name', 'text', 'required')}
            ${field('Email', 'email', 'email', 'required')}
            ${field('Phone', 'phone')}
            ${field('Password', 'password', 'password', 'required minlength="6"')}
            <div class="col-md-4"><label class="form-label">Role</label>
              <select class="form-select" name="role">
                <option value="receptionist">Receptionist</option>
                <option value="provider">Service Provider</option>
                <option value="admin">Administrator</option>
              </select></div>
            ${selectField('Location', 'location_id', locations)}
            ${field('Specialization (providers)', 'specialization')}
          </div><button class="btn btn-teal mt-3">Create Staff Account</button></form></div>
        <div class="card-panel"><div class="table-responsive">
          <table class="table align-middle mb-0"><thead><tr>
            <th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>${users.map((u) => `<tr>
            <td><strong>${esc(u.full_name)}</strong></td><td>${esc(u.email)}</td>
            <td>${esc(u.phone || '—')}</td>
            <td><select class="form-select form-select-sm w-auto" data-admin-change="user-role" data-id="${u.id}">
              ${['customer','receptionist','provider','admin'].map((r) =>
                `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select></td>
            <td>${activeBadge(u)}</td>
            <td><button class="btn btn-sm ${u.is_active ? 'btn-outline-danger' : 'btn-outline-success'}"
              data-action="toggle-user" data-id="${u.id}" data-active="${u.is_active}">
              ${u.is_active ? 'Deactivate' : 'Activate'}</button></td>
          </tr>`).join('')}</tbody></table></div></div>`;
  }},
  { id: 'providers', label: 'Service Providers', icon: 'bi-person-badge',
    render: crudPanel('providers', 'Manage Service Providers',
      (d) => field('Display Name', 'display_name', 'text', 'required') +
             field('Specialization', 'specialization') +
             selectField('Location', 'location_id', d.locations),
      ['Name', 'Specialization', 'Location', 'Status'],
      (p, d) => `<td><strong>${esc(p.display_name || '—')}</strong></td>
        <td>${esc(p.specialization || '—')}</td>
        <td>${esc(d.locations.find((l) => l.id === p.location_id)?.name || '—')}</td>
        <td>${activeBadge(p)}</td>`) },
  { id: 'services', label: 'Services', icon: 'bi-grid',
    render: crudPanel('services', 'Manage Services',
      () => field('Name', 'name', 'text', 'required') +
            field('Description', 'description') +
            field('Average Duration (min)', 'average_duration', 'number', 'min="1" value="15"'),
      ['Name', 'Description', 'Avg Duration', 'Status'],
      (s) => `<td><strong>${esc(s.name)}</strong></td><td>${esc(s.description || '')}</td>
        <td>${s.average_duration} min</td><td>${activeBadge(s)}</td>`) },
  { id: 'locations', label: 'Locations', icon: 'bi-geo-alt',
    render: crudPanel('locations', 'Manage Locations',
      () => field('Name', 'name', 'text', 'required') +
            field('Address', 'address', 'text', 'required') +
            field('Description', 'description'),
      ['Name', 'Address', 'Description', 'Status'],
      (l) => `<td><strong>${esc(l.name)}</strong></td><td>${esc(l.address)}</td>
        <td>${esc(l.description || '')}</td><td>${activeBadge(l)}</td>`) },
  { id: 'queues', label: 'Queues', icon: 'bi-list-task',
    render: crudPanel('queues', 'Manage Queues',
      (d) => selectField('Service', 'service_id', d.services) +
             selectField('Provider', 'provider_id', d.providers) +
             selectField('Location', 'location_id', d.locations) +
             field('Queue Date', 'queue_date', 'date', `value="${new Date().toISOString().slice(0, 10)}"`),
      ['Service', 'Provider', 'Location', 'Date', 'Status'],
      (q, d) => `<td>${esc(d.services.find((s) => s.id === q.service_id)?.name || '')}</td>
        <td>${esc(d.providers.find((p) => p.id === q.provider_id)?.display_name || '')}</td>
        <td>${esc(d.locations.find((l) => l.id === q.location_id)?.name || '')}</td>
        <td>${esc(q.queue_date)}</td><td>${statusBadge(q.status)}</td>`) },
  { id: 'policies', label: 'Queue Policies', icon: 'bi-sliders', async render() {
      const { policy } = await API.get('/admin/policy');
      return `<h3 class="fw-bold mb-3">Queue Policies</h3>
        <div class="card-panel" style="max-width:640px"><form id="policyForm">
          <div class="mb-3"><label class="form-label">Grace Period (minutes)</label>
            <input type="number" min="0" class="form-control" name="grace_period"
              value="${policy?.grace_period ?? 10}"></div>
          <div class="mb-3"><label class="form-label">Priority Rules</label>
            <textarea class="form-control" name="priority_rules" rows="2">${esc(policy?.priority_rules || '')}</textarea></div>
          <div class="mb-3"><label class="form-label">No-show Rules</label>
            <textarea class="form-control" name="no_show_rules" rows="2">${esc(policy?.no_show_rules || '')}</textarea></div>
          <button class="btn btn-teal">Save Policies</button>
        </form></div>`;
  }},
  { id: 'reports', label: 'Reports', icon: 'bi-bar-chart', async render() {
      const r = await API.get('/admin/reports');
      return `<h3 class="fw-bold mb-3">Reports</h3><div class="row g-3">
        ${statCard('Customers Served', r.totalServed, 'bi-check2-circle')}
        ${statCard('Avg Waiting (min)', r.averageWaitingTime, 'bi-hourglass-split')}
        ${statCard('Avg Service (min)', r.averageServiceDuration, 'bi-stopwatch')}
        ${statCard('Active Entries', r.activeEntries, 'bi-people')}
        ${statCard('Cancellations', r.cancellationCount, 'bi-x-circle')}
        ${statCard('No-shows', r.noShowCount, 'bi-person-x')}
      </div>`;
  }},
  { id: 'history', label: 'Queue History', icon: 'bi-clock-history', async render() {
      const { entries } = await API.get('/admin/history');
      return `<h3 class="fw-bold mb-3">Queue History</h3>
        <div class="card-panel">${entriesTable(entries)}</div>`;
  }},
];

VIEWS.admin = adminViews;

function bindAdminForms() {
  const staffForm = document.getElementById('staffForm');
  if (staffForm) staffForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await API.post('/admin/users', Object.fromEntries(new FormData(staffForm)));
      toast('Staff account created');
      showView(CURRENT_VIEW);
    } catch (err) { toast(err.message, 'error'); }
  });

  const crudForm = document.getElementById('adminCrudForm');
  if (crudForm) crudForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(crudForm));
    const { id, ...body } = data;
    try {
      if (id) await API.patch(`/admin/${crudForm.dataset.path}/${id}`, body);
      else await API.post(`/admin/${crudForm.dataset.path}`, body);
      toast('Saved');
      showView(CURRENT_VIEW);
    } catch (err) { toast(err.message, 'error'); }
  });

  const policyForm = document.getElementById('policyForm');
  if (policyForm) policyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await API.put('/admin/policy', Object.fromEntries(new FormData(policyForm)));
      toast('Policies saved');
    } catch (err) { toast(err.message, 'error'); }
  });
}

// Returns true when the action was an admin action (already handled).
async function handleAdminAction(action, id, btn) {
  if (action === 'toggle-user') {
    await API.patch(`/admin/users/${id}`, { is_active: btn.dataset.active !== 'true' });
    toast('User updated');
    showView(CURRENT_VIEW);
    return true;
  }
  if (action === 'crud-delete') {
    if (!confirm('Deactivate this record?')) return true;
    await API.del(`/admin/${btn.dataset.path}/${id}`);
    toast('Deactivated');
    showView(CURRENT_VIEW);
    return true;
  }
  if (action === 'crud-edit') {
    const item = JSON.parse(btn.dataset.item);
    const form = document.getElementById('adminCrudForm');
    for (const [key, value] of Object.entries(item)) {
      if (form.elements[key]) form.elements[key].value = value ?? '';
    }
    form.scrollIntoView({ behavior: 'smooth' });
    return true;
  }
  if (action === 'crud-reset') {
    document.getElementById('adminCrudForm')?.reset();
    return true;
  }
  return false;
}

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-admin-change="user-role"]');
  if (!el) return;
  try {
    await API.patch(`/admin/users/${el.dataset.id}`, { role: el.value });
    toast('Role updated');
  } catch (err) { toast(err.message, 'error'); }
});
