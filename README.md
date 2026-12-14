# EMMAC server

Node.js / Express API for EMMAC, a hospital management information system covering registration, visits, triage, queues, doctors' notes, lab and pharmacy orders, wards and admissions, billing (including M-Pesa STK Push) and an insurance desk. The React frontend is in `emmac-frontend`.

- PostgreSQL via `pg`; real-time updates over Socket.IO.
- JWT authentication with email OTP, per-route permission checks (40+ permissions), rate limiting, Helmet and a CORS allow-list. The server refuses to start if required secrets are missing.
- Services are split by module under `services/` (controller, model, routes, utils).

## Run locally

```
npm install
cp .env.example .env   # fill in database, JWT_SECRET, OTP_SECRET, MPESA_CALLBACK_SECRET
npm run dev
```

Snapshot of the working code, published as a portfolio sample. Use synthetic data only.
