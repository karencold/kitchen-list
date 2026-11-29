// Post-build guard for apps/web/dist. Runs as part of `pnpm build` (and so in CI).
// It keeps its own copy of the SPEC §7 policy on purpose: if the build plugin is
// changed or loosened, this check fails instead of silently following it.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../apps/web/dist/', import.meta.url))
const ORIGIN_HOST = 'list.karencold.com'
const EXPECTED_CSP =
  "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'"

// Hosts that may appear as strings in the bundle. None of them is ever fetched
// (and the CSP's connect-src 'self' would block it anyway).
const ALLOWED_HOSTS = new Map([
  ['www.w3.org', 'XML namespaces (SVG, MathML, XLink) in the Vue runtime'],
  ['vuejs.org', 'error-reference link inside Vue runtime error messages'],
  ['bit.ly', 'documentation link inside a Workbox console warning'],
  ['json-schema.org', '`$schema` identifier strings in Zod’s JSON Schema generator'],
  [ORIGIN_HOST, 'the app origin'],
  ['github.com', 'the "About" link to the source code'],
])

/** Attribute values are HTML-escaped by Vite (' → &#39;); browsers decode them. */
function decodeEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
}

const failures = []
const fail = (message) => failures.push(message)

function read(file) {
  const path = join(DIST, file)
  if (!existsSync(path)) {
    fail(`${file} is missing`)
    return null
  }
  return readFileSync(path, 'utf8')
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

if (!existsSync(DIST)) {
  console.error(`check-dist: ${DIST} does not exist. Run the web build first.`)
  process.exit(1)
}

// 1. CSP meta: present exactly once, exact Phase 1 policy, before any script or stylesheet.
const index = read('index.html')
for (const [file, html] of [
  ['index.html', index],
  ['404.html', read('404.html')],
]) {
  if (html === null) continue
  const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/gi)]
  if (metas.length !== 1) {
    fail(`${file}: expected exactly one CSP meta tag, found ${metas.length}`)
    continue
  }
  const csp = decodeEntities(metas[0][1])
  if (csp !== EXPECTED_CSP) {
    fail(`${file}: CSP differs from SPEC §7.\n  expected: ${EXPECTED_CSP}\n  actual:   ${csp}`)
  }
  const firstResource = html.search(/<(script|link|style)\b/i)
  if (firstResource !== -1 && metas[0].index > firstResource) {
    fail(`${file}: the CSP meta tag must come before any script, link or style`)
  }
}

// 2. 404.html is the SPA fallback for GitHub Pages deep links.
const notFound = read('404.html')
if (index !== null && notFound !== null && index !== notFound) {
  fail('404.html must be an exact copy of index.html')
}

// 3. Custom domain.
const cname = read('CNAME')
if (cname !== null && cname.trim() !== ORIGIN_HOST) {
  fail(`CNAME must contain ${ORIGIN_HOST}, found "${cname.trim()}"`)
}

// 4. Manifest bound to the root of the origin.
const manifestRaw = read('manifest.webmanifest')
if (manifestRaw !== null) {
  const manifest = JSON.parse(manifestRaw)
  if (manifest.start_url !== '/') fail(`manifest start_url must be "/", found "${manifest.start_url}"`)
  if (manifest.scope !== '/') fail(`manifest scope must be "/", found "${manifest.scope}"`)
  if (manifest.display !== 'standalone') fail('manifest display must be "standalone"')
  const icons = Array.isArray(manifest.icons) ? manifest.icons : []
  for (const [label, test] of [
    ['192px', (icon) => icon.sizes === '192x192'],
    ['512px', (icon) => icon.sizes === '512x512' && icon.purpose !== 'maskable'],
    ['512px maskable', (icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'],
  ]) {
    if (!icons.some(test)) fail(`manifest needs a ${label} icon (SPEC §7)`)
  }
  for (const icon of icons) {
    if (!existsSync(join(DIST, icon.src))) fail(`manifest icon ${icon.src} is missing from dist`)
  }
  if (manifest.share_target?.action !== '/import' || manifest.share_target?.method !== 'GET') {
    fail('manifest share_target must be GET /import (SPEC §5)')
  }
}
if (index !== null && !/<link rel="apple-touch-icon" href="\/apple-touch-icon-180x180\.png"/.test(index)) {
  fail('index.html needs the 180px apple-touch-icon (SPEC §7)')
}
read('apple-touch-icon-180x180.png')

// 5. Service worker.
read('sw.js')

// 6. No third-party URLs and no github.io links anywhere in the output.
for (const path of walk(DIST)) {
  if (!/\.(html|js|css|webmanifest|json|svg)$/.test(path)) continue
  const file = relative(DIST, path).replaceAll('\\', '/')
  const text = readFileSync(path, 'utf8')
  if (/github\.io/i.test(text)) fail(`${file}: links a github.io URL (the origin is ${ORIGIN_HOST})`)
  for (const match of text.matchAll(/\bhttps?:\/\/([a-z0-9.-]+)/gi)) {
    const host = match[1].toLowerCase()
    if (!ALLOWED_HOSTS.has(host)) fail(`${file}: references a third-party host "${host}"`)
  }
}

if (failures.length > 0) {
  console.error(`check-dist: ${failures.length} problem(s) in apps/web/dist\n`)
  for (const message of failures) console.error(`- ${message}`)
  process.exit(1)
}
console.log('check-dist: CSP, 404 fallback, CNAME, manifest, service worker and URLs OK')
