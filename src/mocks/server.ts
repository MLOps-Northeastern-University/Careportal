import { setupServer } from 'msw/node';
import { handlers } from './handlers';

/** The fake API in tests. Tests can override one endpoint with server.use(...). */
export const server = setupServer(...handlers);
