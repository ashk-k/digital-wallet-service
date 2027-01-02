import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'

// The worker only knows about public, build-time files. It never caches API data.
const PUBLIC_SHELL = [
  'index.html',
  'manifest.webmanifest',
  'pwa/icon-32.png',
  'pwa/icon-192.png',
  'pwa/icon-512.png',
  'pwa/icon-maskable-512.png',
  'pwa/apple-touch-icon.png',
]

function workerSource(version: string, files: string[]) {
  return `/* Generated at build time. Do not edit dist/sw.js. */
const PREFIX = 'digital-wallet-shell-';
const CACHE = PREFIX + ${JSON.stringify(version)};
const SHELL = ${JSON.stringify(files, null, 2)};
const KNOWN = new Set(SHELL);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Bypass the HTTP cache during install; only cache public static URLs.
    await cache.addAll(SHELL.map(path => new Request(path, {
      cache: 'reload',
      credentials: 'omit',
    })));
  })());
  // No forced skipWaiting: updates wait for existing wallet windows to close.
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith(PREFIX) && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // No interception of cross-origin requests, authenticated fetches, API requests,
  // mutations, or any other URL outside the explicit static allowlist.
  if (url.origin !== self.location.origin || request.method !== 'GET' ||
      request.headers.has('Authorization') ||
      url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return;
  }

  if (request.mode === 'navigate' &&
      (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      return (await cache.match('/index.html')) || fetch(request);
    }));
    return;
  }

  if (url.search || !KNOWN.has(url.pathname)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    return (await cache.match(url.pathname)) || fetch(request);
  }));
});
`
}

// Generate a content-versioned offline shell after Vite has written the bundle.
// A successful build must include every required icon and every emitted asset.
export function walletPwa(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'digital-wallet-pwa',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    async writeBundle(_options, bundle) {
      if (config.base !== '/') {
        throw new Error('Digital Wallet PWA currently requires deployment at the origin root.')
      }
      const dist = resolve(config.root, config.build.outDir)
      const emitted = Object.keys(bundle).filter(
        file => file.startsWith('assets/') && !file.endsWith('.map'),
      )
      const files = [...new Set([...PUBLIC_SHELL, ...emitted])].sort()
      const urls = files.map(file => '/' + file)
      const hash = createHash('sha256')
      hash.update(workerSource('VERSION', urls))
      for (const file of files) {
        hash.update(file)
        hash.update(await readFile(resolve(dist, file)))
      }
      const version = hash.digest('hex').slice(0, 16)
      await writeFile(resolve(dist, 'sw.js'), workerSource(version, urls), 'utf8')
      console.info(`[wallet-pwa] Generated sw.js: ${urls.length} public shell files (${version})`)
    },
  }
}
