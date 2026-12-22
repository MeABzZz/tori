// Records and verifies the exact source commit behind a Pages payload.
// This script does not deploy or have access to cloud credentials.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const provenance = 'tori-release.json'
const required = [
  'index.html',
  '_worker.js',
  '_routes.json',
  'api/tori-update/index.html',
  'api/tori-update/update.js'
]
const sensitive =
  /^(?:\.env(?:\.|$)|\.dev\.vars(?:\.|$)|\.git$|\.wrangler$)|\.(?:pem|key|p12|pfx|jks|keystore)$/i
const sha = /^[0-9a-f]{40}$/

function fingerprint(dir) {
  if (!lstatSync(dir).isDirectory()) throw Error('Release payload must be a directory')
  for (const name of required) {
    try {
      if (!lstatSync(resolve(dir, name)).isFile()) throw Error('Invalid payload entry')
    } catch {
      throw Error('Missing required regular release file: ' + name)
    }
  }
  const entries = []
  const walk = (root) => {
    for (const name of readdirSync(root).sort()) {
      if (sensitive.test(name)) throw Error('Credential-like release entry: ' + name)
      const full = resolve(root, name)
      const path = relative(dir, full).split(sep).join('/')
      const info = lstatSync(full)
      if (info.isDirectory()) walk(full)
      else if (!info.isFile()) throw Error('Non-regular release entry: ' + path)
      else if (path !== provenance) {
        const value = createHash('sha256').update(readFileSync(full)).digest('hex')
        entries.push([path, value])
      }
    }
  }
  walk(dir)
  if (!entries.length) throw Error('Empty release payload')
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex')
}

export function assertReleasePayload(dir, expected) {
  if (!sha.test(expected)) throw Error('Expected GitHub commit SHA is missing or invalid')
  if (!lstatSync(resolve(dir, provenance)).isFile()) throw Error('Invalid release manifest')
  const value = JSON.parse(readFileSync(resolve(dir, provenance), 'utf8'))
  if (
    value.version !== 1 ||
    value.repository !== 'MeABzZz/tori' ||
    value.commit !== expected ||
    value.payloadSha256 !== fingerprint(resolve(dir))
  )
    throw Error('Release does not match the reviewed GitHub commit and payload')
  return value
}

export function stampCiBuild(
  dir,
  env = process.env,
  git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
) {
  if (
    env.GITHUB_ACTIONS !== 'true' ||
    env.GITHUB_REPOSITORY !== 'MeABzZz/tori' ||
    !sha.test(env.GITHUB_SHA ?? '') ||
    env.GITHUB_SHA !== git(['rev-parse', 'HEAD']) ||
    git(['status', '--porcelain'])
  ) {
    throw Error('Stamp only a clean GitHub Actions checkout of MeABzZz/tori')
  }
  const value = {
    version: 1,
    repository: 'MeABzZz/tori',
    commit: env.GITHUB_SHA,
    payloadSha256: fingerprint(resolve(dir))
  }
  writeFileSync(resolve(dir, provenance), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
  return value
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [action, dir, expected] = process.argv.slice(2)
  if (!dir || !['stamp', 'verify'].includes(action))
    throw Error('Usage: tori-release-source.mjs stamp DIR | verify DIR EXPECTED_SHA')
  const value = action === 'stamp' ? stampCiBuild(dir) : assertReleasePayload(dir, expected ?? '')
  console.log(value.commit)
}
