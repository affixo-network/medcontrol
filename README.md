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

## Separate commercial build

The checked-in [Vercel configuration](vercel.json) and the source assets keep their Staging configuration. The separate [commercial Vercel profile](deployment/vercel.commercial.json) builds only the application assets to `dist-commercial/`. Use that profile on a separate hosting project and domain.

Set these build variables in the commercial project's **Production** scope only:

| Variable | Value |
|---|---|
| `MEDCONTROL_COMMERCIAL_SUPABASE_REF` | Approved commercial Supabase project reference, the 20-character subdomain of its Supabase URL |
| `MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY` | Publishable browser key from that same project, beginning with `sb_publishable_` |
| `MEDCONTROL_COMMERCIAL_DATA_SCHEMA` | Optional. Set to `medcontrol_v2` to use the prepared schema and display an archive of previous records. The default is `public`. |

With the variables set, `node scripts/build-commercial.mjs` creates the artifact for review. It requires a new output directory and fails before generating files when a setting is missing, the Staging configuration is supplied, or Vercel is building a Preview or Development deployment. The command performs no database or deployment operations.

The commercial build uses settings shared by the main and older application screens. Before putting it into service, verify that the approved project has the required schema, email delivery, and allowed Auth callback URLs for the commercial domain. Run the smoke test with synthetic accounts on an isolated environment.

The archive reads legacy patient cards and histories in `public` under the signed-in user’s existing permissions. Activating the v2 build requires exposing `medcontrol_v2` in the Data API and granting authenticated users schema access. Archive entries stay in the previous schema and have no editing controls.
