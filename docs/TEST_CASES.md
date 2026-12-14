# Test Cases

Automated end-to-end coverage lives in `tests/smoke.test.js` (`npm test`).
The same cases can be executed manually for the recorded testing video.

| ID | Module | Test case | Steps | Expected result | Status |
|---|---|---|---|---|---|
| TC-01 | Authentication | Customer registration | Register with name/email/phone/password | Account created with Customer role only, redirected to customer dashboard | Pass |
| TC-02 | Authentication | Role cannot be self-assigned | Register while trying to send role=admin | Account is still created as Customer | Pass |
| TC-03 | Authentication | Login per role | Log in as customer / receptionist / provider / admin | Each user lands on their own dashboard | Pass |
| TC-04 | Authorization | Customer blocked from admin API | Customer requests `/api/admin/dashboard` | HTTP 403 | Pass |
| TC-05 | Customer | Join queue | Customer joins an open queue | Unique queue number generated, position + estimated wait calculated | Pass |
| TC-06 | Customer | Duplicate active entry | Join the same queue twice | Second join rejected (HTTP 409) | Pass |
| TC-07 | Customer | Confirm arrival | Click Confirm Arrival | Status becomes `arrived`, notification created | Pass |
| TC-08 | Customer | Cancel entry | Cancel an active entry, then re-join | Entry cancelled, re-join succeeds with a new number | Pass |
| TC-09 | Notifications | Join/arrival notifications | Join queue and confirm arrival | Notifications appear in the customer inbox | Pass |
| TC-10 | Receptionist | Add urgent walk-in | Add walk-in with priority 2 | Walk-in is placed first in serving order | Pass |
| TC-11 | Receptionist | Status & priority update | Change status / priority of an entry | Queue order and estimated waits recalculate | Pass (manual) |
| TC-12 | Provider | Call next customer | Click Call Next | First eligible (arrived, highest priority) customer is called and notified | Pass |
| TC-13 | Provider | Start & complete service | Start, then complete a service | Start/end times and duration recorded, queue updates | Pass |
| TC-14 | Admin | Create staff account | Admin creates a receptionist account | Staff account created with the selected role/location | Pass |
| TC-15 | Admin | Reports | Open Reports after completed services | Served count, average wait/duration, cancellations, no-shows shown | Pass |
| TC-16 | Responsive | Mobile layout | Open home + dashboard at ~390px width | Navbar collapses, cards stack, sidebar becomes a top menu, no horizontal scroll | Pass (manual) |
| TC-17 | Responsive | Desktop layout | Open home + dashboard at ~1366px width | Full sidebar, multi-column cards and tables | Pass (manual) |
