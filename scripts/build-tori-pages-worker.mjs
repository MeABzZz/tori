import { rolldown } from 'rolldown'
import { writeFileSync } from 'node:fs'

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
      include: ['/api/tori-auth', '/api/tori-auth/*'],
      exclude: []
    })
  )
} finally {
  await bundle.close()
}
