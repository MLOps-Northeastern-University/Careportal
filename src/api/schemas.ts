import type { components } from './generated/backend';
import type { components as proposedComponents } from './generated/proposed';

/**
 * The Backend's data shapes, as generated from the contract.
 * Only a feature's api/ folder uses these: it maps them to the portal's own
 * types, so a Backend change stays contained there.
 */
export type BackendSchemas = components['schemas'];

/** Shapes of the endpoints Careportal has proposed (openapi/proposed.json). Same rules. */
export type ProposedSchemas = proposedComponents['schemas'];
