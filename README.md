# Sanket (సంకేత్ · संकेत · சங்கேத்)

**A zero-typing, vernacular Pre-Telemedicine Triage & Care Router** built for **RepoRally · Bolo & Build (Track 01: Health)**.

Sanket turns 20 seconds of spoken regional symptoms (**Telugu, Hindi, Tamil**, or code-mixed Indian English) into:
1. A **Traffic-Light Care Route** spoken aloud to the patient (`🔴 Emergency Bypass` / `🟡 Local OPD <24h` / `🟢 Tele-Consult Ready`) with real nearby hospitals/PHCs and 1-tap Google Maps directions.
2. A **Structured English Clinical SOAP Handoff + QR / WhatsApp Pass** for the receiving doctor or emergency desk, saving 2–3 minutes of dialect translation and intake during short tele-consults.

---

## Core Flow

1. **Tap-and-Speak Body Map (Patient View):**
   - Select language (`తెలుగు`, `हिन्दी`, `தமிழ்`, or `Auto`) and tap the affected region on an interactive anatomical SVG Body Map (`Head`, `Chest`, `Stomach`, `Joints`, `General`).
   - Tap the mic once and speak naturally—recording **auto-stops after 5 seconds of silence** (or tap Stop manually).
   - **Medical-Only Guardrail:** Off-topic/non-medical queries are politely refused in the patient's language without creating a clinical SOAP note.
2. **2-Tap Red-Flag Check (Adaptive Audio + Giant Buttons / Voice Yes-No):**
   - Asks 2 targeted clinical rule-out questions aloud in the patient's native script via Sarvam AI TTS (`bulbul:v3`).
   - Patient can either tap the giant **👍 Yes / 👎 No** buttons or answer hands-free by voice (`అవును / కాదు`, `हाँ / नहीं`, `ஆம் / இல்லை`, `Yes / No`).
3. **Dual Output — Care Router + Doctor SOAP Pass:**
   - **Deterministic Clinical Safety Guardrails** prevent under-triaging high-risk cardiac/neuro presentations (e.g., chest heaviness + hypertension/radiation forces `🔴 Emergency Bypass`).
   - Locates nearby hospitals/PHCs via **OpenStreetMap Nominatim** (with Overpass backup and 1-tap Google Maps directions) and generates a **Doctor Live SOAP Card**, **scannable QR Pass**, **WhatsApp Share**, **Print / Save Slip**, and **Saved Passes** history (`localStorage`).

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Multilingual Indian Voice & Translation:** Sarvam AI (`saaras:v4` STT, `sarvam-translate:v1`, `bulbul:v3` TTS)
- **Clinical Reasoning & SOAP Extraction:** NVIDIA NIM (`nvidia/nemotron-3.5-lightning-30b-a3b`)
- **Facility Lookup & Directions:** OpenStreetMap Nominatim + Overpass API + Google Maps Directions URL

---

## Local Setup

```bash
npm install
cp .env.example .env.local
```

Add your keys in `.env.local`:

```env
SARVAM_API_KEY=your_sarvam_api_key
NVIDIA_API_KEY=your_nvidia_api_key
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
NVIDIA_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
```

Run the development server:

```bash
npm run dev
```

Open `http://localhost:3000`.
