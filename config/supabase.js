// Supabase clients. The service-role client lives ONLY on the server and is
// used after the API has verified the caller's JWT and role. It is never
// sent to the browser.
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

// Accept the bare Project URL; also tolerate the Data API URL that ends
// in /rest/v1 (pasting that one causes "Invalid path specified in
// request URL" on sign-up, because the client appends its own paths).
const url = (process.env.SUPABASE_URL || '')
  .trim()
  .replace(/\/(rest|auth|storage|realtime)\/v1\/?$/, '')
  .replace(/\/$/, '');
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const isSupabaseConfigured = Boolean(url && anonKey && serviceKey);

const supabaseAnon = isSupabaseConfigured ? createClient(url, anonKey) : null;
const supabaseAdmin = isSupabaseConfigured
  ? createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

module.exports = { isSupabaseConfigured, supabaseAnon, supabaseAdmin };
