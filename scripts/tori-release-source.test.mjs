import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { assertReleasePayload, stampCiBuild } from './tori-release-source.mjs'

const commit = 'a'.repeat(40)
const env = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'MeABzZz/tori', GITHUB_SHA: commit }
const git = ([command]) => (command === 'rev-parse' ? commit : '')
function check(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tori-release-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'assets'))
  mkdirSync(join(dir, 'api', 'tori-update'), { recursive: true })
  writeFileSync(join(dir, 'api', 'tori-update', 'index.html'), '<!doctype html>')
  writeFileSync(join(dir, 'api', 'tori-update', 'update.js'), 'registration.update()')
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  writeFileSync(join(dir, '_routes.json'), '{"version":1}')
  mkdirSync(join(dir, '.well-known'))
  writeFileSync(join(dir, '.well-known', 'assetlinks.json'), '[]')
  writeFileSync(join(dir, 'assets', 'app.js'), 'export default 42')
  writeFileSync(join(dir, '_worker.js'), 'export default {fetch(){}}')
  return dir
}

test('identifies an unchanged recorded bundle', (t) => {
  const dir = check(t)
  assert.equal(assertReleasePayload(dir, stampCiBuild(dir, env, git).commit).commit, commit)
})

test('rejects a modified worker or added assets', (t) => {
  const dir = check(t)
  stampCiBuild(dir, env, git)
  writeFileSync(join(dir, '_worker.js'), 'different')
  assert.throws(() => assertReleasePayload(dir, commit), /does not match/)
  writeFileSync(join(dir, '_worker.js'), 'export default {fetch(){}}')
  writeFileSync(join(dir, 'bypass.txt'), 'new')
  assert.throws(() => assertReleasePayload(dir, commit), /does not match/)
})

test('rejects manual, dirty and wrong repository builds', (t) => {
  const dir = check(t)
  assert.throws(() => stampCiBuild(dir, {}, git), /clean GitHub Actions/)
  assert.throws(() => stampCiBuild(dir, env, () => 'modified'), /clean GitHub Actions/)
  assert.throws(
    () => stampCiBuild(dir, { ...env, GITHUB_REPOSITORY: 'someone/tori' }, git),
    /clean GitHub Actions/
  )
})

test('rejects a different source commit or symlink in payload', (t) => {
  const dir = check(t)
  stampCiBuild(dir, env, git)
  assert.throws(() => assertReleasePayload(dir, 'b'.repeat(40)), /does not match/)
  symlinkSync('_worker.js', join(dir, 'alias.js'))
  assert.throws(() => assertReleasePayload(dir, commit), /Non-regular/)
})

test('refuses an incomplete or credential-containing artifact', (t) => {
  const dir = check(t)
  rmSync(join(dir, '_worker.js'))
  assert.throws(
    () => stampCiBuild(dir, env, git),
    /Missing required regular release file: _worker.js/
  )
  writeFileSync(join(dir, '_worker.js'), 'export default {}')
  writeFileSync(join(dir, '.dev.vars.local'), 'TOKEN=do-not-package')
  assert.throws(() => stampCiBuild(dir, env, git), /Credential-like release entry/)
})
