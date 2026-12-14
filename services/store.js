// Data-access layer.
//
// Two modes, same interface (list / get / find / insert / update / remove):
//  1. Supabase mode  – when SUPABASE_URL + keys are set in .env, every call
//     goes to Supabase PostgreSQL through the server-side client.
//  2. Demo mode      – no .env values: an in-memory copy of the sample data
//     so the project runs immediately for a classroom demo. Data resets on
//     restart. This is NOT a replacement for the real database.
const crypto = require('crypto');
const { isSupabaseConfigured, supabaseAdmin } = require('../config/supabase');

const TABLES_WITH_CREATED_AT = new Set(['profiles', 'notifications']);
const today = () => new Date().toISOString().slice(0, 10);
const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

// Demo passwords are stored only as scrypt hashes, never in plain text.
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}
function verifyPassword(password, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(
    Buffer.from(hash, 'hex'),
    crypto.scryptSync(password, salt, 64)
  );
}

function seedDemo() {
  const pw = hashPassword('demo1234');
  const profile = (id, full_name, email, role) => ({
    id, full_name, email, phone: '01000000000', role, is_active: true,
    created_at: minutesAgo(60 * 24), _passwordHash: pw,
  });
  return {
    profiles: [
      profile('u-admin', 'Sara Admin', 'admin@queueless.demo', 'admin'),
      profile('u-reception', 'Mona Reception', 'reception@queueless.demo', 'receptionist'),
      profile('u-provider', 'Dr. Ahmed Samy', 'provider@queueless.demo', 'provider'),
      profile('u-customer', 'Omar Khaled', 'customer@queueless.demo', 'customer'),
      profile('u-customer2', 'Nour Adel', 'nour@queueless.demo', 'customer'),
    ],
    customers: [
      { id: 'c-1', profile_id: 'u-customer', full_name: 'Omar Khaled', phone: '01000000000', is_walk_in: false },
      { id: 'c-2', profile_id: 'u-customer2', full_name: 'Nour Adel', phone: '01000000001', is_walk_in: false },
    ],
    admins: [{ id: 'a-1', profile_id: 'u-admin' }],
    receptionists: [{ id: 'r-1', profile_id: 'u-reception', location_id: 'loc-1' }],
    service_providers: [
      { id: 'p-1', profile_id: 'u-provider', location_id: 'loc-1', specialization: 'General Medicine', display_name: 'Dr. Ahmed Samy', is_active: true },
      { id: 'p-2', profile_id: null, location_id: 'loc-2', specialization: 'Dentistry', display_name: 'Dr. Laila Hassan', is_active: true },
      { id: 'p-3', profile_id: null, location_id: 'loc-1', specialization: 'Customer Support', display_name: 'Karim Nasser', is_active: true },
      { id: 'p-4', profile_id: null, location_id: 'loc-2', specialization: 'General Medicine', display_name: 'Dr. Tarek Mansour', is_active: true },
    ],
    locations: [
      { id: 'loc-1', name: 'City Clinic – Nasr City', address: '12 Mostafa El-Nahas St, Cairo', description: 'Main clinic branch', is_active: true },
      { id: 'loc-2', name: 'Smile Dental Center', address: '5 Tahrir St, Giza', description: 'Dental services branch', is_active: true },
    ],
    services: [
      { id: 's-1', name: 'General Consultation', description: 'See a general practitioner for diagnosis and treatment.', average_duration: 15, is_active: true },
      { id: 's-2', name: 'Dental Checkup', description: 'Routine dental examination and cleaning advice.', average_duration: 20, is_active: true },
      { id: 's-3', name: 'Customer Support', description: 'Account help, billing questions and service requests.', average_duration: 10, is_active: true },
    ],
    queues: [
      { id: 'q-1', service_id: 's-1', provider_id: 'p-1', location_id: 'loc-1', queue_date: today(), status: 'open' },
      { id: 'q-2', service_id: 's-2', provider_id: 'p-2', location_id: 'loc-2', queue_date: today(), status: 'open' },
      { id: 'q-3', service_id: 's-3', provider_id: 'p-3', location_id: 'loc-1', queue_date: today(), status: 'open' },
      { id: 'q-4', service_id: 's-1', provider_id: 'p-4', location_id: 'loc-2', queue_date: today(), status: 'open' },
    ],
    queue_entries: [
      { id: 'e-1', queue_id: 'q-1', customer_id: 'c-2', queue_number: 'Q-001', position: 1, status: 'arrived', priority_level: 0, joined_at: minutesAgo(25), arrival_time: minutesAgo(5), called_at: null, service_start_time: null, service_end_time: null, service_duration: null, estimated_waiting_time: 0 },
      { id: 'e-2', queue_id: 'q-2', customer_id: 'c-1', queue_number: 'Q-001', position: 0, status: 'no_show', priority_level: 0, joined_at: minutesAgo(45), arrival_time: null, called_at: minutesAgo(20), service_start_time: null, service_end_time: null, service_duration: null, estimated_waiting_time: 0 },
      { id: 'e-3', queue_id: 'q-4', customer_id: 'c-2', queue_number: 'Q-001', position: 1, status: 'waiting', priority_level: 0, joined_at: minutesAgo(10), arrival_time: null, called_at: null, service_start_time: null, service_end_time: null, service_duration: null, estimated_waiting_time: 0 },
    ],
    notifications: [
      { id: 'n-1', customer_id: 'c-1', queue_entry_id: 'e-2', type: 'status', message: 'You were marked as no-show because you did not arrive in time. You can rejoin the queue from your history if it is still open.', is_read: false, created_at: minutesAgo(10) },
    ],
    queue_policies: [
      { id: 'pol-1', grace_period: 10, priority_rules: 'Urgent (2) before Priority (1) before Normal (0); same level follows joining time.', no_show_rules: 'Mark no-show after the grace period passes with no arrival.', updated_at: minutesAgo(60) },
    ],
  };
}

