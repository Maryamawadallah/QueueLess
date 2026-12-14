// Shared API client + session helpers (Vanilla JavaScript).
const API = {
  token() { return localStorage.getItem('ql_token'); },
  profile() {
    try { return JSON.parse(localStorage.getItem('ql_profile')); } catch { return null; }
  },
  saveSession(token, profile) {
    localStorage.setItem('ql_token', token);
    localStorage.setItem('ql_profile', JSON.stringify(profile));
  },
  logout() {
    localStorage.removeItem('ql_token');
    localStorage.removeItem('ql_profile');
    location.href = '/login';
  },
  async request(path, options = {}) {
    const res = await fetch(`/api${path}`, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(this.token() ? { Authorization: `Bearer ${this.token()}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  },
  get(path) { return this.request(path); },
  post(path, body) { return this.request(path, { method: 'POST', body }); },
  put(path, body) { return this.request(path, { method: 'PUT', body }); },
  patch(path, body) { return this.request(path, { method: 'PATCH', body }); },
  del(path) { return this.request(path, { method: 'DELETE' }); },
};

function toast(message, type = 'success') {
  let box = document.querySelector('.toast-box');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toast-box';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = `alert alert-${type === 'success' ? 'success' : 'danger'} shadow`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function statusBadge(status) {
  const label = String(status || '').replace('_', '-');
  return `<span class="badge badge-status st-${esc(status)}">${esc(label)}</span>`;
}

function priorityBadge(level) {
  return ['Normal', 'Priority', 'Urgent'][level] || 'Normal';
}

function fmtTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
