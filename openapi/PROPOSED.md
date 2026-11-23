# Proposed Backend additions

Fields, parameters and whole endpoints Careportal is ready for but the Backend doesn't provide yet. New fields on existing endpoints are optional, so the portal works against today's Backend without them; the screens built on new endpoints wait for them. The fake API (`src/mocks/` and each feature's `mocks/`) already provides all of it, so every screen can be built and tested now.

To agree with the Backend team. Once an item is built, regenerate the types (see [README.md](README.md)) and remove it from this list.

**Two items are proposed (below).** Every other item the portal proposed (the list's flags, sorting and search; the monitoring, messaging and care-plan endpoints; the admin area; visits and notes; the assistant; correcting a patient's details; and answering patients' requests) was built in the Backend and moved to `backend.json`. The assistant there is a stub until a language model is chosen. The Backend also has endpoints for appointments and patients' requests, which the Appointments tab uses, and for the care team and lab results, which have no screens yet; the fake API only checks sign-in on those two (`src/mocks/notFakedHandlers.ts`).

To propose something new, add it to `proposed.json` and describe it here.

## 1. Alerts

**Endpoints:** in [proposed.json](proposed.json). No screen uses them yet; an alerts view comes next.

The Backend already creates alerts (its `alerts` table: today, a condition pack's safety rule set off by a check-in, such as `FALL_REPORTED`), but no staff endpoint shows them. A safety alert the care team can't see is the riskiest gap.

| Endpoint | Does |
|---|---|
| `GET /v1/staff/alerts` | Alerts across all patients, open first, then newest, with the patient's name. Filters: `status` (`open` or `reviewed`), `patient_id`, `limit` (1 to 100, default 50). `open_count` counts every open alert whatever the filters, for a badge in the sidebar. |
| `POST /v1/staff/alerts/{alert_id}/review` | Mark it reviewed, with an optional `note` (1 to 500 characters) on what was done. Returns the alert with `reviewed_by_name` and `reviewed_at`. 409 if already reviewed. |

- **Names, not IDs.** The table keeps the reviewer's Firebase ID (`reviewed_by`); the answer gives their name, as the rest of the portal does.
- **Any clinician** can see and review alerts. Admins can't: alerts are patient data.
- **Audited.** Each review adds an `alert.reviewed` entry with who and when. Not the note, which may be clinical.

## 2. A new enrollment code

**Endpoint:** in [proposed.json](proposed.json). No screen uses it yet; the patient page would offer it while the patient waits to enroll.

| Endpoint | Does |
|---|---|
| `POST /v1/staff/patients/{id}/enrollment-code` | A new one-time code for a patient who hasn't enrolled yet, for a lost or expired sheet. Same form and lifetime as at registration (`CODE_VALID_HOURS`); the old code stops working at once. Returns `one_time_code` and `code_expires_at`, shown once, like at registration. 409 once the patient has enrolled or monitoring has ended. 201. |

Today a lost code means registering the patient again, which leaves a duplicate record. Reinstalling the app also loses its anonymous sign-in (AndroidApp `docs/CONTRACT_NOTES.md`), so this is needed more often than it looks. Audited as `enrollment.code_reissued`, without the code.
