// Public browsing: services, locations, providers, available queues.
const store = require('../services/store');
const queueService = require('../services/queueService');

async function services(req, res, next) {
  try { res.json({ services: (await store.list('services')).filter((s) => s.is_active) }); }
  catch (err) { next(err); }
}

async function locations(req, res, next) {
  try { res.json({ locations: (await store.list('locations')).filter((l) => l.is_active) }); }
  catch (err) { next(err); }
}

async function queues(req, res, next) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const list = await queueService.enrichedQueues(
      (q) => q.status === 'open' && q.queue_date >= today);
    res.json({ queues: list });
  } catch (err) { next(err); }
}

module.exports = { services, locations, queues };
