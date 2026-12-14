// Service Provider Management Module. Providers only touch queues
// assigned to them (queues.provider_id = their provider record).
const store = require('../services/store');
const queueService = require('../services/queueService');
const { httpError } = require('../services/authService');
const { isActive } = require('../utils/helpers');

async function myProvider(req) {
  const row = await store.find('service_providers', { profile_id: req.user.id });
  if (!row) throw httpError(404, 'Provider record not found');
  return row;
}

async function myQueues(req) {
  const me = await myProvider(req);
  return (await store.list('queues')).filter((q) => q.provider_id === me.id);
}

async function dashboard(req, res, next) {
  try {
    const queues = await myQueues(req);
    const ids = new Set(queues.map((q) => q.id));
    const entries = await queueService.enrichedEntries((e) => ids.has(e.queue_id));
    res.json({
      assignedQueues: queues.length,
      waiting: entries.filter((e) => ['waiting', 'arrived', 'late', 'called'].includes(e.status)).length,
      serving: entries.find((e) => e.status === 'serving') || null,
      completed: entries.filter((e) => e.status === 'completed').length,
      queues: await queueService.enrichedQueues((q) => ids.has(q.id)),
    });
  } catch (err) { next(err); }
}

async function entries(req, res, next) {
  try {
    const queues = await myQueues(req);
    const ids = new Set(queues.map((q) => q.id));
    const all = await queueService.enrichedEntries((e) => ids.has(e.queue_id));
    res.json({
      active: all.filter(isActive).sort((a, b) => a.position - b.position),
      history: all.filter((e) => e.status === 'completed'),
      queues: await queueService.enrichedQueues((q) => ids.has(q.id)),
    });
  } catch (err) { next(err); }
}

async function scopedEntry(req) {
  const queues = await myQueues(req);
  const entry = await store.get('queue_entries', req.params.id);
  if (!entry || !queues.some((q) => q.id === entry.queue_id)) {
    throw httpError(404, 'Queue entry not found in your assigned queues');
  }
  return entry;
}

// Call the next eligible arrived/late customer in serving order.
// Notifies the customer.
async function callNext(req, res, next) {
  try {
    const queues = await myQueues(req);
    const queue = req.body.queue_id
      ? queues.find((q) => q.id === req.body.queue_id)
      : queues.find((q) => q.status === 'open');
    if (!queue) throw httpError(404, 'No assigned open queue found');

    const all = await store.list('queue_entries', { queue_id: queue.id });
    const ordered = queueService.servingOrder(all);
    const nextEntry = ordered.find((e) => ['arrived', 'late'].includes(e.status));
    if (!nextEntry) {
      throw httpError(400, ordered.length
        ? 'No arrived customers yet. Waiting customers must confirm arrival first.'
        : 'No customers are waiting in this queue');
    }

    await queueService.setStatus(nextEntry, 'called', { called_at: new Date().toISOString() });
    const [fresh] = await queueService.enrichedEntries((e) => e.id === nextEntry.id);
    res.json({ entry: fresh, message: `Called ${fresh.queue_number} – ${fresh.customer_name}` });
  } catch (err) { next(err); }
}

async function startService(req, res, next) {
  try {
    const entry = await scopedEntry(req);
    if (entry.status !== 'called') {
      throw httpError(400, 'Service can only start after the customer is called');
    }
    await queueService.setStatus(entry, 'serving', {
      service_start_time: new Date().toISOString(),
    });
    res.json({ message: 'Service started' });
  } catch (err) { next(err); }
}

async function completeService(req, res, next) {
  try {
    const entry = await scopedEntry(req);
    if (entry.status !== 'serving') throw httpError(400, 'Only a customer being served can be completed');
    const end = new Date();
    const start = entry.service_start_time ? new Date(entry.service_start_time) : end;
    const duration = Math.max(1, Math.round((end - start) / 60000));
    await queueService.setStatus(entry, 'completed', {
      service_end_time: end.toISOString(), service_duration: duration,
    });
    res.json({ message: `Service completed in ${duration} minute(s)` });
  } catch (err) { next(err); }
}

module.exports = { dashboard, entries, callNext, startService, completeService };
