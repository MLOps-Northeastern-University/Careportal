# Backend API contract

`backend.json` is a snapshot of the Backend's OpenAPI spec. The portal's API types in `src/api/generated/backend.ts` are generated from it, so a Backend change shows up as type errors in exactly the places that need updating.

**Source:** Backend branch `sam`, commit `54e0239`, exported 2026-11-20 (adds appointments: the requests queue, answering requests, and booking, moving and cancelling appointments).

## Update the contract

1. In a Backend checkout with its Python dependencies installed, export the spec:

   ```bash
   python <Careportal>/openapi/export_backend_spec.py <Backend> <Careportal>/openapi/backend.json
   ```

2. In Careportal, regenerate the types and type-check:

   ```bash
   npm run gen:api
   npm run typecheck
   ```

3. Fix what the type-check points to. Usually that's a mapper in `src/features/<feature>/api/`, which turns Backend data into the portal's own types. Screens don't use Backend types directly, so they rarely change.
4. Update the **Source** line above.

CI checks that `src/api/generated/backend.ts` matches `backend.json`, so the two can't drift apart.

## Fields the portal uses before the Backend has them

Some screens need data the Backend doesn't send yet. Those fields are optional in the portal and listed in [PROPOSED.md](PROPOSED.md), so they can be agreed with the Backend team. Against today's Backend, the portal works without them.

Whole endpoints the Backend doesn't have yet are defined in `proposed.json`, also OpenAPI. `npm run gen:api` generates `src/api/generated/proposed.ts` from it, and CI checks that file too. Edit `proposed.json` by hand; when the Backend builds an endpoint, delete it from there.
