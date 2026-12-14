// Creates the four ready-to-use QueueLess accounts in Supabase Auth:
// admin, customer, receptionist, and service provider.
// Safe to run more than once: existing accounts get their password/role reset
// to the values below. Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.
require('dotenv').config();
const { isSupabaseConfigured, supabaseAdmin } = require('../config/supabase');

const ACCOUNTS = [
  { role: 'admin', full_name: 'QueueLess Admin', email: 'admin@queueless.com', password: 'Admin1234', phone: '01000000001' },
  { role: 'customer', full_name: 'Demo Customer', email: 'customer@queueless.com', password: 'Customer1234', phone: '01000000002' },
  { role: 'receptionist', full_name: 'Sara Reception', email: 'receptionist@queueless.com', password: 'Reception1234', phone: '01000000003' },
  { role: 'provider', full_name: 'Dr. Ahmed Samy', email: 'provider@queueless.com', password: 'Provider1234', phone: '01000000004', specialization: 'General Medicine' },
];

async function firstRow(table, insert) {
  const { data } = await supabaseAdmin.from(table).select('*').limit(1);
  if (data && data.length) return data[0];
  const { data: created, error } = await supabaseAdmin.from(table).insert(insert).select().single();
  if (error) throw error;
  return created;
}

async function ensureAccount(account, locationId) {
  const appMeta = { role: account.role, location_id: locationId || '', specialization: account.specialization || '' };
  const userMeta = { full_name: account.full_name, phone: account.phone };

  // Find existing auth user by email.
  let user = null;
  for (let page = 1; page <= 10 && !user; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    user = data.users.find((u) => u.email === account.email) || null;
    if (data.users.length < 200) break;
  }

  if (!user) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      app_metadata: appMeta,
      user_metadata: userMeta,
    });
    if (error) throw error;
    user = data.user;
    console.log(`Created ${account.role}: ${account.email}`);
  } else {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: account.password,
      email_confirm: true,
      app_metadata: appMeta,
      user_metadata: userMeta,
    });
    if (error) throw error;
    console.log(`Updated ${account.role}: ${account.email}`);
  }

  // Make sure profile + role row match (covers accounts created before this script).
  await supabaseAdmin.from('profiles').upsert({
    id: user.id, full_name: account.full_name, email: account.email, phone: account.phone, role: account.role, is_active: true,
  });
  if (account.role === 'admin') {
    await supabaseAdmin.from('admins').upsert({ profile_id: user.id }, { onConflict: 'profile_id' });
  } else if (account.role === 'customer') {
    await supabaseAdmin.from('customers').upsert(
      { profile_id: user.id, full_name: account.full_name, phone: account.phone }, { onConflict: 'profile_id' });
  } else if (account.role === 'receptionist') {
    await supabaseAdmin.from('receptionists').upsert(
      { profile_id: user.id, location_id: locationId }, { onConflict: 'profile_id' });
  } else if (account.role === 'provider') {
    await supabaseAdmin.from('service_providers').upsert(
      { profile_id: user.id, location_id: locationId, specialization: account.specialization, display_name: account.full_name, is_active: true },
      { onConflict: 'profile_id' });
  }
  return user;
}

async function main() {
  if (!isSupabaseConfigured) {
    console.log('Supabase is not configured (.env missing keys).');
    console.log('Demo mode accounts (no setup needed), password demo1234:');
    console.log('  admin@queueless.demo / customer@queueless.demo / reception@queueless.demo / provider@queueless.demo');
    return;
  }

  const location = await firstRow('locations', { name: 'City Clinic – Nasr City', address: 'Nasr City, Cairo', is_active: true });
  const service = await firstRow('services', { name: 'General Consultation', description: 'General medical consultation', average_duration: 15, is_active: true });

  let providerUser = null;
  for (const account of ACCOUNTS) {
    const user = await ensureAccount(account, location.id);
    if (account.role === 'provider') providerUser = user;
  }

  // Give the provider an open queue for today so the dashboard is not empty.
  const { data: providerRow } = await supabaseAdmin
    .from('service_providers').select('*').eq('profile_id', providerUser.id).single();
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabaseAdmin.from('queues').upsert(
    { service_id: service.id, provider_id: providerRow.id, location_id: location.id, queue_date: today, status: 'open' },
    { onConflict: 'service_id,provider_id,queue_date' });
  if (error) throw error;

  console.log('\nAll accounts are ready. Log in with:');
  for (const a of ACCOUNTS) console.log(`  ${a.role.padEnd(12)} ${a.email}  /  ${a.password}`);
}

main().catch((err) => { console.error('Setup failed:', err.message); process.exit(1); });
