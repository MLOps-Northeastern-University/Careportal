# Careportal

The clinician and admin web portal for MedNova, our Parkinson's monitoring system. Neurologists and nurses use it to follow each patient's symptoms between visits and adjust their care. Admins use it to manage staff, audit access and control model rollouts.

> **Status:** planned. The stack is chosen (React + TypeScript + Vite, see [ARCHITECTURE.md](ARCHITECTURE.md)). The app code isn't written yet, so sections marked _TBD_ get filled in as it lands.

## What this repo does

- Registers patients and prints their one-time enrollment code
- Lists patients with flags for who needs review or has data problems
- Shows each patient's daily OFF time, dyskinesia, dose adherence and watch wear time against their baseline
- Shows a symptom timeline (tremor with the model's uncertainty, dyskinesia, doses, check-ins), dose response and OFF time trends
- Lets doctors record clinician ratings and get a visit summary
- Lets admins manage staff accounts and roles, read the audit log and roll models out or back

## Related repos

| Repo | Role |
|---|---|
| [AndroidApp](https://github.com/MLOps-Northeastern-University/AndroidApp) | Patient app (native Android, Java) |
| [Backend](https://github.com/MLOps-Northeastern-University/Backend) | API this portal reads from |
| **Careportal** | This repo |
| [MLModel](https://github.com/MLOps-Northeastern-University/MLModel) | Data and model pipelines |

## Architecture

The options we considered for each technical choice and why we picked the one we did: [ARCHITECTURE.md](ARCHITECTURE.md).

## Getting started

_TBD once the framework is chosen._ The goal is a single command that runs the portal locally against the Backend.

## Running tests

_TBD._

## Configuration

Copy `.env.example` to `.env` and set the Backend URL. Never commit real secrets.

## API client

_TBD._ The client code for the Backend will be generated from the Backend's API spec, not written by hand.

## Data rules

- Never commit real patient data or dataset files.
- Use synthetic or demo data for screenshots and the demo.

## Checks

Every PR and every push to `dev` or `main` runs [.github/workflows/checks.yml](.github/workflows/checks.yml). Once branch protection requires them, a PR can't merge until they pass.

| Check | What it does |
|---|---|
| Secret scan | Fails if a key, token or password is committed (gitleaks) |
| Data file guard | Fails on data or model files (`.csv`, `.h5`, `.pt` and similar) or any file over 5 MB. Small synthetic test data may go in `tests/fixtures/`. |
| Markdown lint | Fails on broken Markdown. Rules are relaxed; see `.markdownlint-cli2.yaml`. |

Dependabot opens PRs to keep the workflow's actions up to date. Language checks get added here once the stack is chosen.

To run the Markdown check locally: `npx markdownlint-cli2 "**/*.md"`

## Contributing

`main` holds the stable version we demo and submit. `dev` is where work comes together. Nobody pushes directly to either.

1. Branch from `dev` as `<your-name>/<issue>-short-name`, e.g. `sam/9-patient-timeline`.
2. Add a row to **Progress** below in the same PR.
3. Open a PR into `dev`. CI must pass and one teammate must approve.
4. Squash-merge into `dev` and delete the branch.

**Releases:** when `dev` is stable (end of a sprint, or before a graded submission), open a PR from `dev` into `main`. Merge it with **Create a merge commit**, not squash. Squashing here makes the two branches' histories diverge and causes false conflicts on every later release.

## Progress

Newest first. One row per merged PR.

| Date | Who | What changed | PR |
|---|---|---|---|
| 2026-10-12 | Sam Selvaraj | Updated docs: AndroidApp is native Android (Java), and the wording no longer assumes the repos are public | — |
| 2026-10-12 | Sam Selvaraj | Updated CI actions: actions/checkout v7, actions/setup-node v7 | — |
| 2026-10-12 | Sam Selvaraj | Added a tests line to the PR template | — |
| 2026-10-12 | Sam Selvaraj | Added `dev` branch flow: PRs go to `dev`, release PRs move `dev` into `main` | — |
| 2026-10-12 | Sam Selvaraj | Added CI checks (secret scan, data file guard, Markdown lint), .gitignore, PR template and Dependabot | — |
| 2026-10-12 | Sam Selvaraj | Added README and ARCHITECTURE.md | — |
