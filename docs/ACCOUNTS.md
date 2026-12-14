# Ready Accounts

Run `setup-accounts.bat` once (or `npm run setup:accounts`) with the Supabase
keys in `.env`. It creates/resets these four accounts and opens a queue for
the provider today. Safe to run again.

| Role | Email | Password |
|---|---|---|
| Administrator | admin@queueless.com | Admin1234 |
| Customer | customer@queueless.com | Customer1234 |
| Receptionist | receptionist@queueless.com | Reception1234 |
| Service Provider | provider@queueless.com | Provider1234 |

These are demonstration credentials for the university project — change them
before any real use. In offline demo mode (no `.env`) use the
`@queueless.demo` accounts with password `demo1234` instead.
