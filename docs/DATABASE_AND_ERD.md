# Database Specification — ERD Mapping

The implemented Supabase PostgreSQL schema (`database/schema.sql`) follows the
project ERD. The table below maps every ERD entity to the implemented table.

| ERD entity | Implemented table | Notes |
|---|---|---|
| USER | `profiles` (+ Supabase Auth `auth.users`) | `id` (PK, FK to auth user), `full_name`, `email` (unique), `phone`, `role`. Passwords are hashed and stored by Supabase Auth, never in `profiles` — this replaces the ERD `password_hash` attribute with the secure Supabase approach. |
| ADMIN | `admins` | `id` PK, `profile_id` unique FK → `profiles.id` (1:1). |
| RECEPTIONIST | `receptionists` | `id` PK, `profile_id` unique FK (1:1), plus `location_id` FK so a receptionist manages only their location. |
| CUSTOMER | `customers` | `id` PK, `profile_id` unique FK (1:1), plus `full_name`/`phone`/`is_walk_in` so reception can add walk-in customers without accounts. |
| SERVICE_PROVIDER | `service_providers` | `id` PK, `profile_id` unique FK (1:1), `specialization`, plus `location_id` and `display_name`. |
| SERVICE | `services` | `id` PK, `name`, `description`, `average_duration`, `is_active`. |
| QUEUE | `queues` | `id` PK, `queue_date`, `status`, FKs `service_id`, `provider_id`, plus `location_id`. Unique per (service, provider, date). |
| QUEUE_ENTRY | `queue_entries` | `id` PK, FKs `queue_id`/`customer_id`, `joined_at`, `arrival_time`, `position`, `estimated_waiting_time`, `status`, `priority_level`, `service_start_time`, `service_end_time`, plus `queue_number` (unique per queue), `called_at`, `service_duration`. A partial unique index prevents duplicate active entries. |
| NOTIFICATION | `notifications` | `id` PK, FK `queue_entry_id`, `message`, `created_at` (= sent_time), `type`, `is_read` (= status), plus `customer_id` FK for direct inbox queries. |

## Additions beyond the original ERD (updated ERD)

These support requirements already in the SRS/use-case diagram (admin manages
locations and queue policies), so they should be added to the updated ERD:

- `locations` — `id`, `name`, `address`, `description`, `is_active`.
  Referenced by `queues.location_id`, `receptionists.location_id`,
  `service_providers.location_id`.
- `queue_policies` — `id`, `grace_period`, `priority_rules`, `no_show_rules`,
  `updated_at`.

## Relationships

- One profile has exactly one role record (customer / receptionist /
  provider / admin): 1:1.
- One service has many queues; one provider has many queues; one location
  has many queues: 1:N.
- One queue has many queue entries; one customer has many queue entries: 1:N.
- One queue entry has many notifications: 1:N.

Security: Row Level Security is enabled on every table. Customers access only
their own entries/notifications, receptionists only their location, providers
only their assigned queues, and only admins manage administrative data.
