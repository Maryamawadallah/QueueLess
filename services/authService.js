// Authentication Module.
// Supabase mode: Supabase Auth owns credentials (email + password); this
// server only verifies the access token and reads the profile/role.
// Demo mode: local accounts with scrypt-hashed passwords + HMAC tokens.
const crypto = require('crypto');
const store = require('./store');
const { supabaseAnon, supabaseAdmin } = require('../config/supabase');

const ROLE_TABLES = {
  customer: 'customers',
  admin: 'admins',
  receptionist: 'receptionists',
  provider: 'service_providers',
};

// Make sure the role-specific row (customers / receptionists / ...) exists.
async function ensureRoleRow(profile, extra = {}) {
  const table = ROLE_TABLES[profile.role];
  if (!table) return null;
  let row = await store.find(table, { profile_id: profile.id });
  if (!row) {
    const base = { profile_id: profile.id };
    if (table === 'customers') Object.assign(base, { full_name: profile.full_name, phone: profile.phone, is_walk_in: false });
    if (table === 'receptionists') base.location_id = extra.location_id || null;
    if (table === 'service_providers') Object.assign(base, {
      location_id: extra.location_id || null,
      specialization: extra.specialization || 'General',
      display_name: profile.full_name, is_active: true,
    });
    row = await store.insert(table, base);
  }
  return row;
}

// ---- Demo-mode tokens (simple signed token, teaching purposes) ----
const SECRET = process.env.DEMO_TOKEN_SECRET || 'queueless-demo-secret';
function signDemoToken(profileId) {
  const payload = Buffer.from(JSON.stringify({ sub: profileId, exp: Date.now() + 8 * 3600 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyDemoToken(token) {
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return data.exp > Date.now() ? data.sub : null;
}

// Public registration ALWAYS creates a Customer. Role is never taken
// from the request body, so nobody can register themselves as admin.
async function register({ full_name, email, phone, password }) {
  if (store.mode === 'demo') {
    if (await store.find('profiles', { email })) throw httpError(409, 'Email is already registered');
    const profile = await store.insert('profiles', {
      full_name, email, phone, role: 'customer', is_active: true,
      _passwordHash: store.hashPassword(password),
    });
    await ensureRoleRow(profile);
    return { token: signDemoToken(profile.id), profile: store.stripPrivate(profile) };
  }
  const { data, error } = await supabaseAnon.auth.signUp({
    email, password,
    options: { data: { full_name, phone } },
  });
  if (error) throw httpError(400, error.message);
  if (!data.session) {
    // Email confirmation is enabled in Supabase: user must confirm first.
    return { needsConfirmation: true, message: 'Account created. Please confirm your email, then log in.' };
  }
  const profile = await getProfile(data.user.id, { full_name, email, phone });
  return { token: data.session.access_token, profile };
}

async function login({ email, password }) {
  if (store.mode === 'demo') {
    const profile = store.demoDb.profiles.find((p) => p.email === email);
    if (!profile || !store.verifyPassword(password, profile._passwordHash)) {
      throw httpError(401, 'Invalid email or password');
    }
    if (!profile.is_active) throw httpError(403, 'This account has been deactivated');
    return { token: signDemoToken(profile.id), profile: store.stripPrivate(profile) };
  }
  const { data, error } = await supabaseAnon.auth.signInWithPassword({ email, password });
  if (error) throw httpError(401, 'Invalid email or password');
  const profile = await getProfile(data.user.id, { email });
  if (!profile.is_active) throw httpError(403, 'This account has been deactivated');
  return { token: data.session.access_token, profile };
}

// Fetch profile; create it on first login if the DB trigger has not run.
async function getProfile(userId, fallback = {}) {
  let profile = await store.get('profiles', userId);
  if (!profile) {
    profile = await store.insert('profiles', {
      id: userId,
      full_name: fallback.full_name || 'QueueLess User',
      email: fallback.email || '',
      phone: fallback.phone || '',
      role: 'customer', is_active: true,
    });
  }
  await ensureRoleRow(profile);
  return store.stripPrivate(profile);
}

// Verify a bearer token and return the profile (with role).
async function authenticate(token) {
  if (!token) return null;
  if (store.mode === 'demo') {
    const id = verifyDemoToken(token);
    if (!id) return null;
    const profile = await store.get('profiles', id);
    return profile && profile.is_active ? store.stripPrivate(profile) : null;
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return null;
  const profile = await getProfile(data.user.id, { email: data.user.email });
  return profile.is_active ? profile : null;
}

// Admin-only: create a staff account (receptionist / provider / admin).
async function createStaff({ full_name, email, phone, password, role, location_id, specialization }) {
  if (!['admin', 'receptionist', 'provider'].includes(role)) throw httpError(400, 'Invalid staff role');
  if (store.mode === 'demo') {
    if (await store.find('profiles', { email })) throw httpError(409, 'Email is already registered');
    const profile = await store.insert('profiles', {
      full_name, email, phone: phone || '', role, is_active: true,
      _passwordHash: store.hashPassword(password),
    });
    await ensureRoleRow(profile, { location_id, specialization });
    return store.stripPrivate(profile);
  }
  // app_metadata can only be set with the service-role key, so the DB
  // trigger can safely trust the role stored there.
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name, phone: phone || '' },
    app_metadata: { role, location_id: location_id || null, specialization: specialization || null },
  });
  if (error) throw httpError(400, error.message);
  let profile = await store.get('profiles', data.user.id);
  if (!profile) {
    profile = await store.insert('profiles', {
      id: data.user.id, full_name, email, phone: phone || '', role, is_active: true,
    });
  } else if (profile.role !== role) {
    profile = await store.update('profiles', profile.id, { role });
  }
  await ensureRoleRow(profile, { location_id, specialization });
  return store.stripPrivate(profile);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = { register, login, authenticate, createStaff, ensureRoleRow, httpError, ROLE_TABLES };
