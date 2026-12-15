/* The local API server, run as a real process against a stand-in for Fanvue.
   Run with: npm test */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
let nextPort = 5600

/* A copy of the server in its own folder, so a test never touches the real
   session, settings or data file. */
async function start({ seats = ['alice', 'bob'], expired = false, files = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'backstage-'))
  mkdirSync(join(dir, 'server'))
  for (const file of ['index.mjs', 'ai.mjs', 'seal.mjs']) copyFileSync(join(HERE, '..', 'server', file), join(dir, 'server', file))
  const accounts = Object.fromEntries(
    seats.map((name, i) => [
      name,
      {
        access: `${name}-access`,
        refresh: `${name}-refresh`,
        expiresAt: Date.now() + (expired ? -1000 : 3_600_000),
        scope: 'read:chat',
        profile: { uuid: `u-${name}`, name, handle: name },
        addedAt: i + 1,
      },
    ]),
  )
  if (seats.length) {
    writeFileSync(
      join(dir, '.fanvue-session.json'),
      JSON.stringify({ version: 2, active: seats[0], primary: seats[0], accounts }),
    )
  }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)

  const port = nextPort++
  const child = spawn(
    process.execPath,
    ['--import', pathToFileURL(join(HERE, 'fake-fanvue.mjs')).href, join(dir, 'server', 'index.mjs')],
    {
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        FAKE_DIR: dir,
        API_PORT: String(port),
        APP_ORIGIN: `http://127.0.0.1:${port}`,
        FANVUE_CLIENT_ID: 'id',
        FANVUE_CLIENT_SECRET: 'secret',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`server did not start: ${output}`)), 8000)
    child.stdout.on('data', () => {
      if (output.includes('Redirect URI')) {
        clearTimeout(timer)
        done()
      }
    })
  })

  const call = (path, { method = 'GET', headers = {}, body } = {}) =>
    new Promise((done, fail) => {
      const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
        let text = ''
        res.on('data', (chunk) => (text += chunk))
        res.on('end', () => {
          let parsed = null
          try {
            parsed = JSON.parse(text)
          } catch {
            /* HTML */
          }
          done({ status: res.statusCode, body: parsed, text })
        })
      })
      req.on('error', fail)
      req.end(body === undefined ? undefined : JSON.stringify(body))
    })

  const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
  return {
    dir,
    port,
    call,
    read,
    calls: () => (existsSync(join(dir, 'calls.log')) ? readFileSync(join(dir, 'calls.log'), 'utf8') : ''),
    control: (value) => writeFileSync(join(dir, 'control.json'), JSON.stringify(value)),
    alive: () => child.exitCode === null,
    stop: async () => {
      if (child.exitCode === null) {
        const gone = new Promise((done) => child.once('exit', done))
        child.kill()
        await gone
      }
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

test('a malformed address does not stop the server', async () => {
  const app = await start()
  try {
    await app.call('//').catch(() => {})
    await app.call('//[').catch(() => {})
    await pause(200)
    assert.ok(app.alive(), 'the server process exited')
    assert.equal((await app.call('/api/accounts')).status, 200)
  } finally {
    await app.stop()
  }
})

test('another host name cannot read the data, but can open the link page', async () => {
  const app = await start()
  try {
    const host = { host: 'attacker.example' }
    assert.equal((await app.call('/api/chats', { headers: host })).status, 403)
    assert.equal((await app.call('/api/store', { headers: host })).status, 403)
    assert.equal((await app.call('/l/alice', { headers: host })).status, 200)
    assert.equal((await app.call('/api/chats', { headers: { host: `localhost:${app.port}` } })).status, 200)
  } finally {
    await app.stop()
  }
})

test('a page on another origin cannot change anything', async () => {
  const app = await start()
  try {
    const headers = { origin: 'http://127.0.0.1:3000', 'sec-fetch-site': 'same-site' }
    assert.equal((await app.call('/api/auth/disconnect', { method: 'POST', headers })).status, 403)
    assert.equal((await app.call('/api/store', { method: 'DELETE', headers })).status, 403)
    assert.equal((await app.call('/api/accounts')).body.count, 2)
    const own = { origin: `http://127.0.0.1:${app.port}` }
    const ok = await app.call('/api/accounts/active', { method: 'POST', headers: own, body: { key: 'bob' } })
    assert.equal(ok.body.activeKey, 'bob')
  } finally {
    await app.stop()
  }
})

test('switching account during a token refresh keeps the new tokens', async () => {
  /* the start-up renewal is held open while the console switches seats */
  const app = await start({ expired: true, files: { 'control.json': '{"refreshDelay": 500}' } })
  try {
    await pause(100)
    await app.call('/api/accounts/active', { method: 'POST', body: { key: 'bob' } })
    await pause(1400)
    const saved = app.read('.fanvue-session.json')
    assert.equal(saved.accounts.alice.refresh, 'alice-refresh2')
    assert.equal(saved.accounts.bob.refresh, 'bob-refresh2')
    assert.equal(saved.active, 'bob')
    assert.equal(app.calls().match(/refresh alice-refresh$/gm).length, 1)
  } finally {
    await app.stop()
  }
})

test('a read that started on one account is filed under that account', async () => {
  const app = await start()
  try {
    app.control({ apiDelay: 400 })
    const pending = app.call('/api/chats?size=50')
    await pause(100)
    await app.call('/api/accounts/active', { method: 'POST', body: { key: 'bob' } })
    await pending
    const data = app.read('.backstage-data.json')
    assert.equal(data.accounts.alice.chats.data[0].owner, 'alice')
    assert.equal(data.accounts.bob, undefined)
  } finally {
    await app.stop()
  }
})

test('a read that finishes after the account is removed stores nothing', async () => {
  const app = await start()
  try {
    app.control({ apiDelay: 400 })
    const pending = app.call('/api/chats?size=50')
    await pause(100)
    await app.call('/api/accounts/remove', { method: 'POST', body: { key: 'alice' } })
    await pending
    assert.equal(existsSync(join(app.dir, '.backstage-data.json')), false)
  } finally {
    await app.stop()
  }
})

test('a filtered or later page does not replace the saved list', async () => {
  const app = await start()
  try {
    await app.call('/api/chats?size=50')
    const before = app.read('.backstage-data.json').accounts.alice.updatedAt
    await pause(30)
    await app.call('/api/chats?filter=unread')
    await app.call('/api/chats?cursor=abc')
    assert.equal(app.read('.backstage-data.json').accounts.alice.updatedAt, before)
  } finally {
    await app.stop()
  }
})

test('sort settings and the tracking link path reach Fanvue', async () => {
  const app = await start()
  try {
    await app.call('/api/subscribers?sortField=name&startDate=2026-01-01T00:00:00Z')
    await app.call('/api/tracking-links')
    assert.match(app.calls(), /\/v1\/subscribers\?sortField=name&startDate=/)
    assert.match(app.calls(), /\/v1\/tracking-links\?limit=50/)
  } finally {
    await app.stop()
  }
})

test('moving the data folder leaves no copy behind', async () => {
  const app = await start()
  const other = mkdtempSync(join(tmpdir(), 'backstage-data-'))
  try {
    await app.call('/api/chats?size=50')
    await app.call('/api/store/location', { method: 'POST', body: { dir: other } })
    assert.ok(existsSync(join(other, '.backstage-data.json')))
    assert.equal(existsSync(join(app.dir, '.backstage-data.json')), false)
    /* picking the same folder again must not delete the file */
    await app.call('/api/store/location', { method: 'POST', body: { dir: `${other}/` } })
    assert.ok(existsSync(join(other, '.backstage-data.json')))
  } finally {
    await app.stop()
    rmSync(other, { recursive: true, force: true })
  }
})

test('an unreadable data file is kept, not written over', async () => {
  const app = await start({ files: { '.backstage-data.json': '{"accounts": {"alice"' } })
  try {
    await app.call('/api/chats?size=50')
    const kept = readdirSync(app.dir).find((name) => name.startsWith('.backstage-data.json.unreadable-'))
    assert.ok(kept, 'the damaged file was not set aside')
    assert.equal(readFileSync(join(app.dir, kept), 'utf8'), '{"accounts": {"alice"')
  } finally {
    await app.stop()
  }
})

/* A stand-in for an OpenAI-compatible provider on this machine. */
async function model(answer = 'hey you') {
  const seen = []
  const server = createServer((req, res) => {
    let text = ''
    req.on('data', (chunk) => (text += chunk))
    req.on('end', () => {
      const body = text ? JSON.parse(text) : null
      seen.push({ url: req.url, auth: req.headers.authorization ?? null, body })
      const [status, payload] =
        typeof answer === 'function'
          ? answer(body, req)
          : [200, { choices: [{ message: { content: answer } }] }]
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(payload))
    })
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`
  return { baseUrl, seen, stop: () => new Promise((done) => server.close(done)) }
}

const save = (app, body) => app.call('/api/ai/config', { method: 'POST', body })
const draft = (app, extra = {}) =>
  app.call('/api/ai/draft', { method: 'POST', body: { chatUuid: 'fan-1', ...extra } })

test('the AI key is stored on the server and never given back', async () => {
  const app = await start()
  const ai = await model()
  try {
    const saved = await save(app, { baseUrl: `${ai.baseUrl}/`, model: 'm1', apiKey: 'sk-secret' })
    assert.deepEqual(saved.body, { baseUrl: ai.baseUrl, model: 'm1', hasKey: true })
    assert.ok(!(await app.call('/api/ai/config')).text.includes('sk-secret'))
    /* a save with an empty box keeps the key */
    assert.equal((await save(app, { baseUrl: ai.baseUrl, model: 'm2' })).body.hasKey, true)
    /* another server never receives it */
    const moved = await save(app, { baseUrl: 'https://example.com/v1', model: 'm2' })
    assert.equal(moved.body.hasKey, false)
    assert.equal(app.read('.backstage-ai.json').apiKey, '')
    assert.equal((await save(app, { baseUrl: 'http://example.com/v1', model: 'm' })).status, 400)
    assert.equal((await save(app, { baseUrl: 'file:///etc', model: 'm' })).status, 400)
  } finally {
    await app.stop()
    await ai.stop()
  }
})

test('a draft reads the chat without marking it read and sends nothing', async () => {
  const app = await start()
  const ai = await model('"Missed you too."')
  try {
    await save(app, { baseUrl: ai.baseUrl, model: 'm1', apiKey: 'sk-secret' })
    const res = await draft(app, { fan: { level: 'No plan', steer: 'keep it short' }, style: { ppvFloor: 12 } })
    assert.equal(res.status, 200)
    assert.equal(res.body.draft, 'Missed you too.')
    assert.equal(res.body.hold, null)
    assert.equal(res.body.account, 'alice')
    const sent = ai.seen[0]
    assert.equal(sent.url, '/v1/chat/completions')
    assert.equal(sent.auth, 'Bearer sk-secret')
    assert.match(sent.body.messages[0].content, /never name a price/)
    assert.doesNotMatch(sent.body.messages[0].content, /below \$12/)
    assert.match(sent.body.messages[0].content, /keep it short/)
    const calls = app.calls()
    assert.match(calls, /\/v1\/chats\/fan-1\/messages\?limit=30&markAsRead=false/)
    assert.doesNotMatch(calls, /post |send/)
  } finally {
    await app.stop()
    await ai.stop()
  }
})

test('a held chat comes back as a reason, not as a draft', async () => {
  const app = await start()
  const ai = await model('<think>hmm</think>HOLD: the fan asks to meet')
  try {
    await save(app, { baseUrl: ai.baseUrl, model: 'm1' })
    const res = await draft(app)
    assert.equal(res.body.draft, null)
    assert.equal(res.body.hold, 'the fan asks to meet')
    assert.equal(ai.seen[0].auth, null)
  } finally {
    await app.stop()
    await ai.stop()
  }
})

test('a provider refusal is explained without showing the key', async () => {
  const app = await start()
  const ai = await model(() => [401, { error: { message: 'bad key sk-secret' } }])
  try {
    await save(app, { baseUrl: ai.baseUrl, model: 'm1', apiKey: 'sk-secret' })
    const res = await draft(app)
    assert.equal(res.status, 502)
    assert.match(res.body.message, /refused the key/)
    assert.ok(!res.text.includes('sk-secret'))
  } finally {
    await app.stop()
    await ai.stop()
  }
})

test('a model that takes no temperature is asked again without it', async () => {
  const app = await start()
  const ai = await model((body) =>
    'temperature' in body
      ? [400, { error: { message: 'temperature is not supported' } }]
      : [200, { choices: [{ message: { content: 'ok' } }] }],
  )
  try {
    await save(app, { baseUrl: ai.baseUrl, model: 'm1' })
    assert.equal((await draft(app, { style: { temperature: 0.7 } })).body.draft, 'ok')
    assert.equal(ai.seen.length, 2)
  } finally {
    await app.stop()
    await ai.stop()
  }
})

test('drafting needs a connection, a chat and an adult persona', async () => {
  const app = await start()
  try {
    assert.equal((await draft(app)).body.error, 'ai_not_set')
    assert.equal((await draft(app, { style: { persona: { age: '17' } } })).body.error, 'bad_persona')
    const foreign = { origin: 'http://127.0.0.1:3000' }
    assert.equal((await app.call('/api/ai/config', { method: 'POST', headers: foreign, body: {} })).status, 403)
  } finally {
    await app.stop()
  }
})
