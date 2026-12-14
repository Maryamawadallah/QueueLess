-- ============================================================
-- QueueLess – Smart Queue Management System
-- Supabase PostgreSQL schema. Run this in Supabase SQL Editor,
-- then run seed.sql. Passwords are managed by Supabase Auth
-- (auth.users) and are NEVER stored in these tables.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null,
  email      text not null unique,
  phone      text,
  role       text not null default 'customer'
             check (role in ('customer','receptionist','provider','admin')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.locations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  address     text not null,
  description text,
  is_active   boolean not null default true
);

create table if not exists public.services (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  description      text,
  average_duration integer not null default 15 check (average_duration > 0), -- minutes
  is_active        boolean not null default true
);

create table if not exists public.customers (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete cascade,
  full_name  text,               -- filled for walk-in customers (no account)
  phone      text,
  is_walk_in boolean not null default false
);

create table if not exists public.admins (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade
);

create table if not exists public.receptionists (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null unique references public.profiles(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null
);

create table if not exists public.service_providers (
  id             uuid primary key default gen_random_uuid(),
  profile_id     uuid unique references public.profiles(id) on delete set null,
  location_id    uuid references public.locations(id) on delete set null,
  specialization text,
  display_name   text,           -- shown in the UI (also for seeded providers)
  is_active      boolean not null default true
);

create table if not exists public.queues (
  id          uuid primary key default gen_random_uuid(),
  service_id  uuid not null references public.services(id),
  provider_id uuid not null references public.service_providers(id),
  location_id uuid not null references public.locations(id),
  queue_date  date not null default current_date,
  status      text not null default 'open' check (status in ('open','paused','closed')),
  unique (service_id, provider_id, queue_date)
);

create table if not exists public.queue_entries (
  id                     uuid primary key default gen_random_uuid(),
  queue_id               uuid not null references public.queues(id) on delete cascade,
  customer_id            uuid not null references public.customers(id) on delete cascade,
  queue_number           text not null,
  position               integer not null default 0,
  status                 text not null default 'waiting'
                         check (status in ('waiting','arrived','late','called',
                                           'serving','completed','cancelled','no_show')),
  priority_level         integer not null default 0 check (priority_level in (0,1,2)),
  joined_at              timestamptz not null default now(),
  arrival_time           timestamptz,
  called_at              timestamptz,
  service_start_time     timestamptz,
  service_end_time       timestamptz,
  service_duration       integer,  -- minutes, set on completion
  estimated_waiting_time integer not null default 0, -- minutes
  unique (queue_id, queue_number)
);

-- A customer cannot have two ACTIVE entries in the same queue.
create unique index if not exists one_active_entry_per_customer
  on public.queue_entries (queue_id, customer_id)
  where status in ('waiting','arrived','late','called','serving');

create table if not exists public.notifications (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references public.customers(id) on delete cascade,
  queue_entry_id uuid references public.queue_entries(id) on delete cascade,
  type           text not null default 'status',
  message        text not null,
  is_read        boolean not null default false,
  created_at     timestamptz not null default now()
);

create table if not exists public.queue_policies (
  id             uuid primary key default gen_random_uuid(),
  grace_period   integer not null default 10, -- minutes
  priority_rules text,
  no_show_rules  text,
  updated_at     timestamptz not null default now()
);

-- ---------- Indexes ----------
create index if not exists idx_entries_queue_status on public.queue_entries(queue_id, status);
create index if not exists idx_entries_customer     on public.queue_entries(customer_id);
create index if not exists idx_notifications_cust   on public.notifications(customer_id, is_read);
create index if not exists idx_queues_date_status   on public.queues(queue_date, status);
create index if not exists idx_profiles_role        on public.profiles(role);

-- ---------- Helper functions for RLS ----------
-- security definer avoids infinite recursion when policies read profiles.
create or replace function public.current_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.current_role() = 'admin', false) $$;

create or replace function public.my_customer_id() returns uuid
language sql stable security definer set search_path = public as
$$ select id from public.customers where profile_id = auth.uid() $$;

create or replace function public.my_provider_id() returns uuid
language sql stable security definer set search_path = public as
$$ select id from public.service_providers where profile_id = auth.uid() $$;

create or replace function public.my_receptionist_location() returns uuid
language sql stable security definer set search_path = public as
$$ select location_id from public.receptionists where profile_id = auth.uid() $$;

