import { readdir, readFile, writeFile } from 'node:fs/promises';

const serviceWorker = new URL('../dist/sw.js', import.meta.url);
const source = await readFile(serviceWorker, 'utf8');
const buildId = (process.env.GITHUB_SHA ?? Date.now().toString(36)).slice(0, 16);

if (!source.includes('__NAVIA_BUILD_ID__')) {
  throw new Error('dist/sw.js is missing the build id placeholder');
}

if (!source.includes('/*__NAVIA_ASSETS__*/ []')) {
  throw new Error('dist/sw.js is missing the build assets placeholder');
}

// Precache every hashed chunk the build produced (screens are code-split).
const assets = (await readdir(new URL('../dist/assets/', import.meta.url)))
  .filter((file) => /\.(js|css)$/.test(file))
  .sort()
  .map((file) => `/assets/${file}`);

await writeFile(
  serviceWorker,
  source.replaceAll('__NAVIA_BUILD_ID__', buildId).replace('/*__NAVIA_ASSETS__*/ []', JSON.stringify(assets)),
);
