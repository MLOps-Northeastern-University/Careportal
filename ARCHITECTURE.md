# Careportal Architecture

How the clinician portal is built: the options we considered for each choice and why we picked the one we did. When a decision is made, fill in **Decision**, **Why**, the owner and the date. To change a decision later, add a new dated entry under it instead of rewriting it.

## Where it fits

```text
Watch ──movement data──▶ AndroidApp ──upload──▶ Backend ──API──▶ Careportal
                                                   ▲
                                         model from MLModel
```

The portal only reads from the Backend API. It never talks to the database or the model directly.

---

## 1. Web framework

_Owner: TBD · Decide by: TBD_

| Option | Good | Bad |
|---|---|---|
| Next.js (React) | The standard choice for dashboards. Huge ecosystem. Server rendering. | TypeScript is another language for the team |
| React + Vite | Simpler than Next.js | No server rendering. We set up routing ourselves. |
| Flutter Web | One framework if we later add other apps | Shares no code with the Java patient app. Weaker for data-heavy dashboards. Slower first load. |
| Streamlit (Python) | Fastest to build. Python. | Hard to make production grade: login, custom UI, many users |

**Decision:** _TBD_
**Why:** —

## 2. Charts

_Owner: TBD · Decide by: TBD_

The main view is a long symptom timeline with medication doses marked on it.

| Option | Good | Bad |
|---|---|---|
| Recharts | Simple, React-native | Slows down with a lot of points |
| Apache ECharts | Handles long time series well. Zoom built in. | Bigger library |
| Plotly | Interactive. Also available in Python. | Heavy |

**Decision:** _TBD_
**Why:** —

## 3. Hosting

_Owner: TBD · Decide by: TBD. Depends on decision 1 and the Backend's deploy target._

| Option | Good | Bad |
|---|---|---|
| Cloud Run | Same platform as the Backend. Supports server rendering. | We manage a container |
| Firebase Hosting | Free, simple for static sites | Static only, no server rendering |

**Decision:** _TBD_
**Why:** —

## 4. Login

Uses the same authentication as the Backend (see [Backend ARCHITECTURE.md](https://github.com/MLOps-Northeastern-University/Backend/blob/main/ARCHITECTURE.md), decision 5). Only clinicians can sign in.

## 5. API client

The code that calls the Backend is generated from the Backend's API spec, not written by hand, so the portal can't silently drift from the API.

## 6. CI checks

_Decided · Owner: Sam Selvaraj · Date: 2026-10-12_

**Decision:** GitHub Actions runs a secret scan, a data file guard and Markdown lint on every PR and every push to `dev` or `main`. Language checks get added once the stack is chosen.
**Why:** Everyone with access to a repo sees everything in it, and the project handles licensed health data, so a leaked key or committed data is the most costly mistake we could make. These checks don't depend on the undecided stack. GitHub Actions is built into GitHub and covered in the course.
