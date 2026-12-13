/* Loaded into the server under test with --import. It answers for Fanvue, so
   no test ever reaches the network. Behaviour is driven by a control file. */

import { readFileSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.env.FAKE_DIR
const real = globalThis.fetch

function control() {
  try {
    return JSON.parse(readFileSync(join(dir, 'control.json'), 'utf8'))
  } catch {
    return {}
  }
}

const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input))
  if (url.hostname === 'auth.fanvue.com') {
    const token = new URLSearchParams(init.body).get('refresh_token')
    appendFileSync(join(dir, 'calls.log'), `refresh ${token}\n`)
    await wait(control().refreshDelay ?? 0)
    const who = token.split('-')[0]
    return reply(200, { access_token: `${who}-access2`, refresh_token: `${who}-refresh2`, expires_in: 3600 })
  }
  if (url.hostname === 'api.fanvue.com') {
    const who = String(init.headers.authorization).replace('Bearer ', '').split('-')[0]
    appendFileSync(join(dir, 'calls.log'), `get ${who} ${url.pathname}${url.search}\n`)
    await wait(control().apiDelay ?? 0)
    return reply(200, { data: [{ owner: who }], nextCursor: null })
  }
  return real(input, init)
}
