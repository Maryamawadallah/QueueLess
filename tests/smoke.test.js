// End-to-end smoke test in demo mode: register/login per role, join a
// queue, duplicate prevention, walk-in, priority, call/start/complete,
// notifications, admin stats, and role authorization (403 checks).
const { spawn } = require('child_process');
const assert = require('assert');

const PORT = 3457;
const BASE = `http://localhost:${PORT}/api`;

async function call(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function login(email) {
  const { status, data } = await call('/auth/login', {
    method: 'POST', body: { email, password: 'demo1234' },
  });
  assert.strictEqual(status, 200, `login ${email}`);
  return data;
}

(async () => {
  const server = spawn('node', ['server.js'], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, PORT, SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' },
    stdio: 'ignore',
  });
  try {
    // Wait for the server.
    for (let i = 0; i < 50; i++) {
      try { const r = await fetch(`${BASE}/health`); if (r.ok) break; } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }

    const customer = await login('customer@queueless.demo');
    const reception = await login('reception@queueless.demo');
    const provider = await login('provider@queueless.demo');
    const admin = await login('admin@queueless.demo');
    assert.strictEqual(admin.profile.role, 'admin');

    // Public registration creates a Customer only.
    const reg = await call('/auth/register', { method: 'POST', body: {
      full_name: 'Test User', email: 'test@queueless.demo', phone: '0100',
      password: 'secret1', role: 'admin', // must be ignored
    }});
    assert.strictEqual(reg.status, 201);
    assert.strictEqual(reg.data.profile.role, 'customer');

    // Authorization: customer cannot use admin/receptionist endpoints.
    assert.strictEqual((await call('/admin/dashboard', { token: customer.token })).status, 403);
    assert.strictEqual((await call('/receptionist/entries', { token: customer.token })).status, 403);
    assert.strictEqual((await call('/customer/dashboard')).status, 401);

    // Join queue q-1 (one arrived customer already waiting -> position 2).
    const join = await call('/customer/join', {
      method: 'POST', token: customer.token, body: { queue_id: 'q-1' },
    });
    assert.strictEqual(join.status, 201, JSON.stringify(join.data));
    assert.strictEqual(join.data.entry.queue_number, 'Q-002');
    assert.strictEqual(join.data.entry.position, 2);
    assert.strictEqual(join.data.entry.estimated_waiting_time, 15);

    // Duplicate active entry is rejected.
    const dup = await call('/customer/join', {
      method: 'POST', token: customer.token, body: { queue_id: 'q-1' },
    });
    assert.strictEqual(dup.status, 409);

    // Confirm arrival + notifications exist.
    const entryId = join.data.entry.id;
    assert.strictEqual((await call(`/customer/entries/${entryId}/arrive`,
      { method: 'POST', token: customer.token })).status, 200);
    const notes = await call('/customer/notifications', { token: customer.token });
    assert.ok(notes.data.notifications.length >= 2, 'join + arrival notifications');

    // Receptionist adds an urgent walk-in -> jumps to position 1.
    const walk = await call('/receptionist/walk-in', { method: 'POST', token: reception.token,
      body: { full_name: 'Walk In', queue_id: 'q-1', priority_level: 2 } });
    assert.strictEqual(walk.status, 201, JSON.stringify(walk.data));
    assert.strictEqual(walk.data.entry.position, 1);

    // Provider calls next (urgent walk-in), starts and completes.
    const called = await call('/provider/call-next', {
      method: 'POST', token: provider.token, body: { queue_id: 'q-1' },
    });
    assert.strictEqual(called.data.entry.id, walk.data.entry.id);
    assert.strictEqual((await call(`/provider/entries/${walk.data.entry.id}/start`,
      { method: 'POST', token: provider.token })).status, 200);
    assert.strictEqual((await call(`/provider/entries/${walk.data.entry.id}/complete`,
      { method: 'POST', token: provider.token })).status, 200);

    // Admin: stats, create staff, reports, policy.
    const stats = await call('/admin/dashboard', { token: admin.token });
    assert.ok(stats.data.completed >= 1);
    const staff = await call('/admin/users', { method: 'POST', token: admin.token, body: {
      full_name: 'New Reception', email: 'newrec@queueless.demo',
      password: 'secret1', role: 'receptionist', location_id: 'loc-1',
    }});
    assert.strictEqual(staff.status, 201, JSON.stringify(staff.data));
    const reports = await call('/admin/reports', { token: admin.token });
    assert.ok(reports.data.totalServed >= 1);

    // Cancel frees the customer to join again.
    assert.strictEqual((await call(`/customer/entries/${entryId}/cancel`,
      { method: 'POST', token: customer.token })).status, 200);
    const rejoin = await call('/customer/join', {
      method: 'POST', token: customer.token, body: { queue_id: 'q-1' },
    });
    assert.strictEqual(rejoin.status, 201);

    console.log('All QueueLess smoke tests passed ✔');
  } finally {
    server.kill();
  }
})().catch((err) => { console.error('TEST FAILED:', err.message); process.exit(1); });
