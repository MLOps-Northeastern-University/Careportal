# Proposed Backend additions

Fields and parameters Careportal is ready for but the Backend doesn't provide yet. The portal treats all of them as optional and works without them. The fake API (`src/mocks/`) already returns them, so the screens can be built and tested now.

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
