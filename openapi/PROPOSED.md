# Proposed Backend additions

Fields, parameters and whole endpoints Careportal is ready for but the Backend doesn't provide yet. New fields on existing endpoints are optional, so the portal works against today's Backend without them; the screens built on new endpoints wait for them. The fake API (`src/mocks/` and each feature's `mocks/`) already provides all of it, so every screen can be built and tested now.

To agree with the Backend team. Once an item is built, regenerate the types (see [README.md](README.md)) and remove it from this list.

**Nothing is proposed right now.** Every item the portal proposed (the list's flags, sorting and search; the monitoring, messaging and care-plan endpoints; the admin area; visits and notes; and the assistant) was built in the Backend on 2026-11-21 and moved to `backend.json`. The assistant there is a stub until a language model is chosen. The Backend also added endpoints for the care team, appointments, lab results and patients' requests, which have no screens yet; the fake API only checks sign-in on them (`src/mocks/notFakedHandlers.ts`).

To propose something new, add it to `proposed.json` and describe it here, as before.
