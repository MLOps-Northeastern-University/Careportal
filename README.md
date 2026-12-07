<p align="center">
  <img src="docs/images/mednova-mark.svg" width="72" alt="The MedNova mark: a green tile with a 24-hour dose ring and a symptom line inside">
</p>

<h1 align="center">Careportal</h1>

The clinician and admin web portal for MedNova, our Parkinson's monitoring system. Neurologists and nurses use it to follow each patient's symptoms between visits and adjust their care. Admins use it to manage staff, audit access and control model rollouts.

> **Status:** live at <https://mednova-portal.web.app> (see [Hosting](#hosting)), against the deployed Backend, with staff signing in through Firebase. Every screen also works against the fake API with synthetic data, on desktop and on phones, in light and dark: sign-in with demo accounts; the patient list with who is due today, and archived patients; registration and the discharge sheet; the patient page (an overview first, then the symptom timeline, raw movement, check-ins, visits, notes and medicines); visits started by anyone on the care team and signed by a doctor; messages and the inbox; appointments; notifications of answered check-ins; the care plan; and the admin area (staff, audit log, Monitoring with the phone models' rollouts, settings). Every Backend endpoint a screen uses is connected and faked. Two the portal still needs (alerts, and a new enrollment code) are proposed in [openapi/PROPOSED.md](openapi/PROPOSED.md), with their definitions in `openapi/proposed.json`.

## What this repo does

- Registers patients and prints their one-time enrollment code
- Lists patients with flags for who needs review or has data problems
- Shows each patient's daily OFF time, dyskinesia, dose adherence and watch wear time against their baseline
- Shows a symptom timeline (OFF likelihood, dyskinesia and tremor each on its own scale, sleep, doses taken late or skipped, the patient's check-in answers) that zooms from a week down to the model's single 10-second windows, with a Live mode that streams the watch a minute at a time; dose response and OFF time trends
- Shows the watch's raw movement (X, Y and Z in g, from the last 30 minutes to a week) and every chunk it sent, under the timeline
- Shows who is due to be seen today, and an overview of each patient to read before seeing them
- Runs each visit: anyone on the care team starts it and takes the intake, a doctor rates the motor exam, writes the plan and signs. Compares the doctor's tremor rating with the watch's
- Keeps the care team's notes: each visit's own note, plus phone and general notes (drafts only the author sees, signed notes with addenda)
- Messages patients, and books the appointments they ask for from the app
- Notifies the care team of each check-in a patient answers, opening on that patient, with a Check-ins panel that puts every answer beside the watch's estimate
- Archives and restores patients, and lets a doctor delete an archived patient for good
- Lets admins manage staff accounts and roles, read the audit log, roll the phone models out or back, and follow the scoring model on a Monitoring page: its status, agreement with check-ins by group, drift on each output against the retrain rule, watch-data health, every system alert, and every release with its test results

## Screenshots

All data in the portal is synthetic.

**Signing in**, with the demo accounts the development build offers:

![The Careportal sign-in page: on the left, what the portal does and an example day of tremor and dyskinesia with doses and OFF time; on the right, the sign-in card](docs/images/sign-in.png)

**A patient**, as a doctor sees them: who is due today and the patient list on the left, the patient's overview in the middle (the watch's last 14 days, medicines now, the last visit and its plan), and the assistant on the right answering a question with its sources. The screenshot is from before 2026-12-03, when the Notifications pane replaced the assistant.

![The patient page for Daniel Okafor: the patient list with who is due today, the overview with OFF time, dyskinesia, dose adherence and wear time, medicines and the last visit, and the assistant pane answering what changed since the last visit](docs/images/patient.png)

## The MedNova mark

<img src="docs/images/mednova-mark.svg" width="88" alt="The MedNova mark on its green tile"> <img src="docs/images/mednova-mark-light.svg" width="88" alt="The MedNova mark in green on white">

A **dose ring**: a 24-hour dial with midnight at the top. The bold arc is the day so far, the breaks are the doses, the dot is now, and the line inside is that day's symptoms.

