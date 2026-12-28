import { rolldown } from 'rolldown'
import { readFileSync, writeFileSync } from 'node:fs'

// A generated app shell must not consume an OAuth callback.
const navigationApiDenylist = /^\/api(?:[/?]|$)/
const sw = readFileSync('dist/sw.js', 'utf8')
if (!sw.includes('denylist:[' + String(navigationApiDenylist))) {
  throw new Error('Workbox app shell must exclude API navigations before packaging Tori')
}

const bundle = await rolldown({
  input: 'server/tori-pages-worker.ts',
  platform: 'browser',
  onwarn(warning, defaultHandler) {
    if (warning.code === 'UNRESOLVED_IMPORT') throw Error(warning.message)
    defaultHandler(warning)
  }
})
try {
  await bundle.write({ file: 'dist/_worker.js', format: 'esm', codeSplitting: false })
  writeFileSync(
    'dist/_routes.json',
    JSON.stringify({
      version: 1,
      include: ['/api/tori-auth', '/api/tori-auth/*', '/api/tori-news'],
      exclude: []
    })
  )
} finally {
  await bundle.close()
}
