// Receptionist Management Module. A receptionist only sees queues at
// their assigned location (admins use the admin module instead).
const store = require('../services/store');
const queueService = require('../services/queueService');
const { httpError } = require('../services/authService');
const { requireFields, isActive } = require('../utils/helpers');

async function myReceptionist(req) {
  const row = await store.find('receptionists', { profile_id: req.user.id });
  if (!row) throw httpError(404, 'Receptionist record not found');
  return row;
}

async function scopedQueues(req) {
  const me = await myReceptionist(req);
  const queues = await store.list('queues');
  return queues.filter((q) => !me.location_id || q.location_id === me.location_id);
}

async function dashboard(req, res, next) {
  try {
    const queues = await scopedQueues(req);
    const ids = new Set(queues.map((q) => q.id));
    const entries = await queueService.enrichedEntries((e) => ids.has(e.queue_id));
    res.json({
      activeQueues: queues.filter((q) => q.status === 'open').length,
      waiting: entries.filter((e) => e.status === 'waiting').length,
      arrived: entries.filter((e) => e.status === 'arrived').length,
      completedToday: entries.filter((e) => e.status === 'completed').length,
      queues: await queueService.enrichedQueues((q) => ids.has(q.id)),
    });
  } catch (err) { next(err); }
}

async function entries(req, res, next) {
  try {
    const queues = await scopedQueues(req);
    const ids = new Set(queues.map((q) => q.id));
    const all = await queueService.enrichedEntries((e) => ids.has(e.queue_id));
    res.json({
      active: all.filter(isActive).sort((a, b) => a.position - b.position),
      history: all.filter((e) => !isActive(e)),
      queues: await queueService.enrichedQueues((q) => ids.has(q.id) && q.status === 'open'),
    });
  } catch (err) { next(err); }
}

// Add a walk-in customer (no account needed) to an open queue.
async function addWalkIn(req, res, next) {
  try {
    requireFields(req.body, ['full_name', 'queue_id']);
    const queues = await scopedQueues(req);
    if (!queues.some((q) => q.id === req.body.queue_id)) {
      throw httpError(403, 'This queue is not at your location');
    }
    const customer = await store.insert('customers', {
      profile_id: null, full_name: req.body.full_name,
      phone: req.body.phone || '', is_walk_in: true,
    });
    // Walk-ins are physically present, so they start as "arrived".
    const entry = await queueService.joinQueue({
      queueId: req.body.queue_id, customerId: customer.id,
      priorityLevel: Number(req.body.priority_level || 0), status: 'arrived',
    });
    res.status(201).json({ entry });
  } catch (err) { next(err); }
}

async function scopedEntry(req) {
  const queues = await scopedQueues(req);
  const entry = await store.get('queue_entries', req.params.id);
  if (!entry || !queues.some((q) => q.id === entry.queue_id)) {
    throw httpError(404, 'Queue entry not found at your location');
  }
  return entry;
}

async function updateStatus(req, res, next) {
  try {
    const allowed = ['waiting', 'arrived', 'late', 'no_show'];
    if (!allowed.includes(req.body.status)) throw httpError(400, 'Invalid status');
    const entry = await scopedEntry(req);
    await queueService.setStatus(entry, req.body.status);
    res.json({ message: `Status updated to ${req.body.status}` });
  } catch (err) { next(err); }
}

async function updatePriority(req, res, next) {
  try {
    const level = Number(req.body.priority_level);
    if (![0, 1, 2].includes(level)) throw httpError(400, 'Priority must be 0, 1 or 2');
    const entry = await scopedEntry(req);
    await store.update('queue_entries', entry.id, { priority_level: level });
    await queueService.recalculate(entry.queue_id);
    res.json({ message: 'Priority updated and queue re-ordered' });
  } catch (err) { next(err); }
}

module.exports = { dashboard, entries, addWalkIn, updateStatus, updatePriority };
