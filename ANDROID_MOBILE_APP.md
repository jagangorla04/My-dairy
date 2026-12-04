# My Dairy – Native Android App Guide (`apps/mobile`)

## 1. Overview & Architecture
- **App Name:** My Dairy
- **Android Package ID:** `com.mydairy.app` (`apps/mobile/app.json`)
- **Framework:** React Native + Expo SDK 58 + TypeScript + Expo Router + TanStack Query + React Hook Form + Zod + Expo SecureStore
- **Shared Backend & Database:** Connects directly over HTTPS to the existing Cloudflare Workers REST API (`https://my-dairy-api-production.jagangorla04.workers.dev`) and Cloudflare D1 database (`my-dairy-db-production`), shared in real time between the Owner's phone, Manager's (Brother's) phone, and the web PWA (`https://my-dairy-7ij.pages.dev`).
- **Permissions:** Only network access (`INTERNET`, `ACCESS_NETWORK_STATE`). Contacts, Location, Camera, Microphone, and External Storage permissions are explicitly blocked in `apps/mobile/app.json`.

---

## 2. Security & Native Authentication Model
- **Zero Web Regression:** Browser logins (`POST /api/auth/login`) still use `HttpOnly; Secure; SameSite=None` cookies exclusively.
- **Dedicated Mobile Session Flow (`0004_native_mobile_sessions.sql`):**
  - Mobile calls `POST /api/auth/mobile/login` with `X-My-Dairy-Client: android-native` (browser `Origin` / `Sec-Fetch-Site: cross-site` headers are rejected).
  - Server hashes the 256-bit random session token with SHA-256 before storing in D1 `sessions` (`client_type = 'mobile'`, `device_label`).
  - Web cookies cannot be replayed as Bearer tokens, and mobile Bearer tokens cannot be replayed as cookies.
- **Native CSRF Protection:** Every mutating API request (`POST` / `PATCH`) from the Android app sends:
  - `Authorization: Bearer <sessionToken>`
  - `X-CSRF-Token: <session-bound HMAC token>`
  - `X-My-Dairy-Client: android-native`
- **On-Device Storage:** Session credentials are saved strictly in **Expo SecureStore** (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, Android Keystore encrypted), never in `AsyncStorage` or console logs.
- **Production HTTPS Enforcement:** Release builds enforce `https://` API base URLs in `apps/mobile/src/config/env.ts`.
- **Offline Safety:** When offline, cached read-only views display an explicit offline banner, and all delivery, billing, customer, payment, and security write actions are disabled (never faking saves).

---

## 3. Prerequisite: Apply Migration `0004` & Deploy Updated Worker API
Before signing in from a live phone against `my-dairy-api-production.jagangorla04.workers.dev`:
```powershell
npm run db:migrate:prod
npm run deploy:api
```

---

## 4. Building an Installable Android `.apk` (Direct Phone Install)

`apps/mobile/eas.json` is configured with `buildType: "apk"` across `development`, `preview`, and `production` internal distribution profiles (no Google Play `.aab` upload required).

### Option A: Expo EAS Cloud Build (Free Tier — No Local Android Studio Needed)
> **Quota Note:** Expo's Free plan provides a limited monthly allowance of free Android cloud builds (it is not unlimited). Always monitor your monthly usage in the Expo dashboard before queuing extra builds.

1. Create a free account at https://expo.dev if you do not already have one.
2. Sign in and initialize the EAS project from `apps/mobile`:
   ```powershell
   cd apps/mobile
   npx eas-cli login
   npx eas-cli build:configure
   ```
3. Build the directly installable APK:
   - Internal testing APK:
     ```powershell
     npm run build:apk:preview
     ```
   - Production release APK:
     ```powershell
     npm run build:apk:prod
     ```
4. When the cloud build finishes, EAS outputs a direct `.apk` download link and QR code.

### Option B: Local Android APK Build (₹0, Unlimited Local Builds)
If you exhaust your free monthly EAS builds or prefer building completely offline on Windows:
1. Install **Java JDK 17** (`JAVA_HOME` set) and **Android Studio / Android SDK** (Platform 35 + Build-Tools + Platform-Tools, `ANDROID_HOME` set to `%LOCALAPPDATA%\Android\Sdk`).
2. Generate native Android Gradle files and build the release APK:
   ```powershell
   cd apps/mobile
   $env:EXPO_PUBLIC_API_BASE_URL="https://my-dairy-api-production.jagangorla04.workers.dev"
   npx expo prebuild --platform android --clean
   cd android
   .\gradlew.bat assembleRelease
   ```
3. Unsigned/release APK output path:
   `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`
   *(For multi-device updates with the same package ID, generate and sign with a private release `.keystore` kept outside Git.)*

---

## 5. Installing on Both Android Phones (Owner & Brother)
1. Download the `.apk` file onto your Android phone (or open the EAS build QR/link in Chrome).
2. Tap the downloaded `.apk` file -> if Android prompts **"For your security, your phone isn't allowed to install unknown apps from this source"**, open **Settings -> Allow from this source** for Chrome/Files, then tap **Install**.
3. Open **My Dairy**:
   - **Owner Phone:** Sign in with your Owner username & password. Manage customers, historical rates, bills, audit logs, and Manager accounts under **More -> Settings & Security**.
   - **Brother's Phone:** Install the exact same `.apk` and sign in with his **Manager** username & password. Both phones read and write to the same live D1 database.
4. *(Optional USB install via ADB if USB debugging is enabled)*:
   ```powershell
   adb install -r path\to\my-dairy.apk
   ```

---

## 6. Local Development & Testing Commands
```powershell
# Start Metro dev server for Expo Go / local emulator
cd apps/mobile
npm start

# Run mobile lint, typecheck, and Jest tests
cd apps/mobile
npx eslint .
npm run typecheck
npm test

# Run API & Web workspace validation from repo root
npm run validate
```

---

## 7. Free Tier Cost Control (Cloudflare Workers + D1 + Pages)
- **Cloudflare Pages (`my-dairy-7ij.pages.dev`):** Unlimited static requests & bandwidth on Free plan.
- **Cloudflare Workers (`my-dairy-api-production`):** Free up to **100,000 requests/day**.
- **Cloudflare D1 (`my-dairy-db-production`):** Free up to **5,000,000 rows read/day**, **100,000 rows written/day**, **500 MB** database size, and 7-day Time Travel.
- **What happens if a daily Free limit is reached:** Cloudflare rejects excess requests until the UTC midnight reset; it does **not** automatically charge a bill on the Free plan.
- **Safeguards built into My Dairy:** `last_seen_at` writes are throttled to once per 15 minutes per session, background polling runs only every 60 seconds while a screen is active in foreground, and customer detail history endpoints use indexed limits (`LIMIT 60`/`200`).
- **Backups:** Run `npm run db:backup:prod` periodically to save an encrypted/local SQL snapshot under `backups/` (ignored by Git).
