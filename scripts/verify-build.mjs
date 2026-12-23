import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const isQa = process.argv[2] === '--qa'
const output = isQa ? 'dist-qa' : 'dist'
const expectedName = isQa ? 'seasonScope QA' : 'seasonScope'
const distDirectory = fileURLToPath(new URL(`../${output}/`, import.meta.url))
const manifestPath = join(distDirectory, 'manifest.json')

if (!existsSync(manifestPath)) {
  throw new Error(`${output}/manifest.json is missing. Run pnpm build first.`)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
if (manifest.name !== expectedName) {
  throw new Error(`Expected ${expectedName} in ${output}/manifest.json.`)
}
const expectedPermissions = ['storage', 'alarms']
const expectedOrigins = [
  'https://api.tvmaze.com/*',
  'https://static.tvmaze.com/*',
]

if (
  JSON.stringify(manifest.permissions) !== JSON.stringify(expectedPermissions)
) {
  throw new Error(
    'The built manifest contains unexpected extension permissions.',
  )
}
if (
  JSON.stringify(manifest.host_permissions) !== JSON.stringify(expectedOrigins)
) {
  throw new Error('The built manifest contains unexpected host permissions.')
}
if (manifest.action?.default_popup) {
  throw new Error(
    'The built manifest must open the SPA through action.onClicked.',
  )
}
if (manifest.action?.default_title !== `Open ${expectedName}`) {
  throw new Error('The built manifest is missing the SPA action title.')
}
const imagePolicy = manifest.content_security_policy?.extension_pages
  ?.split(';')
  .map((directive) => directive.trim())
  .find((directive) => directive.startsWith('img-src '))
if (imagePolicy !== "img-src 'self' https://static.tvmaze.com") {
  throw new Error('The built manifest is missing the TVmaze image policy.')
}
if (!existsSync(join(distDirectory, 'index.html'))) {
  throw new Error('The SPA entry page is missing from the production artifact.')
}
if (!existsSync(join(distDirectory, 'THIRD-PARTY-LICENSES.md'))) {
  throw new Error('The dependency licenses are missing from the build.')
}
if (manifest.background?.service_worker !== 'service-worker-loader.js') {
  throw new Error(
    'The built manifest does not point to the bundled service worker.',
  )
}
if (!existsSync(join(distDirectory, manifest.background.service_worker))) {
  throw new Error('The service worker is missing from the production artifact.')
}
if (existsSync(join(distDirectory, 'notification-icon.png'))) {
  throw new Error('The obsolete notification icon is present in the build.')
}

function readPngDimensions(path) {
  const png = readFileSync(path)
  if (png.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error(`${path} is not a PNG file.`)
  }
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
  }
}

const expectedIcons = {
  'icon-16.png': 16,
  'icon-32.png': 32,
  'icon-48.png': 48,
  'icon-128.png': 128,
}
for (const [name, size] of Object.entries(expectedIcons)) {
  const path = join(distDirectory, name)
  if (!existsSync(path)) throw new Error(`${name} is missing from the build.`)
  const dimensions = readPngDimensions(path)
  if (dimensions.width !== size || dimensions.height !== size) {
    throw new Error(`${name} must be ${size}x${size}.`)
  }
}

function collectTextFiles(directory) {
  const result = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) result.push(...collectTextFiles(path))
    else if (['.html', '.js', '.json'].includes(extname(entry.name))) {
      result.push(path)
    }
  }
  return result
}

const forbidden = [
  ['VITE', 'TMDB', 'READ', 'ACCESS', 'TOKEN'].join('_'),
  `api.${'themoviedb'}.org`,
  `image.${'tmdb'}.org`,
  ['next', 'episode', 'to', 'air'].join('_'),
  ['Authorization:', 'Bearer'].join(' '),
  'chrome.notifications',
  'pendingNotification',
  'deliveredNotificationRevision',
  'radarsV2',
]
const bundle = collectTextFiles(distDirectory)
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n')

const includesTrackingLimit = bundle.includes('You can track up to 5 shows.')
if (includesTrackingLimit === isQa) {
  throw new Error(`Unexpected five-show tracking limit in ${output}.`)
}

for (const value of forbidden) {
  if (bundle.includes(value)) {
    throw new Error(`Production artifact contains forbidden value: ${value}`)
  }
}

console.log(`${expectedName} artifact verification passed (${output}).`)
