# QueueLess – Smart Queue Management System

A complete, working web application for clinics, service centers and shops.
Customers join queues remotely, receive a queue number, track their position
and estimated waiting time, confirm arrival, and get in-app notifications.
Receptionists, service providers and administrators each get their own
role-based dashboard.

**Stack:** HTML5 · CSS3 · Bootstrap 5 · Bootstrap Icons · Vanilla JavaScript ·
Node.js · Express.js · Supabase (PostgreSQL + Supabase Auth + Supabase JS client)

---

## 1. Run it immediately (Demo Mode)

No database setup needed for a first look — with no `.env` values the server
runs on in-memory sample data (it resets when the server restarts):

```bash
npm install
npm start
# open http://localhost:3000
```

Demo accounts (password for all: `demo1234`):

| Role | Email |
|---|---|
| Customer | `customer@queueless.demo` |
| Receptionist | `reception@queueless.demo` |
| Service Provider | `provider@queueless.demo` |
| Administrator | `admin@queueless.demo` |

Run the automated end-to-end test (login per role, join queue, duplicate
prevention, walk-in + priority, call/start/complete, notifications, admin,
403 authorization checks):

```bash
npm test
```

## 2. Connect the real database (Supabase)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase dashboard open **SQL Editor**, paste and run
   [`database/schema.sql`](database/schema.sql) (tables, constraints,
   indexes, new-user trigger, Row Level Security policies).
3. Run [`database/seed.sql`](database/seed.sql) (sample locations, services,
   providers, today's queues, queue policy). Re-run it on demo day so the
   sample queues have today's date, or create queues from the Admin dashboard.
4. Copy `.env.example` to `.env` and fill in from **Project Settings → API**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (publishable key)
   - `SUPABASE_SERVICE_ROLE_KEY` — **server only, never in frontend code,
     never committed to Git**
5. `npm start` — the console should now say `(mode: supabase)`.

### Create the first administrator

Public registration always creates a **Customer** (by design — nobody can
register themselves as admin). To create the first admin:

1. Register normally in the app (or add a user in Supabase **Authentication → Users**).
2. In the SQL Editor run, with your email:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
insert into public.admins (profile_id)
  select id from public.profiles where email = 'you@example.com'
  on conflict do nothing;
```

3. Log in again — you now get the Admin dashboard, where you can create
   receptionist/provider accounts (**Manage Users → Add Staff Account**).
   For a provider to see assigned queues, create queues for their provider
   record in **Admin → Queues**.

> Tip: in Supabase **Authentication → Providers → Email** you can disable
> "Confirm email" during development so registration logs in immediately.

## 3. How it works

### Roles
One website, four dashboards. After login the server returns the user's role
from the `profiles` table and the UI shows that role's sidebar. **Every API
route re-checks the token and role on the server** (`middleware/auth.js`),
and Row Level Security in `schema.sql` enforces the same rules in the
database (customers see only their own entries, receptionists only their
location, providers only their assigned queues, users cannot change their
own role).

### Queue logic (`services/queueService.js`)
- Queue numbers are unique per queue: `Q-001`, `Q-002`, …
- Ordering: higher `priority_level` first (2 urgent, 1 priority, 0 normal);
  same priority → earlier `joined_at` first.
- `position` and `estimated_waiting_time` are recalculated after every change:
  **estimated wait = customers ahead × service average duration**.
- A partial unique index in PostgreSQL (plus an API check) prevents duplicate
  active entries for the same customer in the same queue.
- Statuses: `waiting → arrived → called → serving → completed`, plus
  `late`, `cancelled`, `no_show`. History is kept, never deleted.
- Notifications are created on join, when the turn approaches (position ≤ 2),
  on status changes, calling, completion and cancellation.

### Modules
1. **Authentication** – `services/authService.js`, `controllers/authController.js`
2. **Customer Management** – `controllers/customerController.js`
3. **Receptionist Management** – `controllers/receptionistController.js`
4. **Service Provider Management** – `controllers/providerController.js`
5. **Admin Management** – `controllers/adminController.js`
6. **Notifications & Reports** – `services/notificationService.js`, reports in `adminController.js`

### Project structure
```
QueueLess/
├── server.js               Express app entry point
├── package.json
├── .env.example            Copy to .env (never commit .env)
├── config/supabase.js      Supabase clients (service key stays server-side)
├── routes/api.js           All API routes + role checks
├── controllers/            One controller per module
├── middleware/auth.js      Token + role authorization
├── services/               store (data layer), auth, queue logic, notifications
├── utils/helpers.js
├── database/
│   ├── schema.sql          Tables, FKs, indexes, trigger, RLS policies
│   └── seed.sql            Sample locations/services/providers/queues
├── tests/smoke.test.js     End-to-end test (npm test)
└── public/
    ├── index.html          Home page
    ├── dashboard.html      Role dashboards shell (sidebar + views)
    ├── pages/auth/         login.html, register.html
    ├── css/style.css       Navy + teal design system
    └── js/                 api.js, auth.js, dashboard.js, admin.js
```

The four role dashboards are views rendered by `dashboard.js` / `admin.js`
inside `dashboard.html` — this keeps one consistent layout instead of four
copies of the same HTML.

### Database
`profiles` (id → `auth.users`, role, no passwords stored),
`customers`, `admins`, `receptionists` (location), `service_providers`
(location, specialization), `locations`, `services` (average duration),
`queues`, `queue_entries`, `notifications`, `queue_policies`.
Walk-in customers have a `customers` row with `is_walk_in = true` and no
login account.

## 4. Discussion cheat sheet

- **Why Supabase?** Managed PostgreSQL + built-in Auth + Row Level Security,
  so security is enforced in the database, not only in the UI.
- **Where are passwords?** Only inside Supabase Auth (hashed). No application
  table stores passwords.
- **Why can't a user become admin?** Registration ignores any role in the
  request; the DB trigger forces `customer` unless the role comes from
  `app_metadata`, which only the server's service-role key can set. RLS also
  blocks role changes on your own profile.
- **How is waiting time estimated?** Customers ahead × the service's
  `average_duration`, recalculated after every queue change.
- **How do you prevent duplicates/conflicts?** API check + a partial unique
  index on active entries + unique `(queue_id, queue_number)`.
- **Demo mode?** A convenience so the project runs before Supabase is
  connected; with `.env` filled in, everything reads/writes Supabase.

## Project documentation

- `docs/DATABASE_AND_ERD.md` — ERD entities mapped to the implemented tables.
- `docs/ARCHITECTURE_AND_MVC.md` — architecture, MVC mapping, modules, design patterns.
- `docs/TEST_CASES.md` — test-case table (automated in `tests/smoke.test.js`, run `npm test`).

The interface is responsive (Bootstrap 5 grid + media queries): it adapts to
mobile, tablet, and desktop screens. Never commit `.env` or `node_modules/`
to GitHub — both are listed in `.gitignore`; use `.env.example` as the template.

## Run offline / on your phone / public link

- **Offline (same device):** after the first `npm install`, the site needs no
  internet in demo mode (no `.env`): Bootstrap, icons, and fonts are bundled
  in `public/vendor/`. Supabase mode always needs internet.
- **Phone on the same Wi-Fi:** run the server on your laptop; the console
  prints `On your phone (same Wi-Fi): http://192.168.x.x:3000` — open that
  address on the phone. Allow Node through Windows Firewall if asked.
- **Public link (anywhere):** deploy the GitHub repo on Render (free Web
  Service, build `npm install`, start `npm start`) and add the Supabase
  environment variables there. You get a `https://<name>.onrender.com` link
  that works on any phone; free services sleep when idle.
