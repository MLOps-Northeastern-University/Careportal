import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

/** The fake API in the browser. Only loaded by development builds (see main.tsx). */
export const worker = setupWorker(...handlers);
