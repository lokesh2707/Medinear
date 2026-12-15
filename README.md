# MediNear

Pharmacy coordination platform (Express + React) with StockProof inventory locking.

## Database (MongoDB + Compass)

The backend uses **MongoDB** via Mongoose. On first start with an empty database, demo seed data is loaded automatically.

1. Keep your local MongoDB Windows service running.
2. In **MongoDB Compass**, connect with:

```
mongodb://127.0.0.1:27017
```

3. After `npm run dev`, open the **`medinear`** database to browse collections (`users`, `medicines`, `pharmacies`, `reservations`, etc.).

Connection string (also in `backend/.env`):

```
MONGODB_URI=mongodb://127.0.0.1:27017/medinear
```

## Run

```bash
npm install
npm run dev
```

- App UI: http://localhost:5173
- Backend API: http://localhost:3000 (`/api/health`)
- Super Admin: http://localhost:5173/admin

## Demo accounts (seeded)

| Role | Email | Password |
|------|-------|----------|
| Customer | `maya.patel@demo.medinear.app` | `CustomerDemo2026!` |
| Pharmacy | `ops@baycare.demo.medinear.app` | `PharmacyDemo2026!` |

Super Admin is not seeded. On first visit to `/admin`, claim an email/password, then complete authenticator MFA.
Sessions persist across refresh in the current browser tab (`sessionStorage`).
