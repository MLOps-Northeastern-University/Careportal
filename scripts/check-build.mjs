/**
 * Checks the production build in dist/ (run after `npm run build`):
 *
 * 1. Nothing from development ships: no fake API, no demo accounts or password,
 *    no synthetic patients, no source maps.
 * 2. The JavaScript the first page needs is under 300 KB gzipped (ARCHITECTURE.md).
 *
 * Exits with an error listing every problem, so CI fails.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const FIRST_PAGE_BUDGET_KB = 300;

/** Text that only the development build may contain. */
const DEVELOPMENT_ONLY = [
  ['the demo password', 'mednova-demo'],
  ['demo accounts', 'fake-staff-'],
  ['fake sign-in tokens', 'fake-id-token'],
  ['the fake API', 'mockServiceWorker'],
  ['the fake API', 'setupWorker'],
  ['synthetic patients', 'Maria Alvarez'],
  ['synthetic patients', '+1 555 01'],
];

function filesIn(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

const problems = [];
const files = filesIn(DIST);

for (const file of files) {
  const name = relative(DIST, file).replaceAll('\\', '/');
  if (name.endsWith('.map')) problems.push(`${name}: source maps don't ship`);
  if (name.includes('mockServiceWorker'))
    problems.push(`${name}: the fake API's worker doesn't ship`);
  if (!/\.(js|html|css|json|txt|svg)$/.test(name)) continue;
  const text = readFileSync(file, 'utf8');
  for (const [what, marker] of DEVELOPMENT_ONLY) {
    if (text.includes(marker)) problems.push(`${name}: contains ${what} ("${marker}")`);
  }
}

// The first page: the entry script and everything index.html preloads with it.
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const firstPage = [
  ...html.matchAll(/<script[^>]+type="module"[^>]+src="\/?([^"]+)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/?([^"]+)"/g),
].map((match) => match[1]);
if (firstPage.length === 0) problems.push("index.html: couldn't find the entry script");
const gzippedKb =
  firstPage.reduce((total, path) => total + gzipSync(readFileSync(join(DIST, path))).length, 0) /
  1024;
if (gzippedKb > FIRST_PAGE_BUDGET_KB) {
  problems.push(
    `The first page needs ${gzippedKb.toFixed(0)} KB of JavaScript gzipped, over the ${FIRST_PAGE_BUDGET_KB} KB budget`,
  );
}

if (problems.length > 0) {
  console.error(`The production build has ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  `Production build OK: ${files.length} files, nothing from development, first page ${gzippedKb.toFixed(0)} KB of JavaScript gzipped (budget ${FIRST_PAGE_BUDGET_KB} KB).`,
);
