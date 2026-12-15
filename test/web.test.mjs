/* End to end test of the web edition: a fake Fanvue, the gateway and real
   per-creator processes. Covers sign-up through Fanvue, choosing a login,
   later sign-ins, separation between creators, plan checks and deletion. */

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'

const FAKE_PORT = 5931
const GW_PORT = 5932
const GW2_PORT = 5933
const FAKE = `http://127.0.0.1:${FAKE_PORT}`

class Client {
  constructor(base) {
    this.base = base
    this.jar = new Map()
  }
  async req(path, { method = 'GET', form, json, headers = {}, origin = true } = {}) {
    const h = { ...headers }
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ')
    if (origin && method !== 'GET') h.origin = this.base
    let body
    if (form) {
      h['content-type'] = 'application/x-www-form-urlencoded'
      body = new URLSearchParams(form).toString()
    }
    if (json) {
      h['content-type'] = 'application/json'
      body = JSON.stringify(json)
    }
    const res = await fetch(this.base + path, { method, headers: h, body, redirect: 'manual' })
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';')
      const [k, ...v] = pair.split('=')
      if (/max-age=0/i.test(attrs.join(';')) || v.join('=') === '') this.jar.delete(k.trim())
      else this.jar.set(k.trim(), v.join('='))
    }
    return res
  }
  /* Walk the Fanvue sign-in: start, authorize, callback. */
  async connect() {
    let res = await this.req('/web/signup')
    assert.equal(res.status, 302)
    res = await this.req('/api/auth/start')
    assert.equal(res.status, 302)
    const authorize = res.headers.get('location')
    assert.ok(authorize.startsWith(FAKE), authorize)
    const back = await fetch(authorize, { redirect: 'manual' })
    const callback = new URL(back.headers.get('location'))
    res = await this.req(callback.pathname + callback.search)
    assert.equal(res.status, 302, 'callback redirects')
    return res
  }
}

let fake
const gateways = []
async function who(name) {
  await fetch(`${FAKE}/__who`, { method: 'POST', body: JSON.stringify({ who: name }) })
}

async function startGateway(port, extra = {}) {
  delete process.env.FANVUE_SCOPES /* a developer's own settings must not leak into the test */
  const dataDir = mkdtempSync(join(tmpdir(), 'backstage-web-'))
  Object.assign(process.env, {
    PUBLIC_URL: `http://127.0.0.1:${port}`, PORT: String(port), BIND: '127.0.0.1', DATA_DIR: dataDir,
    SECRET_KEY: 'a'.repeat(48), FANVUE_CLIENT_ID: 'test-client', FANVUE_CLIENT_SECRET: 'test-secret',
    FANVUE_API_BASE: FAKE, FANVUE_AUTH_BASE: FAKE, LEGAL_DIR: join(process.cwd(), 'legal'), ...extra,
  })
  const { createGateway } = await import(`../server/web.mjs?${port}`)
  const { loadConfig } = await import('../server/web/config.mjs')
  const gateway = createGateway(loadConfig())
  await gateway.listen()
  gateways.push(gateway)
  return { gateway, dataDir, base: `http://127.0.0.1:${port}` }
}

