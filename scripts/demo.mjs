/* Starts everything for a demo or the sales screenshots, all on this machine:
   a fake Fanvue (made-up creator and fans), a fake AI model, and the web
   edition wired to them.  node scripts/demo.mjs  then open http://127.0.0.1:5950
   Stop with Ctrl+C. Nothing here contacts Fanvue or any AI service. */

import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const data = mkdtempSync(join(tmpdir(), 'backstage-demo-'))
const kids = []
const run = (file, env = {}) => {
  const p = spawn(process.execPath, [join(root, file)], { env: { ...process.env, ...env }, stdio: 'inherit', cwd: root })
  kids.push(p)
  return p
}
run('scripts/fake-fanvue.mjs', { FAKE_PORT: '5900' })
run('scripts/fake-model.mjs', { MODEL_PORT: '5901' })
setTimeout(() => {
  run('server/web.mjs', {
    PUBLIC_URL: 'http://127.0.0.1:5950', PORT: '5950', BIND: '127.0.0.1', DATA_DIR: data,
    SECRET_KEY: 'demo'.repeat(16), FANVUE_CLIENT_ID: 'demo-client', FANVUE_CLIENT_SECRET: 'demo-secret',
    FANVUE_API_BASE: 'http://127.0.0.1:5900', FANVUE_AUTH_BASE: 'http://127.0.0.1:5900',
    ALLOW_PRIVATE_AI: '1', COMPANY_NAME: 'Demo Company', SUPPORT_EMAIL: 'support@example.com',
  })
  console.log('\nDemo ready: http://127.0.0.1:5950  (choose "Connect with Fanvue")\nAI address to try: http://127.0.0.1:5901/v1  (any key)\n')
}, 600)
const stop = () => { for (const k of kids) k.kill(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
