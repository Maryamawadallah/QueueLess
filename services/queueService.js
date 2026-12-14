// Queue logic: numbering, ordering, positions, estimated waiting time.
//
// Ordering rule (simple and explainable):
//   1. Higher priority_level first  (2 urgent, 1 priority, 0 normal)
//   2. Same priority -> earlier joined_at first (first come, first served)
// Estimated waiting time = customers ahead x service average_duration.
const store = require('./store');
const notifications = require('./notificationService');
const { httpError } = require('./authService');
const { isActive } = require('../utils/helpers');

async function maps() {
  const [services, locations, providers, profiles, customers, queues] = await Promise.all([
    store.list('services'), store.list('locations'), store.list('service_providers'),
    store.list('profiles'), store.list('customers'), store.list('queues'),
  ]);
  const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
  return {
    services: byId(services), locations: byId(locations), providers: byId(providers),
    profiles: byId(profiles), customers: byId(customers), queues: byId(queues),
  };
}

function providerName(provider, m) {
  if (!provider) return '—';
  if (provider.display_name) return provider.display_name;
  const profile = provider.profile_id && m.profiles[provider.profile_id];
  return profile ? profile.full_name : 'Provider';
}

function enrichQueue(queue, m, entries) {
  const active = entries.filter((e) => e.queue_id === queue.id && isActive(e));
  return {
    ...queue,
    service_name: m.services[queue.service_id]?.name || 'Service',
    service_description: m.services[queue.service_id]?.description || '',
    average_duration: m.services[queue.service_id]?.average_duration || 15,
    provider_name: providerName(m.providers[queue.provider_id], m),
    specialization: m.providers[queue.provider_id]?.specialization || '',
    location_name: m.locations[queue.location_id]?.name || 'Location',
    location_address: m.locations[queue.location_id]?.address || '',
    waiting_count: active.filter((e) => e.status !== 'serving').length,
    estimated_wait: active.filter((e) => e.status !== 'serving').length *
      (m.services[queue.service_id]?.average_duration || 15),
  };
}

function enrichEntry(entry, m, entries) {
  const queue = m.queues[entry.queue_id];
  const customer = m.customers[entry.customer_id];
  return {
    ...entry,
    customer_name: customer?.full_name || m.profiles[customer?.profile_id]?.full_name || 'Customer',
    customer_phone: customer?.phone || '',
    queue: queue ? enrichQueue(queue, m, entries) : null,
  };
}

async function enrichedQueues(filterFn = () => true) {
  await expireCalledEntries();
  const [m, queues, entries] = await Promise.all([maps(), store.list('queues'), store.list('queue_entries')]);
  return queues.filter(filterFn).map((q) => enrichQueue(q, m, entries));
}

async function enrichedEntries(filterFn = () => true) {
  await expireCalledEntries();
  const [m, entries] = await Promise.all([maps(), store.list('queue_entries')]);
  return entries.filter(filterFn)
    .sort((a, b) => new Date(b.joined_at) - new Date(a.joined_at))
    .map((e) => enrichEntry(e, m, entries));
}

// Sort active entries of one queue in serving order.
function servingOrder(entries) {
  return entries
    .filter((e) => ['waiting', 'arrived', 'late', 'called'].includes(e.status))
    .sort((a, b) =>
      b.priority_level - a.priority_level ||
      new Date(a.joined_at) - new Date(b.joined_at));
}

// Expire called entries whose grace period passed -> mark no_show and auto-call next customer.
let expiringNow = false;
async function expireCalledEntries(queueId = null) {
  if (expiringNow) return;
  expiringNow = true;
  try {
    const filter = queueId ? { queue_id: queueId, status: 'called' } : { status: 'called' };
    const called = await store.list('queue_entries', filter);
    if (!called.length) return;

    const policies = await store.list('queue_policies');
    const grace = (policies[0]?.grace_period ?? 10) * 60000;
    const now = Date.now();
    const expired = called.filter((e) => e.called_at && now - new Date(e.called_at).getTime() > grace);
    if (!expired.length) return;

    const affectedQueues = new Set();
    for (const e of expired) {
      await store.update('queue_entries', e.id, { status: 'no_show', position: 0, estimated_waiting_time: 0 });
      await notifications.notify(e.customer_id, e.id, 'status',
        'You were marked as no-show because you did not arrive in time. You can rejoin the queue from your history if it is still open.');
      affectedQueues.add(e.queue_id);
    }

    for (const qId of affectedQueues) {
      const entries = await store.list('queue_entries', { queue_id: qId });
      const hasServingOrCalled = entries.some((x) => x.status === 'called' || x.status === 'serving');
      if (!hasServingOrCalled) {
        const nextEntry = servingOrder(entries).find((x) => ['waiting', 'arrived', 'late'].includes(x.status));
        if (nextEntry) {
          await store.update('queue_entries', nextEntry.id, {
            status: 'called',
            called_at: new Date().toISOString(),
          });
          await notifications.notify(nextEntry.customer_id, nextEntry.id, 'status',
            `It is your turn (${nextEntry.queue_number}). Please go to the service point.`);
        }
      }
      await recalculate(qId);
    }
  } finally {
    expiringNow = false;
  }
}

