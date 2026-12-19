# Affixo MedControl

Affixo MedControl is a SaaS application for monitoring medication intake in both individual and team scenarios.

The system is designed to provide clear, reliable, and transparent control over medication schedules with time-based status tracking.

---

## Core Concepts

### 1. Two Operating Modes

**Standard Mode**
- Single user monitors medication intake
- Suitable for personal use

**Team Mode**
- Multiple participants monitor one patient
- Each action is linked to an authenticated account.
- Accepted team members share the patient’s intake history.

---

### 2. Daily Medication Slots

Each medication is assigned fixed daily time slots, for example:

09:00  
14:00  
22:00  

Each slot exists independently and has its own status.

---

### 3. Slot Status Logic

Each slot can have only one clear status:

- Waiting
- Taken early
- Taken on time
- Taken late
- Overdue

An intake action is recorded against the scheduled slot selected on the screen. On a clock-change day, an unavailable local time is shown as needing review and does not offer an intake button. A repeated local time uses its first occurrence.

---

### 4. Time Model

- The system uses **24-hour format** only:
  - 00:00 → 23:59
- Time is based on the **user’s selected country/timezone**, not browser randomness

---

### 5. History

History shows the action, medication, planned time, actual time, and actor identifier. The signed-in user sees their own email. Other actors appear by account identifier.


---

### 6. Language and Localization

- Interface language is linked to selected country
- User can manually change language
- The main interface supports multiple languages.

Important rule:

Medication names can be entered in **any language**, fully or partially.

---

## Demo

The application includes a fully interactive Demo mode:

- No restrictions on actions
- User can add, edit, and test freely
- Time-limited sessions:
  - Standard Mode ~45 seconds
  - Team Mode ~2 minutes
- Demo resets automatically after timeout

---

## Application Structure

- `index.html` — landing page
- `auth-login.html` — authentication
- `app.html` — main application
- `settings.html` — user settings (country, language, timezone)
- `demo.html` — interactive demo

---

## Deployment

The application is deployed via Vercel:


https://medcontrol.affixo.network


Routing:

- `/` → auth-login.html
- `/app.html` → main app
- `/demo.html` → demo
- `/settings.html` → settings

---

## Purpose

MedControl is designed to ensure:

- clarity of medication tracking
- accountability in team scenarios
- reliability of time-based monitoring
- ease of use for both individuals and organizations

---

## Status

The repository’s browser configuration points to Supabase Staging. A commercial deployment needs a separately verified production configuration.

Further improvements may include:
- backend validation hardening
- extended analytics
- notifications