- **Green tile** for the app icon and on dark or neutral backgrounds. **Green on white** for white backgrounds and paper, such as the printed discharge sheet, reports and slides.
- **Below about 24 px** the faint part of the ring can't be seen, so a solid version is used instead: the favicon ([public/favicon.svg](public/favicon.svg)).
- **The ring on its own** is the loading indicator (the arc going round, like the day passing) and the "nothing recorded yet" empty state (the faint ring with no symptom line).
- The artwork is in [src/app/BrandMark.tsx](src/app/BrandMark.tsx); the files here are copies of it for documents.

## Related repos

| Repo | Role |
|---|---|
| [AndroidApp](https://github.com/MLOps-Northeastern-University/AndroidApp) | Patient app (native Android, Java) |
| [Backend](https://github.com/MLOps-Northeastern-University/Backend) | API this portal reads from |
| **Careportal** | This repo |
| [MLModel](https://github.com/MLOps-Northeastern-University/MLModel) | Data and model pipelines |

## Architecture

The options we considered for each technical choice and why we picked the one we did: [ARCHITECTURE.md](ARCHITECTURE.md).

**Stack:** React and TypeScript, built with Vite. shadcn/ui components (on Radix) styled with Tailwind CSS, React Router for pages, TanStack Query for API data, Apache ECharts for charts, and the Firebase web SDK for sign-in (only `@firebase/app` and `@firebase/auth`, not the whole `firebase` package, which brings in Firestore and its server-side dependencies). The fake API is Mock Service Worker. Tests use Vitest and Testing Library.

UI components live in `src/components/ui/` and are our own code. To add one, run `npx shadcn@4.22.1 add <name>` (for example `table`), then format with `npm run format`.

## Getting started

You need Node.js 24 (the version is pinned in `.nvmrc`).

```bash
npm ci        # install the exact versions in package-lock.json
npm run dev   # start the portal at http://localhost:5173
```

## Running tests

```bash
npm test             # run all tests once
npm run test:watch   # rerun tests as you edit
npm run check        # what the App checks in CI run: format, lint, type-check, tests with coverage, build, build check
npm run test:e2e     # end-to-end and accessibility tests in a browser (first: npx playwright install chromium)
```

Run `npm run check` before you commit. If it passes locally, the App checks in CI pass too. CI also runs `npm run test:e2e`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with instant reload |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint with oxlint, including accessibility rules |
| `npm run typecheck` | TypeScript type-check |
| `npm run format` | Format all code with Prettier |
| `npm run test:coverage` | Run the tests and fail under the coverage thresholds; the report is in `coverage/` |
| `npm run test:e2e` | Playwright end-to-end and axe accessibility tests, on a desktop and a phone, against the fake API |
| `npm run check:build` | After a build: fail if `dist/` has anything from development (fake API, demo accounts, synthetic patients, source maps), or the first page is over 300 KB of JavaScript gzipped |
| `npm run gen:api` | Regenerate the API types from `openapi/backend.json` and `openapi/proposed.json` |

## Configuration

Settings come from `VITE_*` environment variables, listed in [.env.example](.env.example). Copy it to `.env.local` to change them. Never commit real secrets.

| Setting | Default | What it does |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` in development | The Backend's address. Required for production builds. |
| `VITE_USE_FAKE_API` | `true` in development | Answers API calls with the fake API in `src/mocks`, so no Backend is needed, and signs in with demo accounts: `nurse@`, `doctor@` or `admin@mednova-hospital.org`, password `mednova-demo` (`newstaff@` has no role yet and `former@` is turned off, to try those cases). Set to `false` to use a real Backend. Production builds never include the fake API. |
| `VITE_STAFF_EMAIL_DOMAINS` | `mednova-hospital.org` | Email domains staff sign in with, separated by commas. Must match the Backend's `STAFF_EMAIL_DOMAINS`. |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Not set | Staff sign-in through Firebase: the web app's settings from the Firebase console (Project settings, Your apps, Config). They aren't secret. Set all four or none: the portal won't start with some missing. With none, sign-in says it isn't set up. The fake API ignores them. |
| `VITE_DEV_AUTH` | `false` | Development only, with `VITE_USE_FAKE_API=false`: sign in to a real Backend on your laptop before Firebase is set up. Any hospital email works with any password, and calls carry `dev-staff:<email>`, which the Backend accepts with `DEV_AUTH=true`. The role comes from the email: `nurse.*` is a nurse, `admin.*` an admin, anyone else a doctor. Production builds never include it. |
| `VITE_LIVE_REFRESH_MS` | `60000` | How often messages, the inbox, the monitoring summary and the day timeline ask the Backend again, in milliseconds (at least 2000). Set `5000` to watch a phone's data arrive. |

### Against a real Backend on your laptop

With the Backend running on port 8000 (`DEV_AUTH=true`, see its README, "Live: phone, Backend, and care portal together"):

```bash
VITE_USE_FAKE_API=false VITE_DEV_AUTH=true VITE_LIVE_REFRESH_MS=5000 npm run dev
```

Sign in as `dr.rivera@mednova-hospital.org` (any password). Register a patient, enter its code in the CareLoop app (or stream as a phone with the Backend's `scripts/simulate_stream.py`), and the patient's messages, check-ins, doses, model output and wear time show within the refresh time. Messages sent here reach the app.

| A message from the portal | In the app, without a pull |
|---|---|
| ![The message thread with Emulator Patient](docs/images/live-messages.jpg) | ![The app's Messages screen with the portal's messages](docs/images/live-phone-messages.jpg) |

The day timeline filling in from a streamed phone: the model's estimate, doses, and check-ins (this picture is from before the timeline zoomed; it now shows 10-minute steps for the whole day, down to single 10-second windows):

![The symptom timeline from the Backend](docs/images/live-day-timeline.jpg)

Every screen works against the Backend's `dev` branch. Only the proposed alerts and a new enrollment code ([openapi/PROPOSED.md](openapi/PROPOSED.md)) aren't there yet, and say so.

## Hosting

The portal is live at **<https://mednova-portal.web.app>**, on Firebase Hosting in the Firebase project `mednova-dhruv` (the one staff sign in with). [.github/workflows/deploy.yml](.github/workflows/deploy.yml) puts every merge to `main` live: it builds with the live settings, runs `check:build`, signs in to Google with Workload Identity Federation (no key in GitHub) and runs `firebase deploy`. It skips itself until the variables below exist. [firebase.json](firebase.json) sends every page to `index.html` (the router takes it from there) and sets the headers: pages are never cached, so a deploy shows at once; `assets/`, whose names change with their content, is cached for a year.

A bad release is rolled back in the Firebase console: Hosting, `mednova-portal`, release history, Roll back.

### One-time setup

In `mednova-dhruv`, by an owner of it. GitHub's sign-in only works for this repository's `main`:

```bash
P=mednova-dhruv; N=304661171296; REPO=MLOps-Northeastern-University/Careportal
SA=careportal-deploy@$P.iam.gserviceaccount.com
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project $P
gcloud iam workload-identity-pools create github --location=global --project $P
gcloud iam workload-identity-pools providers create-oidc careportal --location=global \
  --workload-identity-pool=github --project $P \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'"
gcloud iam service-accounts create careportal-deploy --display-name="Careportal deploys (GitHub)" --project $P
for role in roles/firebasehosting.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role=$role
done
gcloud iam service-accounts add-iam-policy-binding $SA --project $P --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"
```

Then:

- **Firebase console**, Authentication, Settings, Authorized domains: add `mednova-portal.web.app`, or staff can't sign in there.
- **The Backend** must let the site call it: `careportal_origins = ["https://mednova-portal.web.app"]` in MLModel's `infra/variables.tf` (the API's `CORS_ORIGINS`).
- **GitHub**, this repository's Settings, Secrets and variables, Actions, **Variables** (none is secret; they all end up in the page):

| Variable | Value |
|---|---|
| `GCP_WIF_PROVIDER` | `projects/304661171296/locations/global/workloadIdentityPools/github/providers/careportal` |
| `GCP_SERVICE_ACCOUNT` | `careportal-deploy@mednova-dhruv.iam.gserviceaccount.com` |
| `VITE_API_BASE_URL` | The Backend's Cloud Run address (MLModel `infra/`: `terraform output BACKEND_API_URL`) |
| `VITE_STAFF_EMAIL_DOMAINS` | As the Backend's `STAFF_EMAIL_DOMAINS` |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | The web app's settings (Firebase console, Project settings, Your apps), as in `.env.local` |

After the first deploy, check the headers: `curl -I https://mednova-portal.web.app/` should show `cache-control: no-cache`, and an `/assets/` file `max-age=31536000`.

## API client

The portal is built against the Backend's API contract:

- [openapi/backend.json](openapi/backend.json) is a snapshot of the Backend's OpenAPI spec. [openapi/README.md](openapi/README.md) says where it came from and how to update it.
- `npm run gen:api` generates `src/api/generated/backend.ts` from it. Don't edit that file by hand; CI checks it matches the spec.
- Every call goes through the typed client in `src/api/client.ts`, so a wrong path, parameter or field is a build error.
- The fake API in `src/mocks` answers the same paths with the same shapes, so screens work the same against it and against the real Backend.

## Data rules

- Never commit real patient data or dataset files.
- Use synthetic or demo data for screenshots and the demo.

## Checks

Every PR and every push, on any branch, runs [.github/workflows/checks.yml](.github/workflows/checks.yml). Once branch protection requires them, a PR can't merge until they pass.

| Check | What it does |
|---|---|
| Secret scan | Fails if a key, token or password is committed (gitleaks) |
| Data file guard | Fails on data or model files (`.csv`, `.h5`, `.pt` and similar) or any file over 5 MB. Small synthetic test data may go in `tests/fixtures/`. |
| Markdown lint | Fails on broken Markdown. Rules are relaxed; see `.markdownlint-cli2.yaml`. |
| App checks | Formatting, lint, type-check, tests with coverage thresholds, the production build and a check that it holds nothing from development and fits the size budget, then an audit of production dependencies for known vulnerabilities |
| End-to-end and accessibility | Playwright tests in Chromium, on a desktop and a phone: the main journeys, access by role, privacy in the browser, and axe checks of every main page in light and dark. Keeps the report and traces when a test fails. |

Dependabot opens PRs to keep the workflow's actions and the npm packages up to date.

To run the Markdown check locally: `npx markdownlint-cli2 "**/*.md"`

## Contributing

`main` holds the stable version we demo and submit. `dev` is where work comes together. Nobody pushes directly to either.

1. Branch from `dev` as `<your-name>/<issue>-short-name`, e.g. `sam/9-patient-timeline`.
2. Add a row to **Progress** below in the same PR.
3. Open a PR into `dev`. CI must pass and one teammate must approve.
4. Squash-merge into `dev` and delete the branch.

**Releases:** when `dev` is stable (end of a sprint, or before a graded submission), open a PR from `dev` into `main`. Merge it with **Create a merge commit**, not squash. Squashing here makes the two branches' histories diverge and causes false conflicts on every later release.

## Progress

Newest first. One row per milestone, not per small change.

| Date | Who | What changed | PR |
|---|---|---|---|
| 2026-12-06 | Shaikh Basim | README brought up to date: the status (live, with only alerts and a new code still proposed), what the portal does now (raw movement, appointments, notifications in place of the assistant, archiving), and a note on the patient screenshot | (this PR) |
| 2026-12-04 | Sam Selvaraj | Patients archive and restore (clinicians) and delete for good (doctors: archived first, the full name typed), with an Archived filter. The Monitoring page shows the state's and tremor's balanced accuracy, dyskinetic and tremor recall, their 3x3 tables, and a drift chart with a line per output. Fixes: the filter chips wrap, the notifications button's name matches its text, and DBS is optional for scoring | (this PR) |
| 2026-12-04 | Sam Selvaraj | The patient page: the timeline shows OFF likelihood, dyskinesia and tremor each on its own scale, sleep shaded, check-ins at the patient's answers, and doses taken late or skipped; zoom buttons (1 h, 3 h, Day), a slider, and a week strip that zooms. Medicines are chosen from a list of Parkinson's medicines with their strengths, at times from a time picker. Notifications replace the assistant: each answered check-in opens on its patient, and a Check-ins panel puts every answer beside the watch's estimate | (this PR) |
| 2026-12-01 | Ayush Varma | A Raw movement panel under the symptom timeline: the watch's X, Y and Z in g, refreshed every 5 s while Live is on, over the last 30 minutes up to a week, each axis shown or hidden, and "Show what was sent" listing every chunk with its upload delay. The monitoring day is said once | #23 |
| 2026-12-01 | Sam Selvaraj | The admin area's Monitoring page, in place of Models: a status strip (engine, scoring, drift, alerts) and tabs for the model (accuracy, OFF recall and precision, Brier score by night, all patients or by sex or age, and the confusion matrix), drift and retraining (psi_p_off against the 3-night rule, wrist-feature shifts, drift reports), data (wear, chunk delay, hours scored), every system alert with acknowledgement, releases (what the engine serves, test results and bias checks by version) and the phone models. Open alerts are counted in the sidebar | — |
| 2026-12-01 | Sam Selvaraj | Sign-in page: three facts under the headline (every 10-s window scored, Live updates each minute, the patient's own week), "Monitoring online" above the card from the Backend's `GET /health`, and "Hospital accounts only" under it | — |
| 2026-11-29 | Sam Selvaraj | The symptom timeline zooms (scroll or pinch, drag to pan, "Whole day" to go back): the model's 10-s windows in 10-minute, 5-minute, 1-minute steps, down to each window, the line their average and the band their range. A Live toggle beside the days turns on a chunk and a score a minute, and refreshes every 15 s | — |
| 2026-11-20 | Sam Selvaraj | Appointments tab: the requests patients send from CareLoop, booked from a dialog with the day's free times (no double booking, past times left out), and the next two weeks to move or cancel; each change reaches the phone with a push | (this PR) |
| 2026-11-19 | Sam Selvaraj | The side Parkinson's affects more and DBS, chosen when registering (each can stay "not known yet"); with Tejaswini's Parkinson's section on the care plan page for setting them later. Correcting details uses the Backend's own `PATCH /v1/staff/patients/{id}`; the contract is taken from the Backend's `sam` branch, with `dev` merged in | (this PR) |
| 2026-11-10 | Sam Selvaraj | Staff sign-in through Firebase: email and password, roles from the token, the session kept only while the tab is open, clear messages for every failure | — |
| 2026-11-09 | Ayush Varma | Real Backend on a laptop: dev sign-in (`VITE_DEV_AUTH`) and a live refresh setting (`VITE_LIVE_REFRESH_MS`) for messages and monitoring, checked end to end with the Android app | — |
| 2026-10-21 | Sam Selvaraj | Security and testing: tests of access by role, privacy and injection; coverage thresholds; a production build check; Playwright end-to-end and accessibility tests in CI | — |
| 2026-10-21 | Sam Selvaraj | Assistant: a pane that answers questions about the open patient from their data, with sources | — |
| 2026-10-21 | Sam Selvaraj | Visits and notes: the patient overview, who is due today, visits started by the care team and signed by a doctor, clinician notes | — |
| 2026-10-21 | Sam Selvaraj | Admin area: staff and roles, audit log, model rollouts, clinic settings | — |
| 2026-10-21 | Sam Selvaraj | Patient care: sign-in and roles, the patient list, registration and the discharge sheet, the patient page with monitoring charts and medicines, the care plan, messages and the inbox | — |
| 2026-10-21 | Sam Selvaraj | App setup: React + TypeScript app shell, the MedNova design with light and dark themes, phone layouts, the typed API layer with a fake API, and CI app checks | — |
