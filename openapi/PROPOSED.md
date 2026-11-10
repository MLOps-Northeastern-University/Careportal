# Proposed Backend additions

Fields, parameters and whole endpoints Careportal is ready for but the Backend doesn't provide yet. New fields on existing endpoints are optional, so the portal works against today's Backend without them; the screens built on new endpoints wait for them. The fake API (`src/mocks/` and each feature's `mocks/`) already provides all of it, so every screen can be built and tested now.

To agree with the Backend team. Once an item is built, regenerate the types (see [README.md](README.md)) and remove it from this list.

## 1. Patient list rows: `age`, `sex` and `flag`

**Endpoint:** `GET /v1/staff/patients`, each item in `patients` (`PatientSummary`).

| Field | Type | Meaning |
|---|---|---|
| `age` | integer or null | Already in `PatientDetail`. Shown as "68 F" under the name. |
| `sex` | `"female"`, `"male"`, `"other"` or null | Already in `PatientDetail`. |
| `flag` | object or null | The patient's single most important flag right now. `null` when there's nothing to show (e.g. not enrolled yet). |

`flag` is `{ "kind": string, "value": number | null }`. The Backend decides the flag by comparing the patient's recent data with their own baseline. The portal decides the wording and colour, so the Backend only sends the kind and a number:

| `kind` | `value` | Group | Shown as |
|---|---|---|---|
| `off_time_increase` | hours per day, compared with baseline | Needs review | "Off time up 1.3 h a day" |
| `dyskinesia_time` | hours per day | Needs review | "Dyskinesia 3.1 h a day" |
| `doses_not_logged` | share of doses, 0–1 | Needs review | "29% of doses not logged" |
| `fall_reported` | none | Needs review | "Fall reported" (from the Parkinson's pack's `FALL_REPORTED` rule) |
| `low_wear_time` | share of waking hours, 0–1 | Data issue | "Watch worn 54% this week" |
| `not_synced` | days since the last sync | Data issue | "Not synced for 3 days" |
| `stable` | none | Stable | "Stable against baseline" |

A `kind` the portal doesn't know yet is shown as "Needs review", so the Backend can add kinds before the portal supports them, without anything breaking.

**Example row:**

```json
{
  "id": "7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01",
  "full_name": "Maria Alvarez",
  "conditions": ["parkinsons"],
  "status": "active",
  "code_expired": false,
  "created_at": "2026-09-28T14:05:00Z",
  "enrolled_at": "2026-09-29T09:12:00Z",
  "age": 68,
  "sex": "female",
  "flag": { "kind": "off_time_increase", "value": 1.3 }
}
```

## 2. Patient list: filter and sort by urgency

**Endpoint:** `GET /v1/staff/patients`.

- A `flag_group` query parameter: `needs_review` or `data_issue`.
- Sorting by urgency (needs review, then data issues, then stable), then by name.

Until then the portal filters and sorts the page it loaded. That's fine up to the 100 patients one page can hold.

## 3. Patient list: search without the name in the URL

**Endpoint:** `GET /v1/staff/patients?search=…` puts patient names in the URL, and so in server and proxy logs. A `POST /v1/staff/patients/search` with the search text in the body would keep names out of logs. See "Patient data in the browser" in [../ARCHITECTURE.md](../ARCHITECTURE.md).

## 4. Monitoring endpoints

**Endpoints:** four new `GET` endpoints under `/v1/staff/patients/{patient_id}/monitoring/`, one per part of the patient page. Each part loads and fails on its own, so one slow query doesn't hold up the page.

The full definitions, with every field, are in **[proposed.json](proposed.json)**, an OpenAPI file in the same format FastAPI produces. The portal's types for these endpoints are generated from it, exactly as for `backend.json`. When the Backend builds an endpoint, its definition moves into the Backend's own spec, the portal's call switches from `proposedBackend` to `backend` in `src/features/monitoring/api/monitoringApi.ts`, and the compiler checks the two agree.

| Endpoint | Returns | Shown as |
|---|---|---|
| `…/monitoring/summary` | 14-day averages: OFF hours a day and the first-week baseline, dyskinesia hours a day, dose adherence, wear time; watch wrist, last sync, the patient's time zone, first and last day with data | The four tiles, and the watch and sync badges |
| `…/monitoring/days/{day}` | One day: the tremor estimate with an 80% interval and the dyskinesia likelihood per 10-minute interval while the watch was worn; every scheduled dose, taken or not; check-ins | The symptom timeline, today and the two days before |
| `…/monitoring/trend?days=30` | OFF hours, dyskinesia hours and wear time for each day | OFF time trend |
| `…/monitoring/dose-response?days=14` | The average tremor estimate from an hour before a dose of the patient's main Parkinson's medicine to five hours after, now and over the first week | Dose response |

**Conventions the portal relies on:**

- **Scales.** The tremor estimate is on the MDS-UPDRS 0–4 scale. The OFF threshold comes with the data (`off_threshold`), so the Backend or the model can change it. Likelihoods and shares are 0–1 fractions, durations are hours.
- **Time zones.** `day` is a date in the **patient's** time zone, and every response says which (`timezone`, IANA). Times are ISO 8601 with an offset. A clinician in another time zone still sees "OFF at 6 am" in the patient's day.
- **Missing data stays missing.** Intervals without the watch are left out, not sent as zero. A day with too little wear has `off_hours: null`. Not enough data yet (the first days) is `null`, never `0`.
- **Doses carry the medicine's name** as prescribed at the time, since replacing a prescription gives medicines new ids.
- **Errors.** 404 with a message for an unknown patient, a patient who hasn't enrolled, or a day without data. 422 in FastAPI's format for bad parameters.

The summary's numbers should come from the same rules as the list's `flag` (item 1), so a patient flagged "Off time up 1.3 h a day" shows +1.3 h on their page.

## 5. Messages and check-in requests

**Endpoints:** in [proposed.json](proposed.json), faked in `src/features/messages/mocks/`.

| Endpoint | Does |
|---|---|
| `GET /v1/staff/inbox` | Every patient with messages: name, unread count and the last message. Unread first, then most recent. |
| `GET /v1/staff/patients/{id}/messages` | The conversation, oldest first, and `can_message`: false before enrollment and after monitoring ends. |
| `POST /v1/staff/patients/{id}/messages` | Send `{ "body": "…" }` (1 to 1000 characters). 409 if the patient can't receive messages. |
| `POST /v1/staff/patients/{id}/messages/read` | Mark the patient's messages read by the care team. Separate from the `GET`, so reading the list has no side effects. |
| `POST /v1/staff/patients/{id}/check-in-requests` | Ask the patient to answer a check-in now. 409 while one is still waiting. |

A message is `{ id, sender: "patient" | "staff", sender_name, kind: "text" | "check_in_request", body, sent_at, answered_at }`. Check-in requests sit in the same conversation, so the care team sees what was asked and when it was answered. The app side (`/v1/me/messages`) would mirror these for patients.

Until the Backend can push, the portal checks for new messages every minute while the inbox or a conversation is open.

## 6. Care plan, corrections and ending monitoring

**Endpoints:** in [proposed.json](proposed.json), faked in `src/features/patients/mocks/carePlanHandlers.ts`.

| Endpoint | Does |
|---|---|
| `PATCH /v1/staff/patients/{id}` | Correct `full_name` or `phone`, or change `monitoring_days`, with the same rules as registering. Monitoring can't be shortened below the days already monitored (422), or changed once it has ended (409). 204. |
| `GET /v1/staff/patients/{id}/care-plan` | The watch wrist and the alert thresholds, with who changed them last. The clinic's defaults (`uses_clinic_defaults: true`) until someone sets the patient's own. |
| `PUT /v1/staff/patients/{id}/care-plan` | Replace both. |
| `POST /v1/staff/patients/{id}/end-monitoring` | End now, with a `reason` (1 to 500 characters) for the record. Only while active (409 otherwise). 204. |

The thresholds are the numbers behind the list's flags (item 1): `off_hours_increase` and `dyskinesia_hours` in hours a day, `missed_dose_share` and `low_wear_share` as 0–1 shares. Ranges are in `AlertThresholds`. Every change here belongs in the audit log, with who made it.

The watch wrist moves from enrollment into the care plan, so a summary's `watch_wrist` (item 4) is the care plan's.

## 7. Admin area

**Endpoints:** in [proposed.json](proposed.json), faked in `src/features/admin/mocks/`. All need the `admin` role (403 "Only admins can do this." otherwise); the Backend's `STAFF_ROLES` gains `admin`, and admins don't pass `current_staff`, so they see no patient data.

| Endpoint | Does |
|---|---|
| `GET /v1/admin/staff` | Every staff account: email, name, role (or none), on or off, last sign-in. |
| `POST /v1/admin/staff` | Invite: creates the Firebase account with the role claim and emails a password link. Hospital emails only. 409 if it exists. |
| `PATCH /v1/admin/staff/{uid}` | Change `role` (or `null` for no access) or `disabled`. 409 for your own account, and for removing the last active admin. |
| `GET /v1/admin/audit` | Read-only log, newest first, filtered by `action`, `actor` (part of an email) or `patient_id`, paged. Entries hold IDs only: no names, no clinical data. |
| `GET /v1/admin/models` | Each model: live and previous version, versions registered, any rollout and its traffic share, health, error rate, drift. |
| `POST /v1/admin/models/{id}/rollout` | Send a share of traffic to a newer version; at `traffic_share: 1` it becomes live. 409 while another version is rolling out. |
| `POST /v1/admin/models/{id}/rollback` | Stop the rollout, or with none, go back to the previous live version. |
| `GET`/`PUT /v1/admin/settings` | Clinic name, default monitoring days and default alert thresholds (item 6). Patients whose care plan uses the defaults follow changes. |

Every write here, and every patient view, write or message in the staff endpoints, adds an audit entry (`AuditAction` lists them). Patient assignment (which clinicians see which patients) isn't proposed yet: today every clinician sees every patient, as in the Backend.

The models endpoints read from the model registry and monitoring in the MLModel repo; the portal only shows their state and starts rollouts.

## 8. Visits and clinician notes

**Endpoints:** in [proposed.json](proposed.json), faked in `src/features/visits/mocks/`. A visit runs like a consultation: anyone on the care team starts it (a nurse often takes the intake), it's saved as it's filled in, and a doctor signs it. Signing locks the visit and its note together.

| Endpoint | Does |
|---|---|
| `GET /v1/staff/patients/{id}/visits` | Every visit, newest first: signed, and any in progress (`status`), with who started and who signed it. |
| `POST /v1/staff/patients/{id}/visits` | Start a visit (`VisitStart`: time and setting). Any clinician. One in progress at a time: 409 otherwise. 201. |
| `PATCH /v1/staff/patients/{id}/visits/{visit_id}` | Save the fields sent (`VisitChanges`), as the visit is filled in. The motor exam, plan and referrals are doctors only: 403 "Only doctors can record clinical ratings." 409 once signed. |
| `POST /v1/staff/patients/{id}/visits/{visit_id}/sign` | Save the whole visit (`VisitInput`, with its `note`) and lock it. Doctors only (403). Only `visited_at`, `setting` and `medication_state` need a value; the rest can be null when not assessed. 409 if already signed. |
| `DELETE /v1/staff/patients/{id}/visits/{visit_id}` | Discard a visit in progress, such as one started for the wrong patient. 409 once signed. 204. |
| `GET /v1/staff/visits/due?on=YYYY-MM-DD` | Patients due that day: each whose last signed visit booked its next visit for it, in name order, with whether that day's visit is not started, in progress or seen. From the visits' own next-visit dates, not a booking system, so there are no times. |
| `GET /v1/staff/patients/{id}/notes` | Signed notes, plus the caller's own drafts, newest first. |
| `POST /v1/staff/patients/{id}/notes` | Write a note (`kind` phone or general; 1 to 5000 characters), signed now or kept as a draft (`sign`). What happened at a visit is the visit's own note. 201. |
| `PATCH /v1/staff/patients/{id}/notes/{note_id}` | Change a draft's text, or sign it (`sign: true`). The author only (403); 409 once signed. |
| `DELETE /v1/staff/patients/{id}/notes/{note_id}` | Delete a draft. The author only (403); 409 once signed. 204. |
| `POST /v1/staff/patients/{id}/notes/{note_id}/addenda` | Add to a signed note (1 to 2000 characters). 409 on a draft. 201. |

What a visit holds, and why:

- **ON or OFF, and the last dose time.** Scores mean little without them (MDS-UPDRS Part III asks for both).
- **MDS-UPDRS Part III total (0–132) and rest tremor (0–4)**, with whether dyskinesia was present during the exam. The rest tremor score at a known time is the label MLModel compares the watch's estimate with.
- **OFF and dyskinesia hours a day** (Part IV), together at most 24.
- **Hoehn and Yahr stage**, from the modified scale (1, 1.5, 2, 2.5, 3, 4, 5).
- **Falls since the last visit and freezing of gait.**
- **Lying and standing blood pressure.** A drop of 20 systolic or 10 diastolic on standing is orthostatic hypotension; the portal flags it.
- **The yearly checks in the AAN 2020 Parkinson's quality measures:** mood, hallucinations, impulse control, sleep and memory (not asked, no concern or concern), MoCA score (0–30), exercise advice and therapy referrals.
- **Plan** (up to 2000 characters) and the next visit date.

The portal stores totals and scores, never the scales' item wording, which belongs to the International Parkinson and Movement Disorder Society. Visits and signed notes are kept: neither can be edited or deleted. Starting, signing and discarding a visit, signing a note and adding an addendum each add an audit entry (`visit.started`, `visit.signed`, `visit.discarded`, `note.signed`, `note.addendum`), holding IDs only.

## 9. Assistant

**Endpoint:** in [proposed.json](proposed.json), faked in `src/features/assistant/mocks/`, which answers by topic from the patient's fake data so the pane can be built and tested.

| Endpoint | Does |
|---|---|
| `POST /v1/staff/patients/{id}/assistant/questions` | Answer a clinician's question about one patient (`question`, 1 to 500 characters) from that patient's MedNova data only: monitoring, visits, medicines, messages and notes. Returns the `answer` and its `sources` (`kind`, a short `label`, and `visit_id` for a visit), which the portal links to. Any clinician. |

- **The model runs behind the Backend.** The portal sends the question, never patient data, and gets back text. Which model is open: a local one, or a hosted one under a data agreement. Patient data can't go to a hosted model without one (decision 11 in ARCHITECTURE.md).
- **Read-only.** It answers; it changes nothing. Drafting notes or replies would be a later, separate decision.
- **Grounded, with sources.** Every claim comes from the patient's data, and the answer lists where, so a clinician can check before acting. When the data can't answer, it says so.
- **Audited.** Each question adds an `assistant.asked` entry with who asked about whom. Never the question: it may hold anything.

## 10. Alerts

**Endpoints:** in [proposed.json](proposed.json). No screen uses them yet; an alerts view comes next.

The Backend already creates alerts (its `alerts` table: today, a condition pack's safety rule set off by a check-in, such as `FALL_REPORTED`), but no staff endpoint shows them. A safety alert the care team can't see is the riskiest gap.

| Endpoint | Does |
|---|---|
| `GET /v1/staff/alerts` | Alerts across all patients, open first, then newest, with the patient's name. Filters: `status` (`open` or `reviewed`), `patient_id`, `limit` (1 to 100, default 50). `open_count` counts every open alert whatever the filters, for a badge in the sidebar. |
| `POST /v1/staff/alerts/{alert_id}/review` | Mark it reviewed, with an optional `note` (1 to 500 characters) on what was done. Returns the alert with `reviewed_by_name` and `reviewed_at`. 409 if already reviewed. |

- **Names, not IDs.** The table keeps the reviewer's Firebase ID (`reviewed_by`); the answer gives their name, as the rest of the portal does.
- **Any clinician** can see and review alerts. Admins can't: alerts are patient data.
- **Audited.** Each review adds an `alert.reviewed` entry with who and when. Not the note, which may be clinical.

## 11. Answering patients' requests

**Endpoints:** in [proposed.json](proposed.json). No screen uses them yet.

Patients ask for an appointment, an urgent appointment or a call back from the app (`POST /v1/me/requests`), but today only the Backend's laptop-only `/dev` page can answer them. These do the same for the care team, with sign-in.

| Endpoint | Does |
|---|---|
| `GET /v1/staff/patients/{id}/requests` | The patient's requests, open first, then newest: type, reason, preferred times, status, the care team's note and any booked appointment. |
| `POST /v1/staff/patients/{id}/requests/{request_id}/answer` | Answer with a `status`: `scheduled` (with `appointment_start`, and optionally `location`; the appointment lasts 30 minutes), `called_back` or `closed`, and an optional `note` (1 to 500 characters) the patient sees. The patient gets a message saying so, as `/dev` does today. 409 once a request is closed; 422 for `scheduled` without `appointment_start`. |

`request_id` keeps the app's form, `req_<n>`.

## 12. A new enrollment code

**Endpoint:** in [proposed.json](proposed.json). No screen uses it yet; the patient page would offer it while the patient waits to enroll.

| Endpoint | Does |
|---|---|
| `POST /v1/staff/patients/{id}/enrollment-code` | A new one-time code for a patient who hasn't enrolled yet, for a lost or expired sheet. Same form and lifetime as at registration (`CODE_VALID_HOURS`); the old code stops working at once. Returns `one_time_code` and `code_expires_at`, shown once, like at registration. 409 once the patient has enrolled or monitoring has ended. 201. |

Today a lost code means registering the patient again, which leaves a duplicate record. Reinstalling the app also loses its anonymous sign-in (AndroidApp `docs/CONTRACT_NOTES.md`), so this is needed more often than it looks. Audited as `enrollment.code_reissued`, without the code.
