# Karmika Seva (`కార్మిక సేవ`)

**Voice-First Daily-Wage Labour Marketplace, Mutual Legitimate Complaints Center, Verified Welfare Schemes Guide, and Telugu IVR Platform — Exclusive to Andhra Pradesh & Telangana.**

Karmika Seva helps construction and daily-wage workers and site contractors across Andhra Pradesh and Telangana find verified daily-wage work on an interactive regional map, file balanced two-way grievances with attendance proof, explore verified state & central labour schemes in simple audio, and interact completely by voice (**తెలుగు · English · Tenglish**) or basic feature-phone keypad IVR.

---

## Core Features

1. **Role-Gated AP & TS Job Map Marketplace**
   - **Worker Mode:** Browse live daily-wage worksites on an interactive Leaflet map strictly bounded to Andhra Pradesh & Telangana, inspect 4 transparent sections (**Where**, **Daily Pay**, **What Work**, **Qualifications**), listen to jobs in Telugu/English/Tenglish, apply with one tap, and verify daily gate attendance with a 4-digit **Shift Check-In PIN**.
   - **Employer Mode:** Click to pin exact worksite coordinates inside AP & TS (or dictate job details by voice), specify upfront pay, payout timings, and required tools, review applicants, and issue gate Shift Check-In PINs on hire.
   - **Dedicated Mobile View (`/mobile`):** Built-in `390px` smartphone frame preview at `http://localhost:5173/mobile` alongside responsive mobile layout support.

2. **4-Layer Mutual Legitimacy Complaints System (Two-Way)**
   - **Hire-Link Gate:** Unpaid-wage (`WORKER_TO_EMPLOYER`) and no-show/advance disputes (`EMPLOYER_TO_WORKER`) require a real matched application ID (`400` on unlinked disputes), while urgent `WALKIN_SAFETY_ALERT` reports remain open for immediate worksite hazard reporting.
   - **Attendance Proof Attachment:** Automatically attaches verified Shift Check-In counts and PIN proof.
   - **Counter-Party Right-to-Reply:** Accused employers or workers can submit structured defenses with optional UPI UTR payment reference IDs.
   - **Zero Instant Score Bombing + Helpdesk Triage:** Trust scores (`onTimePayScore` / `reliabilityScore`) remain protected until Helpdesk Staff triage (`resolve_upheld` or `dismiss_false`). Includes instant `108` emergency accident guidance.

3. **Personalized Profiles & Verified AP/TS Welfare Schemes**
   - Role-specific reliability and pay-timeliness cards for Workers and Employers with voice-assisted profile updates.
   - Trilingual guide (`తెలుగు`, `English`, `Tenglish`) with audio playback for **AP & Telangana BOCW Construction Worker Card**, **Accident & Hospitalization Relief**, **Maternity & Children's Education Grant**, and **e-Shram Card & Monthly Pension (PM-SYM)**.

4. **Multilingual Voice Assistant & Basic-Phone IVR Simulator**
   - **Floating AI Voice Pill (`మాట్లాడండి · AI Voice Help`):** Guides phone + OTP login, parses spoken Telugu/English/Tenglish digits (including Telugu numerals and number words), filters AP/TS jobs, pre-fills employer postings, triggers urgent safety/complaint workflows, and speaks back in the chosen language via **Sarvam AI Bulbul** (when `SARVAM_API_KEY` is configured) with automatic server-side Indic neural TTS fallback.
   - **Virtual Free-Callback IVR (`040-4890-7382`):** Nokia-style basic-phone keypad simulator supporting single-job browsing (`1` Accept Job, `2`/`#` Next Job, `3`/`*` Repeat Job, `0` Main Menu, `9` Urgent `108` Alert) and voice grievance recording.

---

## Tech Stack

- **Frontend:** React 19, Vite 7, Tailwind CSS 3, Leaflet 1.9, Lucide React
- **Backend:** Node.js, Express 4, CORS, dotenv, Multer, transactional JSON store (`backend/data/seed-db.json` -> runtime copy gitignored at `backend/data/runtime-db.json`)
- **Voice / Telephony:** Web Speech API / audio capture, custom Telugu/Tenglish digit & intent parser, Sarvam AI integration + server-side Indic TTS fallback

---

## Project Structure

```text
.
├── backend/
│   ├── .env.example              # Environment template (PORT, optional SARVAM_API_KEY, Twilio vars)
│   ├── data/seed-db.json         # Pre-seeded AP & TS workers, employers, jobs, disputes & schemes
│   ├── src/
│   │   ├── db/store.js           # Transactional JSON datastore
│   │   ├── routes/               # auth, jobs, complaints, profiles, schemes, voice, ivr
│   │   ├── services/             # legitimacy engine, numberParser, sarvam AI / TTS fallback
│   │   └── server.js             # Express app factory & HTTP entry point (port 4000)
│   └── test-api.mjs              # End-to-end backend API, voice & legitimacy test suite
└── frontend/
    ├── index.html
    ├── public/                   # Brand emblems & favicon
    └── src/
        ├── components/           # WorksiteMap, Navbar, MobilePreviewShell, MobileTabBar, VoiceAssistantDrawer, VirtualIvrPhoneModal
        ├── i18n/translations.js  # Trilingual dictionary (te / en / tenglish)
        ├── screens/              # LoginScreen, WorkerJobsScreen, EmployerPostScreen, ComplaintsScreen, ProfilesScreen, SchemesScreen
        └── utils/                # API client, speech helpers, modal scroll-lock hook
```

---

## Quick Start

### 1. Start the Backend API (Port `4000`)

```bash
cd backend
npm install
# Optional: configure SARVAM_API_KEY for Sarvam Bulbul TTS / Saaras STT
cp .env.example .env
npm start
```

Verify health endpoint: `GET http://localhost:4000/api/health`

### 2. Start the Frontend Dev Server (Port `5173`)

```bash
cd frontend
npm install
npm run dev
```

Open in **Google Chrome** (recommended for full microphone & Web Speech support):
- **Desktop / Laptop View:** `http://localhost:5173/`
- **Mobile Preview (`390px` frame):** `http://localhost:5173/mobile`

---

## Verification Commands

```bash
# Run full backend API, Telugu digit parser, legitimacy & IVR assertions
cd backend
npm test

# Build frontend production bundle
cd frontend
npm run build
```

---

## Pre-Seeded Demo Accounts (`OTP: 1234`)

| Role | Name | Region | Phone | OTP |
| :--- | :--- | :--- | :--- | :--- |
| Worker | Ramesh Korrapati | Vijayawada, AP | `9848012345` | `1234` |
| Worker | Srinivas Mudiraj | Hyderabad, TS | `9848054321` | `1234` |
| Worker | Lakshmi Devi | Visakhapatnam, AP | `9848099887` | `1234` |
| Employer | Sri Sai Infra Projects | Vijayawada & Hyderabad | `9849011223` | `1234` |
| Employer | Deccan Builders | Hyderabad & Warangal | `9849044556` | `1234` |