-- ---------- New-user trigger ----------
-- Public sign-up always becomes a Customer. Staff roles come only from
-- app_metadata, which only the service-role key (admin API) can set,
-- so users cannot promote themselves to admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_app_meta_data->>'role', 'customer');
begin
  if v_role not in ('customer','receptionist','provider','admin') then
    v_role := 'customer';
  end if;
  insert into public.profiles (id, full_name, email, phone, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', 'QueueLess User'),
          new.email,
          new.raw_user_meta_data->>'phone',
          v_role)
  on conflict (id) do nothing;

  if v_role = 'customer' then
    insert into public.customers (profile_id, full_name, phone)
    values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone')
    on conflict (profile_id) do nothing;
  elsif v_role = 'admin' then
    insert into public.admins (profile_id) values (new.id) on conflict do nothing;
  elsif v_role = 'receptionist' then
    insert into public.receptionists (profile_id, location_id)
    values (new.id, nullif(new.raw_app_meta_data->>'location_id','')::uuid)
    on conflict (profile_id) do nothing;
  elsif v_role = 'provider' then
    insert into public.service_providers (profile_id, location_id, specialization, display_name)
    values (new.id,
            nullif(new.raw_app_meta_data->>'location_id','')::uuid,
            coalesce(new.raw_app_meta_data->>'specialization','General'),
            new.raw_user_meta_data->>'full_name')
    on conflict (profile_id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row Level Security ----------
alter table public.profiles          enable row level security;
alter table public.customers         enable row level security;
alter table public.admins            enable row level security;
alter table public.receptionists     enable row level security;
alter table public.service_providers enable row level security;
alter table public.locations         enable row level security;
alter table public.services          enable row level security;
alter table public.queues            enable row level security;
alter table public.queue_entries     enable row level security;
alter table public.notifications     enable row level security;
alter table public.queue_policies    enable row level security;

-- Profiles: see/edit your own (role cannot change), admin sees all.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin() or public.current_role() in ('receptionist','provider'));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.current_role());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all
  using (public.is_admin()) with check (public.is_admin());

-- Role tables: own row or admin.
drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers for select
  using (profile_id = auth.uid() or public.current_role() in ('receptionist','provider','admin'));
drop policy if exists customers_write on public.customers;
create policy customers_write on public.customers for all
  using (public.current_role() in ('receptionist','admin'))
  with check (public.current_role() in ('receptionist','admin'));

drop policy if exists admins_all on public.admins;
create policy admins_all on public.admins for all
  using (profile_id = auth.uid() or public.is_admin())
  with check (public.is_admin());

drop policy if exists receptionists_select on public.receptionists;
create policy receptionists_select on public.receptionists for select
  using (profile_id = auth.uid() or public.is_admin());
drop policy if exists receptionists_admin on public.receptionists;
create policy receptionists_admin on public.receptionists for all
  using (public.is_admin()) with check (public.is_admin());

-- Providers / services / locations: public read (browsing), admin write.
drop policy if exists providers_select on public.service_providers;
create policy providers_select on public.service_providers for select using (true);
drop policy if exists providers_admin on public.service_providers;
create policy providers_admin on public.service_providers for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists services_select on public.services;
create policy services_select on public.services for select using (true);
drop policy if exists services_admin on public.services;
create policy services_admin on public.services for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists services_provider_insert on public.services;
create policy services_provider_insert on public.services for insert
  with check (public.current_role() in ('provider','admin'));

drop policy if exists locations_select on public.locations;
create policy locations_select on public.locations for select using (true);
drop policy if exists locations_admin on public.locations;
create policy locations_admin on public.locations for all
  using (public.is_admin()) with check (public.is_admin());

-- Queues: everyone logged in can view; admin manages; provider/receptionist
-- can update queues in their scope.
drop policy if exists queues_select on public.queues;
create policy queues_select on public.queues for select using (auth.uid() is not null);
drop policy if exists queues_write on public.queues;
create policy queues_write on public.queues for all
  using (public.is_admin()
         or provider_id = public.my_provider_id()
         or location_id = public.my_receptionist_location())
  with check (public.is_admin()
         or provider_id = public.my_provider_id()
         or location_id = public.my_receptionist_location());

-- Queue entries: customer own; receptionist own location; provider own
-- queues; admin all.
drop policy if exists entries_select on public.queue_entries;
create policy entries_select on public.queue_entries for select using (
  customer_id = public.my_customer_id() or public.is_admin()
  or queue_id in (select id from public.queues
                  where provider_id = public.my_provider_id()
                     or location_id = public.my_receptionist_location()));
drop policy if exists entries_insert on public.queue_entries;
create policy entries_insert on public.queue_entries for insert with check (
  customer_id = public.my_customer_id()
  or public.current_role() in ('receptionist','admin'));
drop policy if exists entries_update on public.queue_entries;
create policy entries_update on public.queue_entries for update using (
  customer_id = public.my_customer_id() or public.is_admin()
  or queue_id in (select id from public.queues
                  where provider_id = public.my_provider_id()
                     or location_id = public.my_receptionist_location()));

-- Notifications: customer reads/updates own; staff + admin create.
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select
  using (customer_id = public.my_customer_id() or public.is_admin());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update
  using (customer_id = public.my_customer_id());
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications for insert
  with check (public.current_role() in ('receptionist','provider','admin'));

-- Policies: read for logged-in users, admin writes.
drop policy if exists policies_select on public.queue_policies;
create policy policies_select on public.queue_policies for select
  using (auth.uid() is not null);
drop policy if exists policies_admin on public.queue_policies;
create policy policies_admin on public.queue_policies for all
  using (public.is_admin()) with check (public.is_admin());
