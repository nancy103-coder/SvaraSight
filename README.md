# SVARASIGHT

**Voice-First Accessibility Companion for Visually Impaired Users in India (`English · हिन्दी · ಕನ್ನಡ`)**

SVARASIGHT is a voice-first accessibility companion built for the Scaler × Wispr Flow hackathon. It enables blind and visually impaired users to read documents, inspect surroundings, check products and bus boards, fill forms, detect common scam patterns, and manage personal memory through natural voice commands without relying on a visual dashboard.

---

## Problem Statement

Everyday digital and physical tasks — reading a pharmacy bill, checking an expiry date, reading a bus signboard, filling out a form, or spotting a phishing SMS — are heavily visual. Most AI tools still require navigating complex visual dashboards, tapping small buttons, or reading dense text logs, and often lack Indian language support.

## Solution & Target Users

SVARASIGHT replaces traditional multi-panel dashboards with a **single-focus, voice-first companion**:
- **Primary users:** Blind and visually impaired people in India, as well as low-vision or elderly users who prefer spoken interaction in **English (`en-IN`)**, **Hindi (`hi-IN`)**, or **Kannada (`kn-IN`)**.
- **Signature workflow (Intent-to-Action):** Users speak naturally (*"Read this document"*, *"Help me fill out a form"*, *"Check if this message is a scam"*, *"Where did I keep my keys?"*) and SVARASIGHT transitions directly into the guided task, speaks instructions aloud, preserves follow-up context, and supports interruption, cancellation, and language switching at any time.

---

## Key Features

1. **Zero-Screen Voice Engine**
   - States: `idle`, `listening`, `processing`, `speaking`, `paused`, `error`.
   - Hands-free session mode with automatic listening resumption after assistant speech ends.
   - Echo prevention: pauses speech recognition during TTS output and never listens to its own voice.
   - Voice & keyboard controls: `Stop`, `Interrupt` (tap orb while speaking), `Repeat` (`R`), `Slower`, `Faster`, `Help`, `Cancel`, `New Session`, `M` to toggle mic, `Esc` to stop speaking.
2. **Document Reader (Local Tesseract OCR)**
   - Camera capture or image upload with PIL preprocessing (EXIF orientation, contrast normalization, upscaling).
   - Extracts printed text (`eng`, `hin+eng`, `kan+eng`), visible dates, currency amounts, and expiry/total lines without inventing missing values.
   - Supports spoken follow-up questions (*"What is the total?"*, *"What is the date?"*, *"Read it again"*) and explicitly communicates OCR uncertainty.
3. **Context-Aware Vision, Smart Shopping & Public Transport**
   - Caches the active uploaded image so users can ask follow-up questions when an AI vision provider is configured.
   - **Smart Shopping:** Reads product labels, prices, expiry lines, and receipts via OCR (plus AI vision when configured).
   - **Public Transport:** Reads visible bus numbers and destination boards via OCR without fabricating live arrival schedules.
4. **Scam Shield (Digital Safety)**
   - Analyzes dictated or pasted SMS, WhatsApp, email, and payment messages in `en`, `hi`, and `kn`.
   - Flags urgency, OTP/PIN/KYC requests, UPI collect/QR traps, APK/remote-access app requests, impersonation clues, shortened URLs, and raw IP links — with a clear disclaimer that pattern matching is not a security verification.
5. **Voice Form Assistant**
   - Guides users one question at a time, reads answers back, supports voice corrections (*"change city to Bengaluru"*), tracks accessible progress, and requires explicit confirmation. Never submits data to external websites.
6. **Personal Memory**
   - User-controlled save, recall, edit, and delete stored locally in browser `localStorage` only when explicitly requested.
7. **Guided Hackathon Demo**
   - 5 clearly labeled sample scenarios (Document Reading, Scene Understanding, Scam Shield, Voice Form, Personal Memory) in English, Hindi, and Kannada — works without microphone permissions, network access, or API keys.

---

## Technology Stack & Architecture

- **Frontend:** React 18, Vite 5, Web Speech API (`SpeechRecognition` & `speechSynthesis`), Web Audio API (experimental sound level meter), Nginx (port `3000`).
- **Backend:** Python 3.12, FastAPI, Pydantic, Pillow, `pytesseract` + Tesseract OCR (`eng`, `hin`, `kan`), `httpx` (port `8000`).
- **Optional AI Providers (Backend-only):** Google Gemini (`GEMINI_API_KEY`), OpenAI (`OPENAI_API_KEY`), Sarvam AI (`SARVAM_API_KEY`).

### How It Works
- **Speech Recognition & TTS (`useVoiceEngine.js`):** Uses browser `SpeechRecognition` with `en-IN` / `hi-IN` / `kn-IN` locales, chunks long TTS responses on sentence boundaries, and selects locale-matched voices.
- **Intent Routing (`commandRouter.js`, `commandHandlers.js`, `App.jsx`):** Matches global commands first (`GLOBAL_INTENTS`), routes active form/safety utterances to the active task, answers document questions locally via `documentFollowUp.js`, and queries `/api/assistant/query` or `/api/vision/upload` when needed.
- **OCR & Vision (`ocr_service.py`, `assistant_service.py`):** Runs local Tesseract OCR on every uploaded image, extracts structured tokens via regex, and optionally calls Gemini/OpenAI vision when configured.

---
## Live Demo

**Try SVARASIGHT here:** https://svarasight-frontend.onrender.com/

The application is also available to run locally using Docker Compose. See the setup instructions below.

## Quick Start (Docker Compose)

No `.env` file or paid API keys are required to launch:

```bash
docker compose up --build
```

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:8000
- **Health Check:** http://localhost:8000/api/health
- **API Docs:** http://localhost:8000/docs

### Local Development (Optional)

**Backend:**
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

### Environment Variables & API Configuration

Copy `.env.example` to `.env` if you want to enable external AI providers (secrets stay on the backend and are never exposed to the frontend):
- `GEMINI_API_KEY` — Enables Gemini `gemini-3.5-flash-lite` text & vision analysis
- `OPENAI_API_KEY` — Enables OpenAI `gpt-4o-mini` text & vision analysis
- `SARVAM_API_KEY` — Enables Sarvam AI text responses
- `MAX_UPLOAD_SIZE_MB` — Upload size limit (default `10`)
- `CORS_ORIGINS` — Allowed frontend origins

---

## Guided Judge Demo Instructions

1. Open http://localhost:3000.
2. Click **Guided Demo** (or say *"Start guided demo"*).
3. Step through all 5 clearly labeled sample scenarios in **English**, **हिन्दी**, or **ಕನ್ನಡ** — no microphone or API key required.

---

## Honest Limitations

- **Browser speech support:** Web Speech `SpeechRecognition` works best in Chromium-based browsers and cannot listen in the background after the tab is closed or the device is locked (no always-on wake-word detection).
- **TTS voices:** Hindi and Kannada speech output quality depends on the OS/browser having `hi-IN` / `kn-IN` voices installed.
- **Without AI keys:** Scene/object/currency visual descriptions are unavailable without `GEMINI_API_KEY` or `OPENAI_API_KEY`; SVARASIGHT reports local OCR text only and never fabricates visual details.
- **No live transit feed:** Public Transport reads visible boards via OCR and does not know live bus locations or arrival times.
