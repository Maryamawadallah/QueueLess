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
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', '11111111-1111-1111-1111-111111111111', 'Customer Support', 'Karim Nasser')
on conflict (id) do nothing;

insert into public.queues (service_id, provider_id, location_id, queue_date, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', current_date, 'open'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '22222222-2222-2222-2222-222222222222', current_date, 'open'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'ffffffff-ffff-ffff-ffff-ffffffffffff', '11111111-1111-1111-1111-111111111111', current_date, 'open')
on conflict (service_id, provider_id, queue_date) do nothing;

insert into public.queue_policies (grace_period, priority_rules, no_show_rules)
select 10,
       'Urgent (2) before Priority (1) before Normal (0); same level follows joining time.',
       'Mark no-show after the grace period passes with no arrival.'
where not exists (select 1 from public.queue_policies);
