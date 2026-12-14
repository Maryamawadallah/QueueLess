# System Architecture, MVC, and Design Patterns

## Architecture

QueueLess uses a **layered client–server architecture**:

```
Browser (HTML/CSS/Bootstrap/Vanilla JS)
        │  HTTPS + JSON, Bearer token
        ▼
Express API  ── routes/ (endpoints + role checks)
        │     middleware/auth.js (token + role authorization)
        │     controllers/ (one per module)
        │     services/ (queue logic, auth, notifications, data access)
        ▼
Supabase ── PostgreSQL (tables + Row Level Security)
            Auth (email/password, hashed credentials)
```

## MVC mapping (Implementation Class Diagram)

- **Model** — `database/schema.sql` tables plus the data-access layer
  `services/store.js` (list/get/insert/update/remove over Supabase).
- **View** — `public/` pages and the role dashboards rendered by
  `public/js/dashboard.js` and `public/js/admin.js`.
- **Controller** — `controllers/` (auth, public, customer, receptionist,
  provider, admin), wired in `routes/api.js`.

## Modules (at least 5, worked and tested)

1. Authentication Module — `services/authService.js`, `controllers/authController.js`
2. Customer Management Module — `controllers/customerController.js`
3. Receptionist Management Module — `controllers/receptionistController.js`
4. Service Provider Management Module — `controllers/providerController.js`
5. Admin Management Module — `controllers/adminController.js`
6. Notifications & Reports Module — `services/notificationService.js`, reports in `adminController.js`

## Design patterns applied

1. **MVC** — separation of Model (schema + store), View (public pages),
   Controller (controllers + routes).
2. **Layered architecture / Service layer** — controllers stay thin; queue
   ordering, waiting-time calculation and notifications live in `services/`.
3. **Repository (data-access abstraction)** — `services/store.js` exposes one
   interface over Supabase (and the local demo data), so controllers never
   write raw queries.
4. **Middleware chain (Chain of Responsibility)** — every protected route
   passes through `requireAuth` then `requireRole(...)` before its controller.

## Sequence: customer joins a queue (SSD summary)

Customer → View: select queue → Controller (`POST /api/customer/join`) →
QueueService: check duplicate active entry → insert `queue_entries` row with
unique queue number → NotificationService: create "joined" notification →
QueueService: recalculate positions/estimated waits for the queue →
Controller returns the entry → View shows number, position, estimated wait.
