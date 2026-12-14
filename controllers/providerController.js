// Service Provider Management Module. Providers only touch queues
// assigned to them (queues.provider_id = their provider record).
const store = require('../services/store');
const queueService = require('../services/queueService');
const { httpError } = require('../services/authService');
const { requireFields, isActive } = require('../utils/helpers');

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

// Call the next eligible customer in serving order (including waiting customers
// who haven't arrived yet, starting their grace timer). Notifies the customer.
async function callNext(req, res, next) {
  try {
    const queues = await myQueues(req);
    const queue = req.body.queue_id
      ? queues.find((q) => q.id === req.body.queue_id)
      : queues.find((q) => q.status === 'open');
    if (!queue) throw httpError(404, 'No assigned open queue found');

    await queueService.expireCalledEntries(queue.id);
    const all = await store.list('queue_entries', { queue_id: queue.id });
    const ordered = queueService.servingOrder(all);
    const nextEntry = ordered.find((e) => ['arrived', 'late'].includes(e.status))
      || ordered.find((e) => e.status === 'waiting');
    if (!nextEntry) {
      throw httpError(400, ordered.some((e) => e.status === 'called')
        ? 'A customer is already called and within their grace period'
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
    if (!['called', 'arrived', 'late'].includes(entry.status)) {
      throw httpError(400, 'Customer must be called or arrived before starting service');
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

async function services(req, res, next) {
  try {
    const me = await myProvider(req);
    const [allServices, allLocations, queues] = await Promise.all([
      store.list('services'),
      store.list('locations'),
      queueService.enrichedQueues((q) => q.provider_id === me.id),
    ]);
    res.json({
      services: allServices.filter((s) => s.is_active !== false),
      locations: allLocations.filter((l) => l.is_active !== false),
      queues,
      defaultLocationId: me.location_id || allLocations[0]?.id || '',
    });
  } catch (err) { next(err); }
}

async function createService(req, res, next) {
  try {
    const me = await myProvider(req);
    requireFields(req.body, ['name']);
    const name = String(req.body.name).trim();
    const description = String(req.body.description || '').trim();
    const averageDuration = Number(req.body.average_duration || 15);
    if (!Number.isFinite(averageDuration) || averageDuration < 1) {
      throw httpError(400, 'Average duration must be at least 1 minute');
    }

    const locations = (await store.list('locations')).filter((l) => l.is_active !== false);
    const locationId = req.body.location_id || me.location_id || locations[0]?.id;
    if (!locationId || !locations.some((l) => l.id === locationId)) {
      throw httpError(400, 'Valid location is required');
    }

    const allServices = await store.list('services');
    let service = allServices.find(
      (s) => s.is_active !== false && s.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (!service) {
      service = await store.insert('services', {
        name,
        description,
        average_duration: Math.round(averageDuration),
        is_active: true,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const existingQueues = await store.list('queues', {
      service_id: service.id,
      provider_id: me.id,
      queue_date: today,
    });
    let queue = existingQueues[0];
    if (queue) {
      if (queue.status === 'open') {
        throw httpError(409, 'You already have an open queue for this service today');
      }
      queue = await store.update('queues', queue.id, { status: 'open', location_id: locationId });
    } else {
      queue = await store.insert('queues', {
        service_id: service.id,
        provider_id: me.id,
        location_id: locationId,
        queue_date: today,
        status: 'open',
      });
    }

    res.status(201).json({
      service,
      queue,
      message: `Service "${service.name}" added and queue opened for today`,
    });
  } catch (err) { next(err); }
}

module.exports = { dashboard, entries, services, createService, callNext, startService, completeService };
