import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const files = readdirSync(new URL('./', import.meta.url)).filter(file => /^validate-.*\.mjs$/.test(file)).sort()
const failures = []
for (const file of files) {
  const run = spawnSync(process.execPath, ['tools/' + file], { cwd: root, encoding: 'utf8', timeout: 120000 })
  if (run.status === 0) console.log('PASS', file)
  else {
    failures.push(file)
    console.error('FAIL', file, run.error || '', run.stdout, run.stderr)
  }
}
console.log(files.length - failures.length, '/', files.length, 'passed')
if (!files.length || failures.length) process.exitCode = 1
