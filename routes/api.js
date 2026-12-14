// All API routes. Role checks happen here on the server for every module.
const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const auth = require('../controllers/authController');
const pub = require('../controllers/publicController');
const customer = require('../controllers/customerController');
const receptionist = require('../controllers/receptionistController');
const provider = require('../controllers/providerController');
const admin = require('../controllers/adminController');
const store = require('../services/store');

const router = express.Router();

router.get('/health', (req, res) => res.json({ status: 'ok', mode: store.mode }));

// Authentication Module
router.post('/auth/register', auth.register);
router.post('/auth/login', auth.login);
router.get('/auth/me', requireAuth, auth.me);
router.put('/auth/me', requireAuth, auth.updateMe);

// Public browsing (login required to join, not to look)
router.get('/services', pub.services);
router.get('/locations', pub.locations);
router.get('/queues', pub.queues);

// Customer Module
router.use('/customer', requireAuth, requireRole('customer'));
router.get('/customer/dashboard', customer.dashboard);
router.post('/customer/join', customer.join);
router.get('/customer/entries', customer.myEntries);
router.post('/customer/entries/:id/arrive', customer.confirmArrival);
router.post('/customer/entries/:id/cancel', customer.cancel);
router.get('/customer/notifications', customer.notifications);
router.patch('/customer/notifications/:id/read', customer.markRead);

// Receptionist Module
router.use('/receptionist', requireAuth, requireRole('receptionist'));
router.get('/receptionist/dashboard', receptionist.dashboard);
router.get('/receptionist/entries', receptionist.entries);
router.post('/receptionist/walk-in', receptionist.addWalkIn);
router.patch('/receptionist/entries/:id/status', receptionist.updateStatus);
router.patch('/receptionist/entries/:id/priority', receptionist.updatePriority);

// Service Provider Module
router.use('/provider', requireAuth, requireRole('provider'));
router.get('/provider/dashboard', provider.dashboard);
router.get('/provider/entries', provider.entries);
router.get('/provider/services', provider.services);
router.post('/provider/services', provider.createService);
router.post('/provider/call-next', provider.callNext);
router.post('/provider/entries/:id/start', provider.startService);
router.post('/provider/entries/:id/complete', provider.completeService);

// Admin Module (+ Reports)
router.use('/admin', requireAuth, requireRole('admin'));
router.get('/admin/dashboard', admin.dashboard);
router.get('/admin/reports', admin.reports);
router.get('/admin/users', admin.listUsers);
router.post('/admin/users', admin.createStaff);
router.patch('/admin/users/:id', admin.updateUser);
for (const [path, ctrl] of [
  ['services', admin.services], ['locations', admin.locations],
  ['providers', admin.providers], ['queues', admin.queuesCrud],
]) {
  router.get(`/admin/${path}`, ctrl.list);
  router.post(`/admin/${path}`, ctrl.create);
  router.patch(`/admin/${path}/:id`, ctrl.update);
  router.delete(`/admin/${path}/:id`, ctrl.remove);
}
router.get('/admin/policy', admin.getPolicy);
router.put('/admin/policy', admin.updatePolicy);
router.get('/admin/history', admin.history);

module.exports = router;
