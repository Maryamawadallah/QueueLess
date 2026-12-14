// Admin Management Module + Reports.
const store = require('../services/store');
const queueService = require('../services/queueService');
const authService = require('../services/authService');
const { httpError } = require('../services/authService');
const { requireFields, isActive } = require('../utils/helpers');

async function stats() {
  const [profiles, queues, entries] = await Promise.all([
    store.list('profiles'), store.list('queues'), store.list('queue_entries'),
  ]);
  return {
    totalCustomers: profiles.filter((p) => p.role === 'customer').length,
    totalStaff: profiles.filter((p) => p.role !== 'customer').length,
    activeQueues: queues.filter((q) => q.status === 'open').length,
    completed: entries.filter((e) => e.status === 'completed').length,
    cancelled: entries.filter((e) => e.status === 'cancelled').length,
    noShow: entries.filter((e) => e.status === 'no_show').length,
  };
}

async function dashboard(req, res, next) {
  try { res.json(await stats()); } catch (err) { next(err); }
}

async function reports(req, res, next) {
  try {
    const entries = await store.list('queue_entries');
    const completed = entries.filter((e) => e.status === 'completed');
    const waits = completed
      .filter((e) => e.service_start_time)
      .map((e) => (new Date(e.service_start_time) - new Date(e.joined_at)) / 60000);
    const durations = completed.filter((e) => e.service_duration).map((e) => e.service_duration);
    const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
    res.json({
      totalServed: completed.length,
      averageWaitingTime: avg(waits),
      averageServiceDuration: avg(durations),
      cancellationCount: entries.filter((e) => e.status === 'cancelled').length,
      noShowCount: entries.filter((e) => e.status === 'no_show').length,
      activeEntries: entries.filter(isActive).length,
    });
  } catch (err) { next(err); }
}

// ---------- Users ----------
async function listUsers(req, res, next) {
  try {
    const [profiles, locations] = await Promise.all([store.list('profiles'), store.list('locations')]);
    res.json({ users: profiles.map(store.stripPrivate), locations });
  } catch (err) { next(err); }
}

async function createStaff(req, res, next) {
  try {
    requireFields(req.body, ['full_name', 'email', 'password', 'role']);
    const profile = await authService.createStaff(req.body);
    res.status(201).json({ profile });
  } catch (err) { next(err); }
}

async function updateUser(req, res, next) {
  try {
    const user = await store.get('profiles', req.params.id);
    if (!user) throw httpError(404, 'User not found');
    const patch = {};
    for (const field of ['full_name', 'phone', 'is_active']) {
      if (req.body[field] !== undefined) patch[field] = req.body[field];
    }
    if (req.body.role && req.body.role !== user.role) {
      if (!['customer', 'receptionist', 'provider', 'admin'].includes(req.body.role)) {
        throw httpError(400, 'Invalid role');
      }
      patch.role = req.body.role;
    }
    const updated = await store.update('profiles', user.id, patch);
    if (patch.role) await authService.ensureRoleRow(updated, req.body);
    res.json({ profile: store.stripPrivate(updated) });
  } catch (err) { next(err); }
}

// ---------- Generic CRUD for services / locations / providers / queues ----------
function crud(table, fields, { softDelete = true } = {}) {
  return {
    async list(req, res, next) {
      try {
        const [rows, locations, services, providers] = await Promise.all([
          store.list(table), store.list('locations'),
          store.list('services'), store.list('service_providers'),
        ]);
        res.json({ items: rows, locations, services, providers });
      } catch (err) { next(err); }
    },
    async create(req, res, next) {
      try {
        const row = {};
        for (const f of fields) if (req.body[f] !== undefined) row[f] = req.body[f];
        if (table === 'services') row.average_duration = Number(row.average_duration || 15);
        if (table !== 'queues' && row.is_active === undefined) row.is_active = true;
        if (table === 'queues' && !row.status) row.status = 'open';
        res.status(201).json({ item: await store.insert(table, row) });
      } catch (err) { next(err); }
    },
    async update(req, res, next) {
      try {
        const existing = await store.get(table, req.params.id);
        if (!existing) throw httpError(404, 'Record not found');
        const patch = {};
        for (const f of [...fields, 'is_active', 'status']) {
          if (req.body[f] !== undefined) patch[f] = req.body[f];
        }
        if (patch.average_duration !== undefined) patch.average_duration = Number(patch.average_duration);
        res.json({ item: await store.update(table, req.params.id, patch) });
      } catch (err) { next(err); }
    },
    async remove(req, res, next) {
      try {
        const existing = await store.get(table, req.params.id);
        if (!existing) throw httpError(404, 'Record not found');
        // Soft-delete keeps history intact (foreign keys stay valid).
        if (softDelete) await store.update(table, req.params.id, { is_active: false });
        else await store.update(table, req.params.id, { status: 'closed' });
        res.json({ message: 'Deactivated' });
      } catch (err) { next(err); }
    },
  };
}

const services = crud('services', ['name', 'description', 'average_duration']);
const locations = crud('locations', ['name', 'address', 'description']);
const providers = crud('service_providers', ['display_name', 'specialization', 'location_id', 'profile_id']);
const queuesCrud = crud('queues', ['service_id', 'provider_id', 'location_id', 'queue_date'], { softDelete: false });

// ---------- Policies & history ----------
async function getPolicy(req, res, next) {
  try {
    const [policy] = await store.list('queue_policies');
    res.json({ policy: policy || null });
  } catch (err) { next(err); }
}

async function updatePolicy(req, res, next) {
  try {
    const [policy] = await store.list('queue_policies');
    const patch = {
      grace_period: Number(req.body.grace_period ?? policy?.grace_period ?? 10),
      priority_rules: req.body.priority_rules ?? policy?.priority_rules ?? '',
      no_show_rules: req.body.no_show_rules ?? policy?.no_show_rules ?? '',
      updated_at: new Date().toISOString(),
    };
    const saved = policy
      ? await store.update('queue_policies', policy.id, patch)
      : await store.insert('queue_policies', patch);
    res.json({ policy: saved });
  } catch (err) { next(err); }
}

async function history(req, res, next) {
  try {
    const entries = await queueService.enrichedEntries(() => true);
    res.json({ entries });
  } catch (err) { next(err); }
}

module.exports = {
  dashboard, reports, listUsers, createStaff, updateUser,
  services, locations, providers, queuesCrud,
  getPolicy, updatePolicy, history,
};
