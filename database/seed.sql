-- QueueLess sample data. Run AFTER schema.sql.
-- Fixed UUIDs make the seed safe to re-run (on conflict do nothing).
-- Queues are created for CURRENT_DATE; re-run this file on demo day
-- (or create queues from the Admin dashboard) to refresh the date.

insert into public.locations (id, name, address, description) values
  ('11111111-1111-1111-1111-111111111111', 'City Clinic – Nasr City', '12 Mostafa El-Nahas St, Cairo', 'Main clinic branch'),
  ('22222222-2222-2222-2222-222222222222', 'Smile Dental Center', '5 Tahrir St, Giza', 'Dental services branch')
on conflict (id) do nothing;

insert into public.services (id, name, description, average_duration) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'General Consultation', 'See a general practitioner for diagnosis and treatment.', 15),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Dental Checkup', 'Routine dental examination and cleaning advice.', 20),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Customer Support', 'Account help, billing questions and service requests.', 10)
on conflict (id) do nothing;

-- Sample providers (display records). When an admin creates a real
-- provider account, link it by setting profile_id, or create queues
-- for that provider from the Admin dashboard.
insert into public.service_providers (id, location_id, specialization, display_name) values
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', 'General Medicine', 'Dr. Ahmed Samy'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '22222222-2222-2222-2222-222222222222', 'Dentistry', 'Dr. Laila Hassan'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', '11111111-1111-1111-1111-111111111111', 'Customer Support', 'Karim Nasser'),
  ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'General Medicine', 'Dr. Tarek Mansour')
on conflict (id) do nothing;

insert into public.queues (service_id, provider_id, location_id, queue_date, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', current_date, 'open'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '22222222-2222-2222-2222-222222222222', current_date, 'open'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'ffffffff-ffff-ffff-ffff-ffffffffffff', '11111111-1111-1111-1111-111111111111', current_date, 'open'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', current_date, 'open')
on conflict (service_id, provider_id, queue_date) do nothing;

insert into public.queue_policies (grace_period, priority_rules, no_show_rules)
select 10,
       'Urgent (2) before Priority (1) before Normal (0); same level follows joining time.',
       'Mark no-show after the grace period passes with no arrival.'
where not exists (select 1 from public.queue_policies);

-- Sample walk-in customer & test entries so provider/customer flows can be tested immediately.
insert into public.customers (id, full_name, phone, is_walk_in) values
  ('55555555-5555-5555-5555-555555555555', 'Nour Adel', '01000000009', true)
on conflict (id) do nothing;

do $$
declare
  v_q1 uuid;
  v_q2 uuid;
  v_q4 uuid;
  v_cust uuid;
  v_no_show_id uuid;
  v_q2_num text;
begin
  -- Prefer the queue owned by provider@queueless.com if already created by setup-accounts.
  select q.id into v_q1
  from public.queues q
  join public.service_providers sp on sp.id = q.provider_id
  left join public.profiles p on p.id = sp.profile_id
  where q.queue_date = current_date
    and (p.email = 'provider@queueless.com' or sp.id = 'dddddddd-dddd-dddd-dddd-dddddddddddd')
  order by (p.email = 'provider@queueless.com') desc nulls last
  limit 1;

  select id into v_q2 from public.queues
    where service_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      and provider_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
      and queue_date = current_date limit 1;
  select id into v_q4 from public.queues
    where service_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      and provider_id = '44444444-4444-4444-4444-444444444444'
      and queue_date = current_date limit 1;

  if v_q1 is not null and not exists (select 1 from public.queue_entries where queue_id = v_q1) then
    insert into public.queue_entries (queue_id, customer_id, queue_number, position, status, priority_level, joined_at, arrival_time)
    values (v_q1, '55555555-5555-5555-5555-555555555555', 'Q-001', 1, 'arrived', 0, now() - interval '25 minutes', now() - interval '5 minutes');
  end if;

  if v_q4 is not null and not exists (select 1 from public.queue_entries where queue_id = v_q4) then
    insert into public.queue_entries (queue_id, customer_id, queue_number, position, status, priority_level, joined_at)
    values (v_q4, '55555555-5555-5555-5555-555555555555', 'Q-001', 1, 'waiting', 0, now() - interval '10 minutes');
  end if;

  select c.id into v_cust
  from public.customers c
  join public.profiles p on p.id = c.profile_id
  where p.email = 'customer@queueless.com' limit 1;

  if v_cust is not null and v_q2 is not null and not exists (
    select 1 from public.queue_entries where queue_id = v_q2 and customer_id = v_cust
  ) then
    v_q2_num := 'Q-' || lpad(((select count(*) from public.queue_entries where queue_id = v_q2) + 1)::text, 3, '0');
    insert into public.queue_entries (queue_id, customer_id, queue_number, position, status, priority_level, joined_at, called_at)
    values (v_q2, v_cust, v_q2_num, 0, 'no_show', 0, now() - interval '45 minutes', now() - interval '20 minutes')
    returning id into v_no_show_id;

    insert into public.notifications (customer_id, queue_entry_id, type, message, is_read)
    values (v_cust, v_no_show_id, 'status',
            'You were marked as no-show because you did not arrive in time. You can rejoin the queue from your history if it is still open.',
            false);
  end if;
end $$;
