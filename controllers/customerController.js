// Customer Management Module.
const store = require('../services/store');
const queueService = require('../services/queueService');
const notificationService = require('../services/notificationService');
const { httpError } = require('../services/authService');
const { requireFields, isActive } = require('../utils/helpers');

async function myCustomer(req) {
  const customer = await store.find('customers', { profile_id: req.user.id });
  if (!customer) throw httpError(404, 'Customer record not found');
  return customer;
}

async function gracePeriodMinutes() {
  const policies = await store.list('queue_policies');
  return policies[0]?.grace_period ?? 10;
}

async function dashboard(req, res, next) {
  try {
    const customer = await myCustomer(req);
    const [entries, gracePeriod] = await Promise.all([
      queueService.enrichedEntries((e) => e.customer_id === customer.id),
      gracePeriodMinutes(),
    ]);
    res.json({
      active: entries.filter(isActive),
      historyCount: entries.filter((e) => !isActive(e)).length,
      unread: (await notificationService.listForCustomer(customer.id)).filter((n) => !n.is_read).length,
      gracePeriod,
    });
  } catch (err) { next(err); }
}

async function join(req, res, next) {
  try {
    requireFields(req.body, ['queue_id']);
    const customer = await myCustomer(req);
    const entry = await queueService.joinQueue({ queueId: req.body.queue_id, customerId: customer.id });
    res.status(201).json({ entry });
  } catch (err) { next(err); }
}

async function myEntries(req, res, next) {
  try {
    const customer = await myCustomer(req);
    const [entries, gracePeriod] = await Promise.all([
      queueService.enrichedEntries((e) => e.customer_id === customer.id),
      gracePeriodMinutes(),
    ]);
    res.json({
      active: entries.filter(isActive),
      history: entries.filter((e) => !isActive(e)),
      gracePeriod,
    });
  } catch (err) { next(err); }
}

// Load an entry and prove it belongs to this customer.
async function ownEntry(req) {
  const customer = await myCustomer(req);
  const entry = await store.get('queue_entries', req.params.id);
  if (!entry || entry.customer_id !== customer.id) throw httpError(404, 'Queue entry not found');
  return entry;
}

async function confirmArrival(req, res, next) {
  try {
    const entry = await ownEntry(req);
    if (!['waiting', 'late', 'called'].includes(entry.status)) {
      throw httpError(400, 'Arrival can only be confirmed while waiting');
    }
    await queueService.setStatus(entry, 'arrived');
    res.json({ message: 'Arrival confirmed' });
  } catch (err) { next(err); }
}

async function cancel(req, res, next) {
  try {
    const entry = await ownEntry(req);
    if (!isActive(entry) || entry.status === 'serving') {
      throw httpError(400, 'This entry cannot be cancelled now');
    }
    await queueService.setStatus(entry, 'cancelled');
    res.json({ message: 'Queue entry cancelled' });
  } catch (err) { next(err); }
}

async function notifications(req, res, next) {
  try {
    const customer = await myCustomer(req);
    res.json({ notifications: await notificationService.listForCustomer(customer.id) });
  } catch (err) { next(err); }
}

async function markRead(req, res, next) {
  try {
    const customer = await myCustomer(req);
    const note = await store.get('notifications', req.params.id);
    if (!note || note.customer_id !== customer.id) throw httpError(404, 'Notification not found');
    await store.update('notifications', note.id, { is_read: true });
    res.json({ message: 'Marked as read' });
  } catch (err) { next(err); }
}

module.exports = { dashboard, join, myEntries, confirmArrival, cancel, notifications, markRead };
