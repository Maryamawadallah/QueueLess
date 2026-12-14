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
    const { data: existing } = await supabaseAdmin
      .from('service_providers')
      .select('id')
      .eq('display_name', account.full_name)
      .is('profile_id', null)
      .limit(1);
    if (existing && existing.length) {
      await supabaseAdmin.from('service_providers')
        .update({ profile_id: user.id, location_id: locationId, specialization: account.specialization, is_active: true })
        .eq('id', existing[0].id);
    } else {
      await supabaseAdmin.from('service_providers').upsert(
        { profile_id: user.id, location_id: locationId, specialization: account.specialization, display_name: account.full_name, is_active: true },
        { onConflict: 'profile_id' });
    }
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
  const location2 = (await supabaseAdmin.from('locations').select('*').neq('id', location.id).limit(1)).data?.[0] || location;
  const service = await firstRow('services', { name: 'General Consultation', description: 'General medical consultation', average_duration: 15, is_active: true });
  const dentalSvc = (await supabaseAdmin.from('services').select('*').eq('name', 'Dental Checkup').limit(1)).data?.[0]
    || await firstRow('services', { name: 'Dental Checkup', description: 'Routine dental examination and cleaning advice.', average_duration: 20, is_active: true });

  let providerUser = null;
  let customerUser = null;
  for (const account of ACCOUNTS) {
    const user = await ensureAccount(account, location.id);
    if (account.role === 'provider') providerUser = user;
    if (account.role === 'customer') customerUser = user;
  }

  const today = new Date().toISOString().slice(0, 10);

  // Give Dr. Ahmed Samy an open queue for today.
  const { data: providerRow } = await supabaseAdmin
    .from('service_providers').select('*').eq('profile_id', providerUser.id).single();
  const { data: q1, error } = await supabaseAdmin.from('queues').upsert(
    { service_id: service.id, provider_id: providerRow.id, location_id: location.id, queue_date: today, status: 'open' },
    { onConflict: 'service_id,provider_id,queue_date' }).select().single();
  if (error) throw error;

  // Ensure a second General Consultation provider + queue exists so service->provider filtering can be tested.
  let { data: secondProv } = await supabaseAdmin
    .from('service_providers').select('*').eq('display_name', 'Dr. Tarek Mansour').limit(1).maybeSingle();
  if (!secondProv) {
    const { data: created } = await supabaseAdmin.from('service_providers').insert({
      location_id: location2.id, specialization: 'General Medicine', display_name: 'Dr. Tarek Mansour', is_active: true,
    }).select().single();
    secondProv = created;
  }
  await supabaseAdmin.from('queues').upsert(
    { service_id: service.id, provider_id: secondProv.id, location_id: location2.id, queue_date: today, status: 'open' },
    { onConflict: 'service_id,provider_id,queue_date' });

  // Ensure Dental Checkup provider + queue exists for no-show / rejoin testing.
  let { data: dentalProv } = await supabaseAdmin
    .from('service_providers').select('*').eq('display_name', 'Dr. Laila Hassan').limit(1).maybeSingle();
  if (!dentalProv) {
    const { data: created } = await supabaseAdmin.from('service_providers').insert({
      location_id: location2.id, specialization: 'Dentistry', display_name: 'Dr. Laila Hassan', is_active: true,
    }).select().single();
    dentalProv = created;
  }
  const { data: qDental } = await supabaseAdmin.from('queues').upsert(
    { service_id: dentalSvc.id, provider_id: dentalProv.id, location_id: location2.id, queue_date: today, status: 'open' },
    { onConflict: 'service_id,provider_id,queue_date' }).select().single();

  // Seed sample arrived walk-in in Dr. Ahmed Samy's queue if empty.
  const { data: q1Entries } = await supabaseAdmin.from('queue_entries').select('id').eq('queue_id', q1.id).limit(1);
  if (!q1Entries?.length) {
    let { data: walkIn } = await supabaseAdmin
      .from('customers').select('*').eq('is_walk_in', true).limit(1).maybeSingle();
    if (!walkIn) {
      const { data: created } = await supabaseAdmin
        .from('customers').insert({ full_name: 'Nour Adel', phone: '01000000009', is_walk_in: true }).select().single();
      walkIn = created;
    }
    await supabaseAdmin.from('queue_entries').insert({
      queue_id: q1.id, customer_id: walkIn.id, queue_number: 'Q-001', position: 1, status: 'arrived',
      priority_level: 0, joined_at: new Date(Date.now() - 25 * 60000).toISOString(),
      arrival_time: new Date(Date.now() - 5 * 60000).toISOString(),
    });
  }

  // Seed sample no_show history entry + unread notification for Demo Customer if not already present.
  const { data: custRow } = await supabaseAdmin
    .from('customers').select('id').eq('profile_id', customerUser.id).single();
  const { data: custDentalEntries } = await supabaseAdmin
    .from('queue_entries').select('id').eq('queue_id', qDental.id).eq('customer_id', custRow.id).limit(1);
  if (!custDentalEntries?.length) {
    const { data: existingDental } = await supabaseAdmin
      .from('queue_entries').select('id').eq('queue_id', qDental.id);
    const nextNum = `Q-${String((existingDental?.length || 0) + 1).padStart(3, '0')}`;
    const { data: noShowEntry } = await supabaseAdmin.from('queue_entries').insert({
      queue_id: qDental.id, customer_id: custRow.id, queue_number: nextNum, position: 0, status: 'no_show',
      priority_level: 0, joined_at: new Date(Date.now() - 45 * 60000).toISOString(),
      called_at: new Date(Date.now() - 20 * 60000).toISOString(),
    }).select().single();
    if (noShowEntry) {
      await supabaseAdmin.from('notifications').insert({
        customer_id: custRow.id, queue_entry_id: noShowEntry.id, type: 'status', is_read: false,
        message: 'You were marked as no-show because you did not arrive in time. You can rejoin the queue from your history if it is still open.',
      });
    }
  }

  console.log('\nAll accounts are ready. Log in with:');
  for (const a of ACCOUNTS) console.log(`  ${a.role.padEnd(12)} ${a.email}  /  ${a.password}`);
}

main().catch((err) => { console.error('Setup failed:', err.message); process.exit(1); });
