# MediNear

Pharmacy coordination platform (Express + MongoDB + React + Expo React Native) with StockProof inventory locking, QR pickup verification, and multi-branch pharmacy management.

---

## Prerequisites

- **Node.js** (v18+ or v20+ recommended) & **npm**
- **MongoDB** (local MongoDB Community Server or a MongoDB Atlas cluster)
- **Android Studio / Physical Android Device** (optional, for running or building the mobile app)

---

## 1. Run the Website & Backend Locally

1. **Install dependencies** from the repository root:
   ```bash
   npm install
   ```

2. **Create `backend/.env`** from the example template:
   ```bash
   cp backend/.env.example backend/.env
   ```
   *(On Windows PowerShell: `Copy-Item backend\.env.example backend\.env`)*

   Default local configuration in `backend/.env`:
   ```env
   PORT=3000
   MONGODB_URI=mongodb://127.0.0.1:27017/medinear
   CORS_ORIGINS=http://localhost:5173
   NOMINATIM_USER_AGENT="MediNear-LocalDev/1.0 (pharmacy-coordination-platform)"
   ADMIN_PASSCODE=""
   ```
   > **Note:** Make sure your local MongoDB service is running (or replace `MONGODB_URI` with your own MongoDB Atlas connection string).

3. **Start both Backend and Frontend** from the repository root:
   ```bash
   npm run dev
   ```

4. **Open in your browser:**
   - **Website (Customer & Pharmacy Portals):** `http://localhost:5173`
   - **Super Admin Portal:** `http://localhost:5173/admin`
   - **Backend API Health Check:** `http://localhost:3000/api/health`

### Super Admin Setup
- Leave `ADMIN_PASSCODE=""` and visit `http://localhost:5173/admin` on first run to claim your Super Admin email & password, then complete TOTP authenticator MFA setup.
- Alternatively, create a Super Admin via CLI:
  ```bash
  npm run create-superadmin -- --email admin@example.com --password YourStrongPassword
  ```

---

## 2. Run the Mobile App Locally (Android / Expo)

1. **Install mobile dependencies:**
   ```bash
   cd mobile
   npm install
   ```

2. **Create `mobile/.env`** from the example template:
   ```bash
   cp mobile/.env.example mobile/.env
   ```
   *(On Windows PowerShell: `Copy-Item mobile\.env.example mobile\.env`)*

   - **Using USB (recommended):** Keep `EXPO_PUBLIC_API_URL=http://localhost:3000/api` in `mobile/.env` and forward port `3000` to your Android device:
     ```bash
     adb reverse tcp:3000 tcp:3000
     ```
   - **Using same Wi-Fi:** Set `EXPO_PUBLIC_API_URL=http://<YOUR_PC_LAN_IP>:3000/api` in `mobile/.env`.

3. **Start Expo** (with the backend already running on port `3000`):
   ```bash
   npx expo start
   ```
   Press `a` to launch on an Android emulator/device. *(Note: Native modules like `expo-camera` and `expo-secure-store` require a development build or APK rather than Expo Go for full native support.)*

---

## 3. Building / Deploying With Your Own Accounts (Optional)

- **Backend (Render / Node.js):** Set `NODE_ENV=production`, `MONGODB_URI`, `CORS_ORIGINS` (your frontend origin), and `NOMINATIM_USER_AGENT`. Start with `npm start`.
- **Frontend (Cloudflare Workers / Pages):** Set `VITE_API_BASE_URL=https://<your-backend-url>` and build with `npm run build -w frontend` (output: `frontend/dist`).
- **Android APK (Expo EAS):**
  1. Log in to your own Expo account: `npx eas-cli login`
  2. Link your own EAS project: `cd mobile && npx eas-cli init`
  3. Set `EXPO_PUBLIC_API_URL` under `build.production.env` in `mobile/eas.json` to `https://<your-backend-url>/api`.
  4. Build the APK: `npx eas-cli build --profile production --platform android`
