import type { components } from './generated/backend';

/**
 * The Backend's data shapes, as generated from the contract.
 * Only a feature's api/ folder uses these: it maps them to the portal's own
 * types, so a Backend change stays contained there.
 */
export type BackendSchemas = components['schemas'];
