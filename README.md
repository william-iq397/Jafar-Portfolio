# Event Horizon — Cinematic Cosmic Portfolio

A full-stack, responsive 3D cosmic portfolio built with **React**, **TypeScript**, **Three.js**, **GSAP**, **Tailwind CSS**, **Firebase Authentication**, and **Cloud Firestore** — engineered strictly for the **Firebase Spark (Free)** plan and zero-config **Vercel** deployment.

---

## Architecture Highlights

- **Persistent Full-Page 3D Universe**: Fixed WebGL cosmic scene drifting behind the entire single-page monograph as the visitor scrolls.
- **Central Black Hole & Relativistic Accretion Disk**: Custom GLSL shaders rendering an event horizon shadow, photon sphere, Keplerian accretion swirl, Doppler beaming, and lensed back-arc.
- **Five Infinite-Resolution GLSL Planets**: High-segment spheres driven by 3D Simplex FBM noise shaders, atmospheric Fresnel glow, anti-aliased GLSL rings, and always-visible job title labels anchored directly onto each orbiting planet.
- **Unboxed Editorial Monograph**: Single-page layout in `Cormorant Garamond`, `Manrope`, and `IBM Plex Mono` tailored for a Film Director & Graphic Designer — zero cards, zero audio, and bottom-of-page commission contact.
- **Resilient Fallbacks**: Automatic software-WebGL pacing, WebGL context-loss handling, and an interactive 2D orbital fallback (`Universe2DFallback`) for reduced motion or non-WebGL browsers.
- **Hidden Protected Admin Console (`/admin`)**: Accessible only by typing `/admin` or `/admin/login` directly in the browser address bar. Full CRUD across Settings, Planets (max 5 active), Projects (with cover, gallery plates, YouTube/Vimeo/MP4 reels), Experience, Skills, Education, Certifications, and Social Links.

---

## Setup & Deployment Guide

### 1. Install Dependencies

```bash
npm install
```

### 2. Create a Firebase Project (Spark Free Plan)

1. Go to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project** and create a new project on the **Spark (Free)** plan (do not enable Blaze or Firebase Storage).

### 3. Enable Email/Password (and Google) Authentication

1. In Firebase Console, open **Build → Authentication → Get started**.
2. Open the **Sign-in method** tab.
3. Enable **Email/Password** and click **Save**.
4. Optionally enable **Google** if you also want one-click Google admin sign-in.

### 4. Create the First Administrator Account

1. Open **Authentication → Users → Add user**.
2. Enter:
   - **Email**: `jafar@admin.com`
   - **Password**: `12345678` (update to a strong password in production!)
3. Click **Add user** and copy the generated **User UID**.
4. *(Recommended for strict rules)*: Because `firestore.rules` validates verified admin tokens (`email_verified == true`) or an `/admins/{uid}` allowlist document, create a document in **Firestore Database**:
   - Collection: `admins`
   - Document ID: `<paste-your-user-uid>`
   - Fields:
     - `email`: `"jafar@admin.com"` (string)
     - `role`: `"admin"` (string)
     - `createdAt`: `<server timestamp>`

### 5. Retrieve Firebase Web Configuration

1. In Firebase Console, go to **Project Settings → General → Your apps**.
2. Click the Web (`</>`) icon to register a web app.
3. Copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`).
4. Create a `.env.local` file from `.env.example`:

```bash
cp .env.example .env.local
```

Populate `.env.local`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_DATABASE_ID=
```

*(Leave `VITE_FIREBASE_DATABASE_ID` empty for the default Firestore database, or set your named database ID if using a multi-database setup.)*

### 6. Configure Cloud Firestore

1. In Firebase Console, open **Build → Firestore Database → Create database**.
2. Select **Start in production mode** and choose your preferred region.

### 7. Deploy Firestore Security Rules

Install the Firebase CLI and deploy `firestore.rules`:

```bash
npm install -g firebase-tools
firebase login
firebase init firestore
firebase deploy --only firestore:rules
```

Make sure the admin email allowlist inside `firestore.rules` matches your authorized administrator email(s).

### 8. Populate the Initial Five Planets

1. Start the app locally or open your deployed site.
2. Navigate to `/admin/login` and sign in as `jafar@admin.com`.
3. On the **Overview** page (`/admin`), click **Seed Demo Universe**.
4. This writes the initial 5 planets, demo projects, experience, skills, education, certifications, social links, and settings into Firestore. Replace any placeholder text from the dashboard at any time.

### 9. Run the Project Locally

```bash
npm run dev
```

Open `http://localhost:3000`.

### 10. Push the Project to GitHub

```bash
git init
git add .
git commit -m "Initial commit: Event Horizon cosmic portfolio"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 11. Deploy to Vercel

1. Sign in to [Vercel](https://vercel.com/) and click **Add New → Project**.
2. Import your GitHub repository.
3. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
4. `vercel.json` is already configured with SPA rewrites so manual `/admin/*` routes resolve cleanly without 404 errors on refresh.

### 12. Configure Environment Variables in Vercel

In Vercel **Project Settings → Environment Variables**, add:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_ID` (optional; leave empty for default DB)

Then trigger a **Redeploy** and add your Vercel domain (`your-app.vercel.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.

### 13. Access the Admin Dashboard

Visit `https://your-app.vercel.app/admin/login` and sign in with your administrator credentials. All `/admin/*` routes are protected by `AdminAuthGuard` and server-enforced by `firestore.rules`.