before(async () => {
  fake = spawn(process.execPath, ['scripts/fake-fanvue.mjs'], { env: { ...process.env, FAKE_PORT: String(FAKE_PORT) }, stdio: 'ignore' })
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${FAKE}/img/1.svg`)
      return
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error('fake Fanvue did not start')
})

after(async () => {
  for (const g of gateways) await g.close()
  fake?.kill()
})

describe('web edition', () => {
  let site
  const luna = () => new Client(site.base)

  before(async () => {
    site = await startGateway(GW_PORT)
  })

  test('a visitor sees the sign-in page, and no data', async () => {
    const c = luna()
    const home = await c.req('/')
    assert.equal(home.status, 200)
    const text = await home.text()
    assert.match(text, /Sign in/)
    assert.match(text, /Fanvue App Store/)
    assert.match(text, /Privacy Policy/)
    assert.equal((await c.req('/api/chats')).status, 401)
    assert.equal((await c.req('/api/auth/status')).status, 401)
    assert.equal((await c.req('/privacy')).status, 200)
    assert.equal((await c.req('/terms')).status, 200)
  })

  test('host and origin checks', async () => {
    const status = await new Promise((resolve) => {
      const r = httpRequest({ host: '127.0.0.1', port: GW_PORT, path: '/', headers: { host: 'evil.example' } }, (res) => {
        res.resume()
        resolve(res.statusCode)
      })
      r.end()
    })
    assert.equal(status, 421)
    const c = luna()
    const res = await c.req('/web/login', { method: 'POST', form: { username: 'a', password: 'b' }, headers: { origin: 'https://evil.example' }, origin: false })
    assert.equal(res.status, 403)
  })

  let lunaClient
  test('first sign-up goes through Fanvue, then a login is chosen', async () => {
    await who('luna')
    lunaClient = luna()
    const cb = await lunaClient.connect()
    assert.match(cb.headers.get('location'), /#settings$/)
    const home = await lunaClient.req('/')
    assert.equal(home.status, 303)
    assert.equal(home.headers.get('location'), '/web/finish')
    const page = await (await lunaClient.req('/web/finish')).text()
    assert.match(page, /@lunavale/)

    /* the data routes stay shut until a login exists */
    assert.equal((await lunaClient.req('/api/chats')).status, 401)

    const weak = await lunaClient.req('/web/finish', { method: 'POST', form: { username: 'luna', password: 'short', password2: 'short' } })
    assert.equal(weak.status, 400)
    const mismatch = await lunaClient.req('/web/finish', { method: 'POST', form: { username: 'luna', password: 'correct horse battery', password2: 'different one here' } })
    assert.equal(mismatch.status, 400)
    const ok = await lunaClient.req('/web/finish', { method: 'POST', form: { username: 'luna', password: 'correct horse battery', password2: 'correct horse battery' } })
    assert.equal(ok.status, 303)
  })

  test('the console works, and the data is the creator\'s own', async () => {
    const me = await (await lunaClient.req('/web/me')).json()
    assert.equal(me.username, 'luna')
    assert.equal(me.handle, 'lunavale')
    const chats = await (await lunaClient.req('/api/chats')).json()
    assert.equal(chats.data.length, 12)
    const home = await lunaClient.req('/')
    assert.equal(home.status, 200)
    assert.match(await home.text(), /<div id="root">/)
    const status = await (await lunaClient.req('/api/auth/status')).json()
    assert.equal(status.connected, true)
    assert.equal(status.web, true)
    assert.equal(status.appType, 'off_platform')
    /* read-only scopes only */
    assert.ok(!status.requested.some((s) => s.startsWith('write:')), status.requested.join(' '))
  })

  test('tokens are encrypted on disk', async () => {
    const dir = join(site.dataDir, 'users')
    const id = readdirSync(dir).find((d) => existsSync(join(dir, d, '.fanvue-session.json')))
    const raw = readFileSync(join(dir, id, '.fanvue-session.json'), 'utf8')
    assert.match(raw, /"enc":1/)
    assert.ok(!raw.includes('luna-rt'), 'refresh token is not in plain text')
    const data = readFileSync(join(dir, id, '.backstage-data.json'), 'utf8')
    assert.ok(!data.includes('lunavale'), 'saved fan data is encrypted')
  })

  test('later sign-ins use the username and password', async () => {
    const c = luna()
    const bad = await c.req('/web/login', { method: 'POST', form: { username: 'luna', password: 'wrong password here' } })
    assert.equal(bad.status, 401)
    const good = await c.req('/web/login', { method: 'POST', form: { username: 'Luna', password: 'correct horse battery' } })
    assert.equal(good.status, 303)
    assert.equal((await (await c.req('/api/chats')).json()).data.length, 12)
    const out = await c.req('/web/logout', { method: 'POST' })
    assert.equal(out.status, 303)
    assert.equal((await c.req('/api/chats')).status, 401)
  })

  test('the internal routes are not reachable from outside', async () => {
    const res = await lunaClient.req('/api/internal/subscription?app=11111111-1111-4111-8111-111111111111')
    assert.equal(res.status, 404)
  })

  test('a second creator gets separate data', async () => {
    await who('max')
    const c = luna()
    await c.connect()
    const done = await c.req('/web/finish', { method: 'POST', form: { username: 'max', password: 'another long password', password2: 'another long password' } })
    assert.equal(done.status, 303)
    const chats = await (await c.req('/api/chats')).json()
    assert.equal(chats.data.length, 3)
    assert.equal((await (await c.req('/web/me')).json()).handle, 'maxreed')

    /* the link-page address is unique across the site */
    const taken = await c.req('/api/links', { method: 'POST', json: { slug: 'lunavale' } })
    assert.equal(taken.status, 409)
    const mine = await c.req('/api/links', { method: 'POST', json: { slug: 'max-reed' } })
    assert.equal(mine.status, 200)
  })

  test('the public link page opens for anyone', async () => {
    const res = await new Client(site.base).req('/l/lunavale')
    assert.equal(res.status, 200)
    assert.match(await res.text(), /Backstage link page/)
    assert.equal((await new Client(site.base).req('/l/nobody-here')).status, 404)
  })

  test('connecting Fanvue again lets the creator set a new password', async () => {
    await who('luna')
    const c = luna()
    await c.connect()
    const page = await (await c.req('/web/finish')).text()
    assert.match(page, /Set a new password/)
    assert.match(page, /<b>luna<\/b>/)
    const res = await c.req('/web/finish', { method: 'POST', form: { password: 'brand new passphrase', password2: 'brand new passphrase' } })
    assert.equal(res.status, 303)
    assert.equal((await (await c.req('/web/me')).json()).username, 'luna')
    /* the old password and the old sessions no longer work */
    assert.equal((await lunaClient.req('/web/me')).status, 401)
    const old = await luna().req('/web/login', { method: 'POST', form: { username: 'luna', password: 'correct horse battery' } })
    assert.equal(old.status, 401)
    const fresh = await luna().req('/web/login', { method: 'POST', form: { username: 'luna', password: 'brand new passphrase' } })
    assert.equal(fresh.status, 303)
  })

  test('wrong passwords are limited', async () => {
    const c = luna()
    let last
    for (let i = 0; i < 8; i++) last = await c.req('/web/login', { method: 'POST', form: { username: 'ratelimited', password: 'nope nope nope' } })
    assert.equal(last.status, 429)
  })

  test('export and delete', async () => {
    await who('ivy')
    const c = luna()
    await c.connect()
    await c.req('/web/finish', { method: 'POST', form: { username: 'ivy', password: 'long quiet password here', password2: 'long quiet password here' } })
    const exp = await c.req('/web/export')
    assert.equal(exp.status, 200)
    const data = await exp.json()
    assert.equal(data.account.username, 'ivy')
    assert.ok(data.savedFanvueData === null || typeof data.savedFanvueData === 'object')
    assert.ok(!JSON.stringify(data).includes('ivy-rt'))

    const noConfirm = await c.req('/web/delete', { method: 'POST', form: { password: 'long quiet password here', confirm: 'no' } })
    assert.equal(noConfirm.status, 400)
    const del = await c.req('/web/delete', { method: 'POST', form: { password: 'long quiet password here', confirm: 'DELETE' } })
    assert.equal(del.status, 303)
    const again = await luna().req('/web/login', { method: 'POST', form: { username: 'ivy', password: 'long quiet password here' } })
    assert.equal(again.status, 401)
    const users = readdirSync(join(site.dataDir, 'users'))
    for (const id of users) assert.ok(!Object.values(site.gateway.store.book.users).every((u) => u.id !== id), 'every folder belongs to a user')
  })
})

describe('sending and posting are opt-in', () => {
  let site
  const CHAT = '33333333-3333-4333-8333-333333333333'
  before(async () => {
    site = await startGateway(5934)
  })
  test('off by default, on after the creator allows it, one item per press', async () => {
    await who('ivy')
    const c = new Client(site.base)
    await c.connect()
    await c.req('/web/finish', { method: 'POST', form: { username: 'writer', password: 'a long enough password', password2: 'a long enough password' } })
    const status0 = await (await c.req('/api/auth/status')).json()
    assert.equal(status0.canSend, false)
    assert.equal(status0.canPost, false)
    const off = await c.req(`/api/chats/${CHAT}/send`, { method: 'POST', json: { text: 'hi', confirm: true } })
    assert.equal(off.status, 403)
    assert.equal((await off.json()).error, 'write_not_allowed')

    /* the creator presses "Allow sending and posting" */
    const start = await c.req('/api/auth/start?write=1')
    const loc = start.headers.get('location')
    assert.match(new URL(loc).searchParams.get('scope'), /write:chat/)
    const back = await fetch(loc, { redirect: 'manual' })
    const cb = new URL(back.headers.get('location'))
    assert.equal((await c.req(cb.pathname + cb.search)).status, 302)
    const status1 = await (await c.req('/api/auth/status')).json()
    assert.equal(status1.canSend, true)
    assert.equal(status1.canPost, true)

    const unconfirmed = await c.req(`/api/chats/${CHAT}/send`, { method: 'POST', json: { text: 'hi' } })
    assert.equal(unconfirmed.status, 400)
    assert.equal((await c.req('/api/chats/not-a-uuid/send', { method: 'POST', json: { text: 'hi', confirm: true } })).status, 400)
    assert.equal((await c.req(`/api/chats/${CHAT}/send`, { method: 'POST', json: { text: '   ', confirm: true } })).status, 400)
    const ok = await c.req(`/api/chats/${CHAT}/send`, { method: 'POST', json: { text: 'Thank you!', confirm: true } })
    assert.equal(ok.status, 200)

    assert.equal((await c.req('/api/posts/create', { method: 'POST', json: { text: 'x', audience: 'subscribers' } })).status, 400)
    assert.equal((await c.req('/api/posts/create', { method: 'POST', json: { text: 'x', audience: 'subscribers', price: 500, confirm: true } })).status, 400, 'price needs media')
    assert.equal((await c.req('/api/posts/create', { method: 'POST', json: { text: 'x', audience: 'subscribers', publishAt: '2001-01-01T00:00:00Z', confirm: true } })).status, 400)
    const when = new Date(Date.now() + 3 * 86400_000).toISOString()
    const post = await c.req('/api/posts/create', { method: 'POST', json: { text: 'Good morning', audience: 'followers-and-subscribers', publishAt: when, confirm: true } })
    assert.equal(post.status, 200)
    assert.equal((await post.json()).scheduled, true)

    const sent = await (await fetch(`${FAKE}/__sent`, { headers: { authorization: 'Bearer ivy-at-x' } })).json()
    assert.equal(sent.length, 2)
    assert.equal(sent[0].body.text, 'Thank you!')
    assert.equal(sent[1].body.publishAt, when)

    /* reconnecting without the switch drops the permission again */
    const again = await c.req('/api/auth/start')
    const back2 = await fetch(again.headers.get('location'), { redirect: 'manual' })
    const cb2 = new URL(back2.headers.get('location'))
    await c.req(cb2.pathname + cb2.search)
    assert.equal((await (await c.req('/api/auth/status')).json()).canSend, false)
  })
})

describe('plans through Fanvue billing', () => {
  let site
  const APP = '99999999-9999-4999-8999-999999999999'
  before(async () => {
    site = await startGateway(GW2_PORT, {
      BILLING_REQUIRED: '1', FANVUE_APP_UUID: APP, FANVUE_WEBHOOK_SECRET: 'whsec_test',
      PLAN_TIERS: JSON.stringify({ '22222222-2222-4222-8222-222222222222': { name: 'Pro', draftsPerDay: 0 }, '55555555-5555-4555-8555-555555555555': { name: 'Starter', draftsPerDay: 2 } }),
    })
  })

  const join2 = async (name, username) => {
    await who(name)
    const c = new Client(site.base)
    await c.connect()
    await c.req('/web/finish', { method: 'POST', form: { username, password: 'a long enough password', password2: 'a long enough password' } })
    return c
  }

  test('a creator with a plan gets in, one without gets the paywall', async () => {
    const paid = await join2('luna', 'paidluna')
    assert.equal((await paid.req('/api/chats')).status, 200)
    assert.equal((await (await paid.req('/web/me')).json()).plan, 'Pro')

    const free = await join2('max', 'freemax')
    const wall = await free.req('/api/chats')
    assert.equal(wall.status, 402)
    const page = await free.req('/')
    assert.equal(page.status, 402)
    assert.match(await page.text(), /Choose a plan on Fanvue/)
    /* the account page and sign-out stay open */
    assert.equal((await free.req('/account')).status, 200)
  })

  test('the plan caps AI drafts per day', async () => {
    const c = await join2('ivy', 'capivy')
    const first = await c.req('/api/ai/draft', { method: 'POST', json: { chatUuid: 'x' } })
    /* no AI is configured, so the creator's process answers an error; the cap counts only successes */
    assert.notEqual(first.status, 429)
    const user = Object.values(site.gateway.store.book.users).find((u) => u.username === 'capivy')
    user.usage = { day: new Date().toISOString().slice(0, 10), drafts: 2 }
    const over = await c.req('/api/ai/draft', { method: 'POST', json: { chatUuid: 'x' } })
    assert.equal(over.status, 429)
  })

  test('webhooks need a valid signature', async () => {
    const body = JSON.stringify({ id: 'evt-1', type: 'app.subscription.activated', data: { buyer: { uuid: '11111111-1111-4111-8111-111111111111' } } })
    const t = Math.floor(Date.now() / 1000)
    const sig = createHmac('sha256', 'whsec_test').update(`${t}.${body}`).digest('hex')
    const bad = await fetch(site.base + '/webhooks/fanvue', { method: 'POST', body, headers: { 'x-fanvue-signature': `t=${t},v0=deadbeef` } })
    assert.equal(bad.status, 401)
    const good = await fetch(site.base + '/webhooks/fanvue', { method: 'POST', body, headers: { 'x-fanvue-signature': `t=${t},v0=${sig}` } })
    assert.equal(good.status, 200)
    const dup = await (await fetch(site.base + '/webhooks/fanvue', { method: 'POST', body, headers: { 'x-fanvue-signature': `t=${t},v0=${sig}` } })).json()
    assert.equal(dup.duplicate, true)
    const old = await fetch(site.base + '/webhooks/fanvue', { method: 'POST', body, headers: { 'x-fanvue-signature': `t=${t - 1000},v0=${createHmac('sha256', 'whsec_test').update(`${t - 1000}.${body}`).digest('hex')}` } })
    assert.equal(old.status, 401)
  })
})