// Recalculate position + estimated waiting time for a whole queue and
// notify customers whose turn is approaching (position 1 or 2).
async function recalculate(queueId) {
  if (!expiringNow) await expireCalledEntries(queueId);
  const queue = await store.get('queues', queueId);
  if (!queue) return;
  const service = await store.get('services', queue.service_id);
  const avg = service?.average_duration || 15;
  const entries = await store.list('queue_entries', { queue_id: queueId });
  const ordered = servingOrder(entries);

  for (let i = 0; i < ordered.length; i++) {
    const entry = ordered[i];
    const position = i + 1;
    const estimated = i * avg;
    if (entry.position !== position || entry.estimated_waiting_time !== estimated) {
      await store.update('queue_entries', entry.id, {
        position, estimated_waiting_time: estimated,
      });
    }
    if (position <= 2 && ['waiting', 'arrived'].includes(entry.status)) {
      const existing = await store.list('notifications', { queue_entry_id: entry.id });
      if (!existing.some((n) => n.type === 'approaching')) {
        await notifications.notify(entry.customer_id, entry.id, 'approaching',
          `Your turn is approaching. You are position ${position} (${entry.queue_number}). Please be ready.`);
      }
    }
  }
  // The customer being served is position 0; finished entries keep history.
  for (const entry of entries.filter((e) => e.status === 'serving')) {
    if (entry.position !== 0) {
      await store.update('queue_entries', entry.id, { position: 0, estimated_waiting_time: 0 });
    }
  }
}

// Create a queue entry (used by customers joining and receptionist walk-ins).
async function joinQueue({ queueId, customerId, priorityLevel = 0, status = 'waiting' }) {
  const queue = await store.get('queues', queueId);
  if (!queue) throw httpError(404, 'Queue not found');
  if (queue.status !== 'open') throw httpError(400, 'This queue is not open');

  const entries = await store.list('queue_entries', { queue_id: queueId });
  const duplicate = entries.some((e) => e.customer_id === customerId && isActive(e));
  if (duplicate) throw httpError(409, 'You already have an active entry in this queue');

  // Unique queue number per queue: Q-001, Q-002, ...
  const nextNumber = entries.length + 1;
  const queueNumber = `Q-${String(nextNumber).padStart(3, '0')}`;

  const entry = await store.insert('queue_entries', {
    queue_id: queueId, customer_id: customerId, queue_number: queueNumber,
    position: 0, status, priority_level: priorityLevel,
    joined_at: new Date().toISOString(),
    arrival_time: status === 'arrived' ? new Date().toISOString() : null, called_at: null,
    service_start_time: null, service_end_time: null, service_duration: null,
    estimated_waiting_time: 0,
  });
  await notifications.notify(customerId, entry.id, 'joined',
    `You joined the queue. Your number is ${queueNumber}.`);
  await recalculate(queueId);
  const [fresh] = await enrichedEntries((e) => e.id === entry.id);
  return fresh;
}

async function setStatus(entry, status, extra = {}) {
  const patch = { status, ...extra };
  if (status === 'arrived' && !entry.arrival_time) patch.arrival_time = new Date().toISOString();
  const updated = await store.update('queue_entries', entry.id, patch);
  const messages = {
    arrived: 'Your arrival was confirmed.',
    late: 'You were marked as late. Please check in with reception.',
    no_show: 'You were marked as no-show for this queue.',
    cancelled: 'Your queue entry was cancelled.',
    called: `It is your turn (${entry.queue_number}). Please go to the service point.`,
    serving: 'Your service has started.',
    completed: 'Your service is completed. Thank you!',
  };
  if (messages[status]) {
    await notifications.notify(entry.customer_id, entry.id,
      status === 'cancelled' ? 'cancelled' : 'status', messages[status]);
  }
  await recalculate(entry.queue_id);
  return updated;
}

module.exports = {
  maps, providerName, enrichedQueues, enrichedEntries,
  servingOrder, expireCalledEntries, recalculate, joinQueue, setStatus,
};