const demoDb = isSupabaseConfigured ? null : seedDemo();

function stripPrivate(row) {
  if (!row) return row;
  const { _passwordHash, ...rest } = row;
  return rest;
}

async function list(table, filters = {}) {
  if (!isSupabaseConfigured) {
    return demoDb[table]
      .filter((row) => Object.entries(filters).every(([k, v]) => row[k] === v))
      .map((row) => ({ ...row }));
  }
  let query = supabaseAdmin.from(table).select('*');
  for (const [k, v] of Object.entries(filters)) query = query.eq(k, v);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

async function get(table, id) {
  const rows = await list(table, { id });
  return rows[0] || null;
}

async function find(table, filters) {
  const rows = await list(table, filters);
  return rows[0] || null;
}

async function insert(table, row) {
  const record = { id: crypto.randomUUID(), ...row };
  if (TABLES_WITH_CREATED_AT.has(table) && !record.created_at) {
    record.created_at = new Date().toISOString();
  }
  if (!isSupabaseConfigured) {
    demoDb[table].push(record);
    return { ...record };
  }
  const { data, error } = await supabaseAdmin.from(table).insert(record).select().single();
  if (error) throw new Error(error.message);
  return data;
}

async function update(table, id, patch) {
  if (!isSupabaseConfigured) {
    const row = demoDb[table].find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return { ...row };
  }
  const { data, error } = await supabaseAdmin.from(table).update(patch).eq('id', id).select().single();
  if (error) throw new Error(error.message);
  return data;
}

async function remove(table, id) {
  if (!isSupabaseConfigured) {
    demoDb[table] = demoDb[table].filter((r) => r.id !== id);
    return true;
  }
  const { error } = await supabaseAdmin.from(table).delete().eq('id', id);
  if (error) throw new Error(error.message);
  return true;
}

module.exports = {
  mode: isSupabaseConfigured ? 'supabase' : 'demo',
  list, get, find, insert, update, remove,
  hashPassword, verifyPassword, stripPrivate,
  demoDb, // only used by authService in demo mode
};
