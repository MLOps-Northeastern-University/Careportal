# Careportal Architecture

The plan for MedNova's clinician and admin portal: what it does, how login and security work, how it's built and deployed, and why we chose each piece. To change a decision later, add a new dated entry under it instead of rewriting it, so the reasons stay visible.

**Contents:** [Overview](#overview) · [Users and roles](#users-and-roles) · [Features](#features) · [Screens](#screens) · [How the portal feeds the ML loop](#how-the-portal-feeds-the-ml-loop) · [Login and security](#login-and-security) · [Error handling](#error-handling) · [Accessibility and performance](#accessibility-and-performance) · [Environments and deployment](#environments-and-deployment) · [Repo layout](#repo-layout) · [Testing](#testing) · [Observability](#observability) · [Backend work this depends on](#backend-work-this-depends-on) · [Technical decisions](#technical-decisions) · [Open questions](#open-questions)

## Overview

Careportal is the care team's side of MedNova, our Parkinson's monitoring system. Neurologists and nurses use it to add patients, follow their symptoms between visits (OFF time, dyskinesia, tremor, dose adherence), adjust their care plan, and act on what they see. Admins use its admin area to manage staff, audit access and control model rollouts.

It has many pages (see [Screens](#screens)), each with its own URL. Technically it's a "single-page app": the browser loads the app once, and moving between pages swaps the content on screen instead of reloading. Back and forward buttons, bookmarks, links and refresh all work as usual. Every page reads and saves patient data live through the Backend API.

```text
                    Firebase Auth (sign-in, ID tokens)
                     ▲                              ▲
                     │                              │
Patient ── watch + AndroidApp ──HTTPS──▶  Backend API  ◀──HTTPS── Careportal ── Clinicians, admins
                                           │        ▲
                                      PostgreSQL   model from MLModel
```

Three rules shape everything below:

1. **All data goes through the Backend API, and the Backend makes every permission decision.** The portal never talks to the database or the model directly, and it never decides on its own who may see or change what.
2. **The portal keeps no patient data beyond the open session.** No patient data is saved in the browser (only display choices, such as the theme), and nothing about a patient goes into URLs, logs or error reports.
3. **The portal is built against the Backend's API contract.** Its API types are generated from the Backend's OpenAPI spec, so an API change that breaks the portal fails the build.

## Users and roles

Staff roles are Firebase custom claims. A patient isn't a claim: an account becomes a patient when it's linked to a patient record with the one-time code. The Backend checks roles on every call.

| Role | Can do | Status |
|---|---|---|
| Patient | Uses **AndroidApp**, not Careportal. Sees and sends only their own data through `/v1/me/...`. Their enrollment, readings, doses, check-ins and messages are what the portal displays. | Built in the Backend and the app today |
| Nurse | Patient list, patient views, register and edit patients, messages and check-in requests, start a visit and take the intake | Backend accepts the role today |
| Doctor | Everything a nurse can, plus the motor exam, plan and referrals at a visit, signing visits, and changing the dose schedule | Backend accepts the role today. Doctor-only actions aren't enforced yet; the proposed visit endpoints refuse nurses. |
| Admin | The admin area: staff accounts and roles, patient assignment, audit log, models, configuration | The screens are built against the fake API (staff, audit log, models, settings; not patient assignment). They wait for the Backend's admin endpoints (`openapi/PROPOSED.md`, item 7); until then roles are set by `scripts/set_staff_role.py` in the Backend. |

**Separation of duties:** an admin manages accounts, configuration and models, but sees no patient clinical data unless they also hold a clinician role.

**Patients and staff never share an account.** The Backend already refuses to link a staff account to a patient. If a patient signs in to Careportal, the Backend answers 403, and the portal tells them it's for care teams and to use the CareLoop app instead.

## Features

The monitoring views are built first against a fake API with synthetic Parkinson's data, so they don't wait on the Backend. Each one switches to the real API once its endpoint exists.

### Phase 1: patient management

Works against today's Backend once it accepts a Parkinson's condition.

| Feature | What it does | Backend endpoint |
|---|---|---|
| Sign in | Email and password through Firebase. Clear messages for a non-hospital email or a missing staff role. | Firebase Auth, then any staff call |
| Patient list | Search, filter by pending / active / ended, page through results. Flags pending patients whose code expired. | `GET /v1/staff/patients` |
| Register patient | Name, phone, monitoring days (1–90, default 30), and for Parkinson's the side it affects more and DBS, each "not known yet" until set. Other diagnosis details come in Phase 2. | `POST /v1/staff/patients` |
| Discharge sheet | Shows the one-time enrollment code and its expiry once, large and printable | Returned by `POST /v1/staff/patients` |
| Patient header | Name, status, monitoring window, whether push notifications are on | `GET /v1/staff/patients/{id}` |
| Session safety | Idle sign-out, sign-out clears all patient data (see [Session rules](#session-rules)) | — |

### Phase 2: monitoring views

| Feature | What it does | Proposed endpoint |
|---|---|---|
| Patient list flags | Filters **All / Needs review / Data issues**. Each patient shows their most important flag, e.g. "Off time up 1.3 h a day", "Dyskinesia 3.1 h a day", "29% of doses not logged", "Watch worn 54% this week" or "Stable against baseline". | `GET /v1/staff/patients` (adds flag and severity) |
| Due today | The patients booked for today, at the top of the list, with whether their visit is not started, in progress or seen. Booked from each visit's next-visit date. | `GET /v1/staff/visits/due` |
| Patient header details | Age, sex, years since diagnosis, predominant side, watch and wrist, last sync, next visit | `GET /v1/staff/patients/{id}` (extended) |
| Overview | What to read before seeing them, first on the patient's page: monitoring day, phone and reminders; the watch's 14-day OFF time, dyskinesia, dose adherence and wear time against the baseline; medicines now; and the last visit's scores and the plan made then | `GET /v1/staff/patients/{id}`, `.../monitoring/summary`, `.../visits` |
| Symptom timeline | One day at a time (today, yesterday, earlier): tremor estimate with the model's uncertainty band, dyskinesia likelihood, the OFF threshold, doses taken, check-ins and a "now" line. Zooms (scroll or pinch, drag to pan) from 10-minute steps for the day down to the model's single 10-second windows, the band then each step's range. A Live toggle has the watch send a minute at a time, scored each minute, and refreshes every 15 s | `GET /v1/staff/patients/{id}/monitoring/days/{day}`, `PUT .../live` |
| Dose response | How symptoms change in the hours after each dose of the main Parkinson's medicine | `GET /v1/staff/patients/{id}/monitoring/dose-response` |
| OFF time trend | Daily OFF time over weeks, against the baseline | `GET /v1/staff/patients/{id}/monitoring/trend` |
| Visits | Each consultation, in clinic or by video. Anyone on the care team starts one and it's saved as it's filled in; a nurse takes the intake, a doctor rates the motor exam, writes the plan and signs, which locks the visit and its note. It holds ON or OFF and the last dose time, MDS-UPDRS Part III total and rest tremor, OFF and dyskinesia hours, Hoehn and Yahr, falls and freezing, lying and standing blood pressure (flags orthostatic hypotension), the yearly AAN checks and the plan. The patient page shows the last visit, a motor score chart and every visit, with the doctor's tremor rating against the watch's estimate at that moment. | `GET/POST /v1/staff/patients/{id}/visits`, `PATCH/DELETE .../visits/{visit_id}`, `POST .../visits/{visit_id}/sign` |
| Clinician notes | Phone calls and general notes from the care team; what happened at a visit is that visit's note. A draft is seen only by its author; a signed note can't be changed or deleted, only added to with an addendum. | `GET/POST /v1/staff/patients/{id}/notes`, `PATCH/DELETE .../notes/{note_id}`, `POST .../notes/{note_id}/addenda` |
| Assistant | A pane on the right that answers questions about the open patient ("what changed since the last visit?") from their data, with a link to each source. Read-only. The model runs behind the Backend (see [decision 13](#13-assistant)); the conversation stays in memory and starts again for each patient. | `POST /v1/staff/patients/{id}/assistant/questions` |
| Visit summary | A one-page summary for the next visit, built from the data above. Not built yet; the overview covers most of it for now (see [decision 11](#11-visit-summary)) | `GET /v1/staff/patients/{id}/visit-summary` |
| Edit patient and care plan | Correct contact details, and record the side Parkinson's affects more and DBS once known. Change the dose schedule, watch wrist, monitoring window and alert thresholds. Every change records who made it and when. | `PATCH /v1/staff/patients/{id}`, `PUT /v1/staff/patients/{id}/care-plan` |
| Messages and check-ins | Read and answer patient messages and call back requests. Ask for an extra check-in now. | `GET /v1/staff/inbox`, `POST /v1/staff/patients/{id}/messages`, `POST /v1/staff/patients/{id}/check-in-requests` |
| Appointments | Patients ask for an appointment from the CareLoop app; the care team books it. An **Appointments** tab (with the number waiting beside it) lists the requests waiting for a booking, urgent first, with **Schedule** and **Close** with a note; then what's booked over the next two weeks, day by day, with **Move** and **Cancel**, and **New appointment** for a follow-up nobody asked for. A patient's page shows their own requests and appointments with the same actions. Booking, scheduling and moving share one calm dialog, after the app's Care tab: who it's with (the patient's usual doctor first, or someone else), a month calendar on the clinic's days (weekends closed) with the day's times as buttons, free or taken and by whom, for the length chosen, the times the patient asked for marked, and an exact time for exceptions; in person or by video, with a free Jitsi room made on request; and a green card showing what the patient will see. Times are the clinic's (labelled when the browser is elsewhere). The Backend refuses to double-book someone (409), shown by the times. Call backs stay in Messages. The app shows bookings on its Care tab and reminds the patient. | Built: `GET /v1/staff/availability`, `GET /v1/staff/doctors`, `GET /v1/staff/appointment-requests`, `GET /v1/staff/patients/{id}/requests`, `POST .../requests/{req}/answer`, `GET /v1/staff/appointments`, `GET/POST /v1/staff/patients/{id}/appointments`, `PATCH .../appointments/{apt}`, `POST .../appointments/{apt}/cancel` |
| End monitoring | Close the monitoring window early | `POST /v1/staff/patients/{id}/end-monitoring` |

### Phase 3: admin area

| Feature | What it does | Proposed endpoint |
|---|---|---|
| Staff accounts | Invite staff, grant or remove `nurse` / `doctor` / `admin`, deactivate accounts | `GET/POST /v1/admin/staff`, `PATCH /v1/admin/staff/{uid}` |
| Patient assignment | Which clinicians see which patients. Not built yet: every clinician sees every patient, as the Backend does today. | `PUT /v1/admin/patients/{id}/assignees` |
| Audit log | Who viewed or changed which patient, and when. Searchable, read-only. | `GET /v1/admin/audit` |
| Monitoring | The scoring model (the inference engine): its status, nightly agreement with check-ins by sex and age, prediction and input drift against the retrain rule, watch-data health, hours scored, every system alert (Cloud Monitoring, CI, drift) with acknowledgement, and every registry version with its test results and bias check. The phones' models and their rollouts are its last tab. | `GET /v1/admin/monitoring/status`, `.../metrics`, `.../scoring`, `.../alerts`, `POST .../alerts/{id}/acknowledge`, `GET .../releases`, `.../drift-reports`; `GET /v1/admin/models`, `POST .../rollout`, `.../rollback` |
| Configuration | Clinic details, monitoring defaults and default alert thresholds. Dose-schedule templates later. | `GET/PUT /v1/admin/settings` |

### Out of scope

- **Training runs themselves** (MLflow keeps them; the Monitoring page links each release to its run) and **infrastructure dashboards** (latency and resources per service stay in Cloud Monitoring).
- Diagnosing Parkinson's. MedNova follows patients who already have a diagnosis.
- Anything patients use. That's AndroidApp.

**Changed 2026-12-01: monitoring dashboards.** This listed drift charts and alert history as out of scope. They're now the admin area's Monitoring page: the numbers were already computed (the Backend's nightly `model_metrics`, the engine's status, the registry's files), and system alerts now reach the Backend as a Pub/Sub push, so admins see the model and its alerts in the product, without a GCP login. It holds no patient data: nightly numbers for groups of 5 or more.

## Screens

| Route | Screen | Phase |
|---|---|---|
| `/sign-in`, `/sign-in/reset` | Sign in; reset a forgotten password | 1 |
| `/patients` | Patient list with flags, next to the open patient, with who is due today first | 1–2 |
| `/patients/new` | Register patient, then the discharge sheet | 1 |
| `/patients/:id` | Patient view: header, the overview, the monitoring charts (symptom timeline, dose response, OFF time trend), appointments, visits, notes, medicines | 1–2 |
| `/patients/:id/visits/:visitId` | A visit in progress, in seven steps: visit, motor exam, daily life and falls, blood pressure, yearly checks, plan and note, then review and sign | 2 |
| `/patients/:id/care-plan` | Edit the dose schedule, wrist, monitoring window and thresholds | 2 |
| `/patients/:id/messages` | Messages and check-in requests for one patient | 2 |
| `/inbox` | Messages and call back requests across all patients | 2 |
| `/appointments` | Appointment requests waiting for a booking, and the next two weeks' appointments | 2 |
| `/admin/staff`, `/admin/audit`, `/admin/models`, `/admin/settings` | Admin area, visible only to admins | 3 |
| `/account` | Who's signed in, role, version, sign out | 1 |

URLs only ever carry the patient's random ID, never a name or phone number.

## How the portal feeds the ML loop

- **Clinician ratings are labels.** Each visit's rest tremor score is a doctor's rating taken at a known time and medication state, which can be compared with what the model predicted for that same time. The portal shows that comparison on every visit. The Backend stores visits with their timestamps, so MLModel can use them to evaluate models and decide retraining.
- **The timeline shows uncertainty.** The shaded band tells clinicians how sure the model is, so a confident wrong estimate and an unsure one look different.
- **Model rollouts are controlled and visible.** The admin area shows which model version each patient's data is scored with, and can roll a version out or back.

## Login and security

### Sign-in flow

1. A staff member opens the portal and lands on `/sign-in`.
2. They sign in with email and password through the Firebase web SDK. Today the Backend only accepts the `password` sign-in method and emails ending in `@mednova-hospital.org` (Backend `app/config.py`).
3. Firebase returns an **ID token**. It lasts one hour, and the SDK refreshes it automatically.
4. Right after sign-in the portal forces one token refresh, so a role that was just granted is included.
5. Every API call sends `Authorization: Bearer <token>`, read fresh from the SDK each time.
6. The Backend checks the token, the sign-in method, the email domain and the role on every call.

| Backend answer | Portal does |
|---|---|
| 401 (not signed in or token invalid) | Signs out and returns to `/sign-in` |
| 403 "Please sign in with your hospital account" | Shows that message on the sign-in page |
| 403 "This account can't use the care portal" | Shows that message. Staff are asked to contact an admin. Patients are pointed to the CareLoop app. |

The portal hides screens a role can't use, but that's only for a smooth experience. **Access control is the Backend's job.**

### Session rules

- **The session lasts only while the tab is open.** Firebase is set to session persistence, so closing the tab signs the user out.
- **Idle sign-out:** after 15 minutes for clinicians and 10 minutes for admins, with a warning 2 minutes before.
- **Sign-out clears everything:** the data cache, in-memory state and the Firebase session.
- **Forgot password** uses Firebase's reset email.

### Admin accounts

- The `admin` role is granted only by another admin. The first admin is set with the Backend script.
- Every admin action goes in the audit log, and nobody can edit that log.
- Admins are the first accounts to get multi-factor authentication when MedNova moves beyond the demo.

### Patient data in the browser

- Patient data lives **only in memory** (the TanStack Query cache). Never in `localStorage`, `sessionStorage` or IndexedDB. The Firebase SDK stores only its own sign-in state. `localStorage` holds four display choices and nothing else: the theme (`mednova.theme`), whether the sidebar is collapsed (`mednova.sidebar`), whether the patient list is folded (`mednova.patient-list`) and whether the assistant is open (`mednova.assistant`). The assistant's conversation is never stored, in `src/lib/preferences.ts`.
- **No names or phone numbers in URLs.** Name search should move from the query string into a request body, which is a Backend change.
- **The one-time code is shown once** after registering a patient, and the portal never stores it. If it's lost, staff generate a new one (needs a Backend endpoint).
- **No patient data in logs, analytics or error reports.** Error reports, once added, are scrubbed before sending, and the portal uses no third-party analytics.
- The printed discharge sheet shows only the patient's name, the code, its expiry and the enrollment steps.

### Web security

- **Security headers**, to be set in the hosting config (`firebase.json`) when deployment is set up:

  | Header | Setting |
  |---|---|
  | `Content-Security-Policy` | Scripts and styles only from our own origin. API calls only to the Backend, Firebase Auth and the error-reporting service. `frame-ancestors 'none'`. |
  | `Strict-Transport-Security` | HTTPS only, including subdomains |
  | `X-Content-Type-Options` | `nosniff` |
  | `Referrer-Policy` | `no-referrer` |
  | `Permissions-Policy` | Camera, microphone and location turned off |

- HTTPS everywhere (Firebase Hosting does this by default).
- React escapes everything it renders. We never use `dangerouslySetInnerHTML`. Chart tooltips are the one place HTML is built, and they escape every value, numbers included.
- **Links never leave the portal.** Links made from data, like the assistant's sources, go only to the portal's own pages; a source kind the portal doesn't know is dropped. After signing in, the portal goes back only to one of its own pages (never `https://…`, `//host` or `/\host`), and not to one the new account can't use.
- The dependency lockfile is committed. Dependabot (npm and GitHub Actions) and `npm audit` run in CI; CodeQL is planned.
- **Nothing from development ships.** `npm run check:build` fails CI if the production build contains the fake API, the demo accounts or password, synthetic patients or source maps.
- **No secrets in the portal.** The Firebase web config is public by design. Anything secret belongs in the Backend.

### What the Backend must enforce

| Need | Why |
|---|---|
| Every permission check, including doctor-only and admin-only actions | The browser can be tampered with. Only the API can enforce access. |
| CORS allow-list | Only the portal's own addresses, per environment. No wildcard. |
| Audit log of staff and admin actions | Who viewed or changed which patient or account, and when |
| Rate limits | Staff and admin endpoints, and code guessing on `/v1/enroll` |

## Error handling

- Every screen has a loading, an empty and an error state.
- Network errors, 5xx responses and rate limits retry twice with backoff, then show an error with **Try again**. Only a real failure to reach the Backend says "Can't reach the server"; any other error is a fault in the portal, isn't retried, and is logged to the console.
- 400 and 409 responses show the Backend's message next to the form field it concerns.
- An app-wide error boundary catches crashes and shows a recovery screen instead of a blank page.
- A banner appears while the browser is offline.
- Charts say clearly when data is missing (watch not worn, phone not synced) instead of drawing a flat line.

## Accessibility and performance

- **WCAG 2.1 AA:** keyboard navigation, visible focus, contrast, labels for screen readers. Automated `axe` checks run on every main page in the end-to-end tests, in light and dark, on a desktop and a phone.
- **Charts don't rely on color alone.** Lines also differ in style, and every chart has a text summary for screen readers.
- **Browsers:** the last two versions of Chrome, Edge, Firefox and Safari. Built for desktop first, and works on phones (checked at 390 px) and tablets. On a phone: the patient list and a patient are one screen at a time; the sidebar, the assistant and editors slide over the page; tables stack each row into a card; nothing scrolls sideways; and form text is 16 px so phones don't zoom in on it.
- **Speed:** each route loads its own code, and the chart library loads only with the patient view. Under 300 KB of JavaScript (gzipped) for the first page, checked in CI by `npm run check:build` (about 230 KB now).

## Environments and deployment

| Environment | Where | Firebase project | API | Deployed from |
|---|---|---|---|---|
| Local | `localhost:5173` (Vite dev server) | Firebase Auth Emulator, or staging | Fake API (MSW) or local Backend (`docker compose`) | — |
| Preview | Firebase Hosting preview channel | Staging | Staging API | Every PR |
| Staging | Firebase Hosting | Staging | Staging API on Cloud Run | Push to `dev` |
| Production | Firebase Hosting | Production | Production API on Cloud Run | Push to `main` |

Settings come from environment variables: `VITE_API_BASE_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_SENTRY_DSN` and `VITE_USE_FAKE_API`. `.env.example` lists them all.

Every address the portal runs on must be allowed in both **the Backend's CORS list** and **Firebase Auth's authorized domains**.

## Repo layout

```text
Careportal/
├── openapi/              the Backend contract (backend.json) and the endpoints proposed to it (proposed.json, PROPOSED.md)
├── src/
│   ├── app/              providers, routes, layout, data-cache settings
│   ├── api/              typed Backend client, error handling, generated/ (never edited by hand)
│   ├── features/         one folder per feature (see Code conventions)
│   │   ├── auth/         sign-in, roles, idle sign-out, route guards
│   │   ├── patients/     list, registration, patient page, medicines, care plan
│   │   ├── monitoring/   summary tiles and the charts
│   │   ├── messages/     inbox and conversations
│   │   ├── visits/       visits (start, fill in, sign), their notes, due today
│   │   ├── assistant/    the assistant pane and its fake answers
│   │   └── admin/        staff, audit log, models, clinic settings
│   ├── pages/            route screens: compose features, own no data logic
│   ├── components/       shared UI pieces: ui/ (the shadcn components), charts/ (the chart wrapper), states/ (loading, empty and error, with the dose ring), the theme button and the sign-in wallpaper
│   ├── hooks/            small React hooks (tab title, online status, debounce, media queries, theme)
│   ├── lib/              formatting and error helpers, the theme, and display choices saved in the browser
│   ├── mocks/            the fake API and fake sign-in: accounts, audit log, clinic settings, shared helpers (features add their own handlers)
│   ├── styles/           shadcn's base styles (an unchanged copy)
│   ├── test/             test setup and render helpers
│   └── config.ts         every setting, read once from VITE_* variables
├── e2e/                  Playwright end-to-end and accessibility tests
├── scripts/              check-build.mjs: what the production build may contain, and its size
├── firebase.json         hosting config and security headers (comes with deployment)
├── .env.example
└── package.json, vite.config.ts, playwright.config.ts, tsconfig.json
```

Tests sit next to the code they test (`*.test.ts(x)`). The tests that cut across the app (access, privacy, injection) are in `src/app/`. Playwright end-to-end tests are in `e2e/`.

## Code conventions

The Backend is still changing, so the code is arranged to absorb change in one place at a time.

**Each feature is a folder** under `src/features/`, with the same shape:

```text
features/patients/
├── model/       the portal's own types and pure rules (flags, filters, wording). No React, no API.
├── api/         mappers.ts (Backend shapes → our types), <feature>Api.ts (calls), queries.ts (cache keys + hooks)
├── components/  the feature's UI. Only the top-level container touches data hooks.
├── mocks/       synthetic fixtures + fake API handlers that behave like the real endpoints
└── index.ts     the feature's public entry point. Code outside the feature imports from here only.
```

**Rules:**

| Rule | Why |
|---|---|
| Screens use the portal's own types (`fullName`), never the Backend's (`full_name`). Only `api/mappers.ts` knows both. | A renamed or re-typed Backend field is fixed in one mapper. |
| Only a feature's `<feature>Api.ts` knows its URLs, and every call goes through a typed client: `backend` for what the Backend has, `proposedBackend` for what's proposed. | A changed path or parameter is a build error in one file. |
| Things that grow (flag kinds, filters, nav items) are **registries**: a list or object with one entry per item. | Adding one means adding an entry, not editing `if` statements across components. |
| Unknown values from the Backend get a safe fallback (e.g. an unknown flag kind shows as "Needs review"). | The Backend can add things before the portal supports them, without breaking it. |
| Fields the Backend doesn't send yet are **optional**, live in `Proposed…Fields` types, and are listed in `openapi/PROPOSED.md`. | The same code works against the fake API and today's real Backend. |
| A proposed endpoint the Backend hasn't built (FastAPI's own 404 "Not Found", or a 405) becomes a `NotAvailableError`, and `ErrorState` shows "Not available yet" with nothing to retry. Only `proposedBackend` does this; a built endpoint's 404 stays an error. | Against today's Backend, unbuilt parts look unfinished, not broken, and switch on by themselves once built. |
| Fixtures are typed with the Backend's generated types, and handlers copy the real endpoint's behaviour, including its validation errors (same wording as FastAPI). | The fake API can't quietly drift from the real one. |
| The fake API keeps its data in an in-memory store (`mocks/fakeDb.ts`), so writes show up in later reads. Tests reset it after each test; a page reload resets it in development. | Forms and the screens that read their results can be built and tested end to end. |
| After a write, mutation hooks update or invalidate the affected queries (`patientKeys`). | Screens never show data older than the user's own change. |
| Components take only the props they use (`patient: Pick<PatientSummary, 'flag' \| 'status'>`). | They stay reusable and their tests stay small. |
| No speculative abstractions: no base classes, containers or one-implementation interfaces. | Every layer has to earn its place. |

**Tests per layer:** model rules as plain unit tests, mappers against exact Backend rows, the API module against the fake API, and the screen through the real app (`renderRoute`), including a case with **today's** Backend response (no proposed fields).

## Testing

| Level | Tool | Covers |
|---|---|---|
| Unit | Vitest | Formatting, baseline comparisons, validation schemas, idle-timer logic |
| Component | React Testing Library + MSW (fake API) | Each screen's loading, empty, error and success states. Form validation. Backend error messages. Role-based visibility. |
| Charts | Vitest with chart options as data | The timeline's series, bands, dose markers and missing-data gaps come out right for given inputs |
| Security | Vitest + the fake API | See below |
| End-to-end | Playwright + axe, in Chromium on a desktop and a phone (Pixel 7) | Signing in and out, finding a patient, starting and discarding a visit, replying to a patient, role access, nothing scrolling sideways, and WCAG 2.1 AA on every main page in light and dark |
| Contract | Generated types + the TypeScript compiler | A Backend API change that breaks the portal fails the build |

**Security tests:**

| What | Where |
|---|---|
| Every page, for every role: clinicians can't open the admin area, admins can't open patient pages, and the portal doesn't even ask for data the role can't see. Signed out, every page goes to sign-in without one API call. | `src/app/access.test.tsx` |
| Every staff and admin endpoint in both contracts refuses no token, forged or malformed tokens, turned-off accounts, the wrong role and accounts with no role, with the same message whatever the reason. New endpoints are picked up from the contracts. | `src/mocks/auth.test.ts` |
| No patient names or phone numbers in browser storage, cookies, page addresses, tab titles, request addresses or the console, through a session that touches every kind of patient data. Signing out, an idle sign-out and an expired session each drop every patient from memory, and the back button doesn't bring one back. | `src/app/privacy.test.tsx` |
| HTML and scripts in names, patient messages, assistant answers and Backend error messages show as text and never run; links from data stay in the portal; chart tooltips escape every value. | `src/app/injection.test.tsx` |
| Returning after sign-in: never to another site, never to a page the account can't use. | `returnPath.test.ts`, `access.test.tsx` |
| The token goes with every call, fresh each time, only in the `Authorization` header, and not once signed out. | `src/api/client.test.ts` |
| A production build never uses the fake API or the demo accounts, and won't start without the Backend's address. | `src/config.test.ts`, `src/app/authClient.test.ts` |
| Five wrong passwords lock the account; error messages never show internal details; a password reset says the same whether or not the account exists. | `src/pages/SignInPage.test.tsx` |
| The same in a real browser: sign-in redirects, admins typing a patient's address, storage after a session, a reload against a new window, and a script in a message. | `e2e/security.spec.ts` |

**Coverage:** `npm run test:coverage` measures the code that ships (not the fake API, tests, generated types or the shadcn components) and fails CI under 90% of statements, 84% of branches, 89% of functions and 91% of lines. Sign-in (`features/auth`) and the API client (`api/`) have higher floors. It's at about 93% of statements and 87% of branches now.

Tests use synthetic data only (each feature's fixtures, in its `mocks/`), never real or MJFF data.

## Observability

- **Planned:** front-end errors go to Sentry, with patient data scrubbed before sending, and page-load metrics (Web Vitals) with them. Until then, faults in the portal are logged to the browser's console.
- Every build shows its version and commit on the Account screen, so a bug report maps to exact code.

## Backend work this depends on

To agree with the Backend owner before building the matching screens.

| Need | Why | Phase |
|---|---|---|
| CORS middleware for the portal's addresses | **Blocking.** Without it the browser refuses every API call. | 1 |
| A Parkinson's condition and pack | Today the API only accepts heart failure, hypertension and type 2 diabetes (`app/schemas.py`, `packs/`) | 1 |
| Name search in a request body (e.g. `POST /v1/staff/patients/search`) | Keeps names out of URLs and server logs | 1 |
| Generate a new code (e.g. `POST /v1/staff/patients/{id}/new-code`) | Codes are shown once. Staff need a way to replace a lost one. | 1 |
| Who am I (`GET /v1/staff/me`) | Show the signed-in name and role, and which screens to offer | 1 |
| Monitoring, visits, notes, messages, care plan, due today and assistant endpoints | See [Phase 2](#phase-2-monitoring-views) and [openapi/PROPOSED.md](openapi/PROPOSED.md) | 2 |
| `admin` role and admin endpoints (roles set through the Firebase Admin SDK) | See [Phase 3](#phase-3-admin-area) | 3 |
| Audit log and rate limits | See [What the Backend must enforce](#what-the-backend-must-enforce) | 2–3 |

## Technical decisions

### 1. Web framework

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| Next.js (React) | The standard choice for dashboards. Huge ecosystem. Server rendering. | TypeScript is another language for the team |
| **React + Vite** | Simpler than Next.js | No server rendering. We set up routing ourselves. |
| Flutter Web | One framework if we later add other apps | Shares no code with the Java patient app. Weaker for data-heavy dashboards. Slower first load. |
| Streamlit (Python) | Fastest to build. Python. | Hard to make production grade: login, custom UI, many users |

**Decision:** React + TypeScript, built with Vite, as a single-page app. Routing with React Router.
**Why:** The portal is a signed-in internal tool, so server rendering and SEO add nothing. The Backend is already a separate API, so Next.js would add a server to run and secure for no benefit. Vite bundles the app into files the browser downloads once, which are cheap and simple to host. The app then does all its work live against the API. TypeScript catches API mismatches at build time.

### 2. Charts

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| Recharts | Simple, React-native | Slows down with a lot of points |
| **Apache ECharts** | Handles long time series well. Zoom built in. | Bigger library |
| Plotly | Interactive. Also available in Python. | Heavy |

**Decision:** Apache ECharts, loaded only with the patient view.
**Why:** The symptom timeline combines a tremor line with a shaded uncertainty band, a second dyskinesia panel, dose and check-in markers, a threshold line and a "now" line, over a day of 10-second estimates. ECharts does all of that in one chart and stays smooth at that size. Loading it only with the patient view keeps the first page fast.

_Update · 2026-10-21:_ Built, with these details:

- **ECharts 6, only the parts used** (line, bar, scatter, grid, tooltip, mark lines), drawn as **SVG**. It's one chunk of 186 KB gzipped, loaded with the first chart. The patient list's JavaScript is about 175 KB gzipped, under the 300 KB target. The patient and account pages load on first use too.
- **Each chart's options are built by a plain function** (`src/features/monitoring/charts/`) from the portal's own types, so they're tested as data. A small wrapper (`src/components/charts/EChart.tsx`) creates, resizes and disposes the chart.
- **Colours are fixed hex values per light and dark mode** (`src/components/charts/theme.ts`), checked for colour-blind separation. ECharts can't read the CSS variables (`oklch()`).
- **Every chart has a legend, a one-sentence summary for screen readers and a "Show as table" view.** Reference lines (OFF threshold, first-week average) are named in the legend rather than labelled on the chart, where labels collided with the data.

### 3. Hosting

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| Cloud Run | Same platform as the Backend. Supports server rendering. | We manage a container |
| **Firebase Hosting** | Free. Serves the app's files over a CDN with HTTPS. | Can't run server code (we don't need any; the Backend does that) |

**Decision:** Firebase Hosting, with separate staging and production projects and a preview for every PR.
**Why:** Hosting only has to deliver the app's code. All live data comes from the Backend API, so Firebase Hosting fits exactly, with HTTPS and a CDN included. We already use Firebase for login. Security headers live in `firebase.json`, and PR previews let reviewers click through changes before merging.

### 4. Login

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| **Firebase Auth web SDK** | Same accounts and tokens the Backend already checks. Handles passwords, resets and token refresh. | Google-specific |
| Our own login | Full control | We'd store passwords and own the security risk |

**Decision:** Firebase Auth web SDK with email and password, session-only persistence and idle sign-out. Hospital single sign-on and multi-factor authentication come later.
**Why:** The Backend already verifies Firebase tokens and staff rules (sign-in method, hospital domain, role), so the portal only has to sign people in. Adding hospital single sign-on later is a configuration change in Firebase and the Backend, not a rewrite. Multi-factor authentication needs Firebase's paid Identity Platform upgrade, so it's planned for real deployment, starting with admins.

_Update · 2026-10-21:_ Sign-in is built against an interface, with a fake behind it for now:

- **The app depends on an `AuthClient` interface** (`src/features/auth/model/authClient.ts`), never on Firebase. Development and tests use a fake one (`src/mocks/fakeAuthClient.ts`) with demo accounts; it never ships. **The Firebase client is the next step**: it needs the Firebase project's web app settings (API key, auth domain, project and app IDs), which aren't in any repo yet. Until then a build without the fake API refuses sign-in with a clear message.
- **Every API call sends the token**, read fresh from the client each time (`src/api/accessToken.ts`, an openapi-fetch middleware).
- **The fake API checks tokens like the Backend's `current_staff`**: 401 "Missing or invalid sign-in.", then 403 for a non-hospital email or a missing role, with the same messages. A 401 anywhere signs the user out and says the session ended.
- **The portal checks the hospital domain and the role at sign-in** too, so a personal address or an account without a role gets a clear message instead of a portal whose every call fails.
- **Roles decide what's shown:** clinicians get the patient pages; admins only the admin area, and a plain explanation if they open a patient page. Routes are guarded, and the navigation shows only what the role can use.
- **Idle sign-out** after 15 minutes (10 for admins) with a warning and countdown 2 minutes before. Signing out, for any reason, clears the data cache.

_Update · 2026-11-10:_ The Firebase client is built (`src/features/auth/firebaseAuthClient.ts`, connected to the SDK in `firebase.ts`), and tested in a browser against the real Backend and the team's Firebase project:

- **It's used when all four `VITE_FIREBASE_*` settings are set** and the fake API is off. With none set, sign-in says it isn't set up; with some set, the portal won't start, and names what's missing.
- **The role comes from the token's `role` claim**, and only for the `password` sign-in method, as the Backend requires. A patient's Google or anonymous sign-in gets no role, so it goes no further than the Backend would let it.
- **Session persistence:** Firebase keeps the sign-in in `sessionStorage` for that tab only. It survives a reload and ends when the tab closes.
- **A token Firebase refuses for good** (account turned off, sessions revoked) ends the session and says so; **no network** only fails that call, without signing out.
- **Every Firebase error has a plain message**, and a wrong email gets the same one as a wrong password, so accounts can't be probed. Setup problems are logged for whoever runs the portal, never with the password.
- **Only `@firebase/app` and `@firebase/auth`**, pinned. The whole `firebase` package brings in Firestore's gRPC, which fails the production dependency audit, and the portal uses none of it. The SDK loads only when Firebase is set up.

### 5. API client

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| **Types generated from the OpenAPI spec (openapi-typescript)** | Small. Types always match the Backend. | Needs a step to regenerate |
| Full generated SDK (OpenAPI Generator) | Ready-made functions | Large, awkward generated code |
| Hand-written calls | No tooling | Drifts from the API silently |

**Decision:** openapi-typescript generates types from the Backend's `/openapi.json`, a small typed `fetch` wrapper makes the calls, and TanStack Query handles caching, retries and loading states.
**Why:** FastAPI publishes the spec automatically, so generated types cost almost nothing and turn API changes into build errors. TanStack Query keeps data in memory only, which matches the data rules, and it gives retries and loading states for free.

_Update · 2026-10-21:_ Built, with these details:

- **The contract is a committed snapshot**, `openapi/backend.json`, exported from the Backend's code. It currently comes from Dhruv's branch, which is the newest Backend work. `openapi/README.md` records the source commit and the update steps, and CI fails if the generated types don't match it.
- **openapi-fetch** (by the openapi-typescript authors) makes the calls instead of a hand-written wrapper. It checks every path, parameter and response against the contract. `unwrap()` turns error responses into an `ApiError` with the Backend's own message, and leaves network failures as they are for the retry policy.
- **The client looks up `fetch` on every call**, so the fake API and any monitoring tools that wrap `fetch` are always used, even if they start after the client is created.
- **openapi-typescript runs through `npx`, pinned to 7.13.0, instead of being installed.** It only supports TypeScript 5, and installing it would mean switching off peer-dependency checks for the whole project. It's only a code generator, and our TypeScript 6 compiler checks what it produces.
- **The fake API is MSW 3**, working at the network level, so app code is identical with fake and real data. Tests fail on any request without a fake handler. In development it starts before the first render, gives up after 5 seconds with a clear console message, and never blocks the page. The worker script is served only by the development server and never copied into a production build.
- **Endpoints the Backend doesn't have yet are typed too.** They're defined in `openapi/proposed.json` and called through a second client, `proposedBackend`, with the same checks. When the Backend builds one, its call moves to `backend` and the compiler checks the real endpoint against the proposal. See `openapi/PROPOSED.md`.
- **The fake monitoring data is simulated** from a small model of levodopa doses: OFF before the first dose, ON after about 40 minutes, wearing off, peak-dose dyskinesia, gaps when the watch is off. It's seeded per patient and day, so it's the same on every load, and each patient's numbers match their flag in the list. Tests run in UTC, so dates and times come out the same on every machine.
- **Settings live in `src/config.ts`.** It's the only place that reads `import.meta.env`, and a production build without `VITE_API_BASE_URL` fails at startup with a clear message.

### 6. CI checks

_Decided · Owner: Sam Selvaraj · Date: 2026-10-12_

**Decision:** GitHub Actions runs a secret scan, a data file guard and Markdown lint on every PR and every push to `dev` or `main`. Language checks get added once the stack is chosen.
**Why:** Everyone with access to a repo sees everything in it, and the project handles licensed health data, so a leaked key or committed data is the most costly mistake we could make. These checks don't depend on the undecided stack. GitHub Actions is built into GitHub and covered in the course.

_Update · 2026-10-19:_ Once the app code lands, CI also runs ESLint, the TypeScript type-check, Vitest, the production build with the JavaScript size check, `npm audit` and Playwright end-to-end tests, then deploys a Firebase preview. A push to `dev` deploys to staging, and a push to `main` deploys to production.

_Update · 2026-10-21:_ The app setup landed. The App checks job runs Prettier, oxlint, the type-check, Vitest, the production build and `npm audit` for production dependencies. Checks now run on pushes to **every** branch, not just `dev` and `main`, because work happens on personal branches without PRs. Playwright, the size check and deployments come with later steps.

_Update · 2026-10-21, later:_ The App checks job now runs the tests with coverage thresholds, and checks the production build for anything from development and for its size. A second job, **End-to-end and accessibility**, runs the Playwright tests with axe in Chromium, on a desktop and a phone, and keeps the report and traces when one fails. Deployments still come later.

- **oxlint instead of ESLint.** The current Vite template ships oxlint. It fills the same role, runs much faster, and has the React, TypeScript, accessibility (jsx-a11y), import and Vitest rules built in, so there are fewer packages to maintain. Warnings fail CI (`--deny-warnings`).
- **Three rules are adjusted on purpose** in `.oxlintrc.json`: `react-in-jsx-scope` is off (it predates React's automatic JSX runtime), `prefer-tag-over-role` is off (`role="status"` is the standard ARIA pattern for loading and offline notices, and `<output>` is meant for calculation results), and the build-time constants `__APP_VERSION__` and `__GIT_COMMIT__` are allowed despite their underscores.

### 7. UI components

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| **Mantine** | Tables, forms, date pickers, modals and notifications included. Good accessibility. | Its own styling system |
| shadcn/ui + Tailwind | Very flexible. Popular. | We assemble and maintain each component ourselves |
| Material UI | Mature | Heavy, and looks like every other Google app |

**Decision:** Mantine.
**Why:** A small team gets production-quality tables, forms and dialogs without building them, and accessibility is handled in the components.

_Replaced · 2026-10-21 · Owner: Sam Selvaraj_

| Option | Good | Bad |
|---|---|---|
| Mantine | Biggest set of ready components. Fast to build with. | Looks recognisably "Mantine" without custom theming. Small core team. |
| **shadcn/ui on Radix, with Tailwind CSS** | Modern look by default, closest to the target design. We own every component's code. Radix handles accessibility (focus, keyboard, ARIA). | We maintain the copied components ourselves |
| Material UI | Biggest ecosystem, company-backed | Heavy, and looks like Google's Material Design unless restyled |

**Decision:** shadcn/ui (Nova preset) on Radix primitives, styled with Tailwind CSS 4. Lucide icons, the Geist font bundled with the app, MedNova violet as the primary colour.
**Why:** The portal is shown to clinicians, graders and Expo judges, and shadcn gives the most modern look with the least theming work. Owning the component code means nothing breaks on a library upgrade we didn't choose. We switched while only the app shell existed, so it cost about ten files.

How it's set up:

- **Components live in `src/components/ui/`.** They're added with `npx shadcn@4.22.1 add <name>`. The CLI isn't installed: it runs on demand, which keeps its dependencies (with a known vulnerable glob library) out of the project.
- **shadcn's base styles are a copy** in `src/styles/shadcn.css`, unchanged from v4.22.1 and excluded from Prettier, so an update is a clean copy-paste.
- **We fixed one generated file:** `src/hooks/use-mobile.ts` set state inside an effect, causing an extra render. It now uses `useSyncExternalStore`.
- **Dark mode follows the operating system, unless a theme is chosen** with the theme button in the header, which cycles match the system, light and dark. The sign-in pages look the same in every theme: MedNova green behind a light card (`data-theme="light"` keeps a part of the page light). The choice sets `data-theme` on `<html>` from the app's own module before the first render, so there's no inline script for the security policy to allow. Each colour token holds both values in `light-dark()`, so there's one list of tokens, not two.
- **Lint:** the `ui/` folder may export helpers next to components (`buttonVariants`) and shadow names, which shadcn does by design. Every correctness rule still applies there.
- **Prettier sorts Tailwind classes** (`prettier-plugin-tailwindcss`), so class lists stay in one consistent order.

_Update · 2026-10-21 · Owner: Sam Selvaraj:_ the portal now follows the Careportal design system (reviewed as a design page before it went into code):

- **Brand colour is MedNova clinical green** (`#0e7a4f`, `#5ed4a0` in dark mode), replacing violet. Neutrals lean slightly green toward it. Every text colour is 4.5:1 or more on its surface, in both themes. The tokens are in `src/index.css`; components use them through Tailwind (`text-primary`, `text-warning`, `bg-destructive`), never fixed colour classes.
- **Colour is for what needs a look.** Red is needs review, amber is a data issue. Stable gets no colour, now that green is the brand. Each state is also a shape (`FlagMark`: diamond, triangle, check, empty ring), so it reads without colour.
- **The font is Atkinson Hyperlegible Next**, with its mono for codes and IDs, from the Braille Institute: letters that look alike (1 l I, O 0) don't, which matters for doses and enrollment codes. Bundled with the app, like Geist was.
- **The logo is the dose ring:** a 24-hour dial, the day so far in bold, breaks at each dose, a dot at now and the symptom line inside. Below 24 px it switches to a solid cut (`src/app/BrandMark.tsx`, `public/favicon.svg`).
- **The ring does two jobs besides the logo** (`src/components/states/rings.tsx`). Loading: the bold arc going round the faint ring, like the day passing, still for anyone who asks for reduced motion. Nothing recorded yet (no watch data, no messages): the faint ring with its dose breaks and no symptom line. Not for errors or "not found".
- **Chart colours are unchanged** (tremor violet, dyskinesia pink, doses amber), so they never clash with the brand or the status colours.

### 8. Forms and validation

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

**Decision:** Mantine's form handling, with validation rules that mirror the Backend's (for example 1–90 monitoring days). A schema library (zod) is added only if forms get complex.
**Why:** Staff get instant feedback, and the Backend still validates everything. Its error messages are shown when they differ.

_Replaced · 2026-10-21 · Owner: Sam Selvaraj_

**Decision:** react-hook-form with zod schemas, through shadcn's form components, added with the first form. Schemas mirror the Backend's rules.
**Why:** Mantine is gone (see decision 7). react-hook-form and zod are what shadcn's form components are built on, and a zod schema keeps each form's rules in one typed place.

_Update · 2026-10-21:_ The first form (editing medicines) is built without them, for now. Its rules are one plain, typed function (`src/features/patients/model/prescriptionForm.ts`) with its own unit tests, and React state holds the rows. That covered everything the form needed without two new libraries. Revisit with the register-patient form: if a second form repeats the same plumbing (touched fields, error focus, submit state), add react-hook-form and zod then and move this form over.

_Update · 2026-10-21:_ The register-patient and sign-in forms are built the same way. The shared part turned out to be one small helper (`src/lib/forms.ts`: show the errors, then focus the first one), so the libraries still aren't needed. Each form's rules stay in one typed function with unit tests (`model/registrationForm.ts`, `model/prescriptionForm.ts`). Revisit if a form needs field-level touched state or async validation.

### 9. Error tracking

_Decided · Owner: Sam Selvaraj · Date: 2026-10-19_

| Option | Good | Bad |
|---|---|---|
| **Sentry** | Browser errors with stack traces and release tracking. Free tier. | Third-party service, so data must be scrubbed |
| Google Cloud Error Reporting | Same cloud as the Backend | No official browser SDK |
| None | Nothing to set up | Bugs found only when users report them |

**Decision:** Sentry, added before the first real deployment, with request bodies, query strings and user details removed before sending.
**Why:** It's the simplest way to see front-end crashes in production and tie them to a release. Scrubbing keeps patient data out of a third-party service.

### 10. Admin area

_Decided · Owner: Sam Selvaraj · Date: 2026-10-20_

| Option | Good | Bad |
|---|---|---|
| **An `/admin` area inside Careportal** | One codebase, one login, one deployment, shared components | Admin code ships to every user's browser (harmless, since the Backend enforces access) |
| A separate admin app | Can sit at its own address, e.g. behind a VPN | Twice the setup, deployment and maintenance |

**Decision:** An admin area inside Careportal, shown only to the `admin` role.
**Why:** It's the simplest option, and it's just as secure, because every admin endpoint checks the role in the Backend. Splitting it out is only worth it if admins become a different audience, such as platform operators managing many clinics.

### 11. Visit summary

_Decided · Owner: Sam Selvaraj · Date: 2026-10-20_

| Option | Good | Bad |
|---|---|---|
| **Template-based summary** | Accurate, instant, private, easy to test | Fixed wording |
| Hosted LLM | Natural wording | Patient data leaves our systems. Not allowed for MJFF-derived data. Can state things the data doesn't support. |
| Local LLM | Natural wording, data stays with us | Needs a model server. Still needs checking for invented facts. |

**Decision:** Start with a template-based summary built by the Backend, for example "OFF time 3.5 h a day, up 1.3 h on the 14-day baseline. Doses logged 100% on schedule. Watch worn 92% of waking hours."
**Why:** A summary a doctor reads before a visit has to be exactly right. Templates fill in real numbers and nothing else, and they keep patient data inside our systems. A local model can be tried later on top of the same numbers.

### 12. Visits and notes

_Decided · Owner: Sam Selvaraj · Date: 2026-10-21_

| Option | Good | Bad |
|---|---|---|
| **Structured visit record plus free-text notes** | Scores can be charted, compared with the watch and used as labels. Notes hold what doesn't fit a field. | Two things to build |
| Free-text notes only | Simplest | Nothing to chart or check the model against |
| The full MDS-UPDRS in the portal | Every item recorded | The scale's wording belongs to the MDS and needs a licence. Slow to fill in at every visit. |

**Decision:** A visit records the totals and the few items clinicians follow over time, from the MDS-UPDRS (Parts III and IV), Hoehn and Yahr and the AAN 2020 Parkinson's quality measures. The visit's note is part of the visit, so a visit's scores and write-up are read together. A visit is started by anyone on the care team and signed by a doctor, as clinics run: the nurse takes the intake, the doctor examines. Other notes (phone calls, general) are separate, signed by their author, and never changed after signing: corrections go in an addendum.
**Why:** Totals are what clinicians compare between visits, and the rest tremor score taken with the time and ON/OFF state is the label MLModel needs. Signed notes that can't be edited are the usual rule for clinical records, so the record shows what was known when.

### 13. Assistant

_Decided · Owner: Sam Selvaraj · Date: 2026-10-21_

| Option | Good | Bad |
|---|---|---|
| **Read-only answers from the patient's data, model behind the Backend** | Patient data stays inside MedNova. Every answer is checkable against its sources. Nothing changes without a clinician. | Needs a Backend endpoint and a model there |
| A hosted model called from the browser | Quick to build | Patient data leaves our systems; not allowed for MJFF-derived data (decision 11) |
| An agent that also writes notes or changes plans | Saves typing | A wrong action reaches the record; needs review and sign-off flows first |

**Decision:** A pane that answers questions about the open patient, from their data only, with sources, through a Backend endpoint. It doesn't write anything.
**Why:** A clinician needs to trust and check an answer before acting on it, and the data must stay with us. Drafting, such as a visit note, can come later, still behind a clinician's signature.

## Open questions

- **Who is the admin?** A clinic manager setting up staff, or our team running the platform and models? If both, split the role into `clinic_admin` and `platform_admin`.
- **Model controls.** Should rollout and rollback live in the admin area as planned, or only in a separate MLOps tool?
- **Doctor-only actions.** Is recording visits and changing the dose schedule doctor-only, as planned? The proposed visits endpoint assumes so; nurses can still write notes.
- **Who sees which patients.** Today every staff member sees every patient. Should staff only see patients assigned to them?
- **Clinical scales.** MDS-UPDRS and NMSQ belong to the Movement Disorder Society. Check whether recording their totals in the portal needs permission, as building the questionnaires in would.
- **Backend and app scope.** The Backend and AndroidApp are built around heart failure, hypertension and type 2 diabetes. They need to move to Parkinson's for these views to have real data.
