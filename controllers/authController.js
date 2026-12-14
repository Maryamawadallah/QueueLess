// Authentication Module endpoints.
const authService = require('../services/authService');
const store = require('../services/store');
const { requireFields } = require('../utils/helpers');

async function register(req, res, next) {
  try {
    requireFields(req.body, ['full_name', 'email', 'phone', 'password']);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(req.body.email).trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    if (req.body.password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const result = await authService.register(req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
}

async function login(req, res, next) {
  try {
    requireFields(req.body, ['email', 'password']);
    res.json(await authService.login(req.body));
  } catch (err) { next(err); }
}

function me(req, res) {
  res.json({ profile: req.user, mode: store.mode });
}

// Profile update: name/phone only. Role can never be changed here.
async function updateMe(req, res, next) {
  try {
    const patch = {};
    if (req.body.full_name) patch.full_name = req.body.full_name;
    if (req.body.phone) patch.phone = req.body.phone;
    const profile = await store.update('profiles', req.user.id, patch);
    res.json({ profile: store.stripPrivate(profile) });
  } catch (err) { next(err); }
}

module.exports = { register, login, me, updateMe };
