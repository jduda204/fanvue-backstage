/* Backstage web edition: the gateway.

   One public site for many creators. A creator signs up by connecting Fanvue
   (the OAuth sign-in), then chooses a username and password for later visits.
   Each creator's console runs as its own process (server/index.mjs in web
   mode) with its own data folder and its own key; this gateway checks who is
   asking and passes the request to the right one.

   Run:  node server/web.mjs        (settings come from the environment) */

import { createServer, request as httpRequest } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createChildren } from './web/children.mjs'
import { loadConfig, ROOT } from './web/config.mjs'
import { limiter } from './web/limiter.mjs'
import { accountPage, docPage, finishPage, loginPage, markdown, notConnectedPage, paywallPage } from './web/pages.mjs'
import { checkPassword, hashPassword, passwordProblem, usernameProblem } from './web/passwords.mjs'
import { openStore } from './web/store.mjs'
import { isSealed, unseal } from './seal.mjs'

const DIST = join(ROOT, 'dist')
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
}
const sanitizeSlug = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"

export function createGateway(config = loadConfig()) {
  const store = openStore(config.dataDir)
  const children = createChildren(config)
  const SESSION_COOKIE = config.secure ? '__Host-bs_sess' : 'bs_sess'
  const siteCss = readFileSync(join(ROOT, 'server', 'web', 'site.css'))
  const hosts = new Set([config.host])
  if (/^(127\.0\.0\.1|localhost)(:|$)/.test(config.host)) {
    const port = config.host.split(':')[1]
    hosts.add(`127.0.0.1${port ? ':' + port : ''}`).add(`localhost${port ? ':' + port : ''}`)
  }

  const loginIp = limiter({ max: 15, windowMs: 15 * 60_000 })
  const loginName = limiter({ max: 6, windowMs: 15 * 60_000 })
  const signupIp = limiter({ max: 8, windowMs: 60 * 60_000, lockMs: 60 * 60_000 })
  /* Signup attempts count when they start, not only when they fail. */
  const passwordTries = limiter({ max: 8, windowMs: 15 * 60_000 })

  /* ---------- small helpers ---------- */

  const clientIp = (req) => {
    if (config.trustProxy) {
      const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
      if (xf) return xf
    }
    return req.socket.remoteAddress || 'unknown'
  }

  const cookies = (req) =>
    Object.fromEntries(
      String(req.headers.cookie || '')
        .split(';')
        .map((p) => p.trim().split(/=(.*)/s))
        .filter((p) => p[0])
        .map((p) => [p[0], p[1] ?? '']),
    )

  const sessionCookie = (token, maxAge = 30 * 86400) =>
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${config.secure ? '; Secure' : ''}`

  function baseHeaders(res) {
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'same-origin')
    res.setHeader('x-frame-options', 'DENY')
    if (config.secure) res.setHeader('strict-transport-security', 'max-age=31536000; includeSubDomains')
  }

  function html(res, status, body, extra = {}) {
    res.writeHead(status, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': CSP,
      'content-length': Buffer.byteLength(body),
      ...extra,
    })
    res.end(body)
  }
  const json = (res, status, body, extra = {}) => {
    const text = JSON.stringify(body)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text), ...extra })
    res.end(text)
  }
  const redirect = (res, to, setCookie, status = 303) => {
    res.writeHead(status, { location: to, 'cache-control': 'no-store', ...(setCookie ? { 'set-cookie': setCookie } : {}) })
    res.end()
  }

  const readBody = (req, limit = 64 * 1024) =>
    new Promise((resolve, reject) => {
      const chunks = []
      let size = 0
      req.on('data', (c) => {
        size += c.length
        if (size > limit) {
          reject(Object.assign(new Error('too large'), { code: 'too_large' }))
          req.destroy()
          return
        }
        chunks.push(c)
      })
      req.on('end', () => resolve(Buffer.concat(chunks)))
      req.on('error', reject)
    })

  const readForm = async (req) => Object.fromEntries(new URLSearchParams((await readBody(req)).toString('utf8')))

  /* A change must come from this site's own pages. */
  function sameOrigin(req) {
    if (req.method === 'GET' || req.method === 'HEAD') return true
    const origin = req.headers.origin
    if (origin) {
      try {
        return hosts.has(new URL(origin).host)
      } catch {
        return false
      }
    }
    return req.headers['sec-fetch-site'] === 'same-origin'
  }

  /* ---------- plan checks (Fanvue billing) ---------- */

  const PLAN_TTL = 10 * 60_000
  const PLAN_GRACE = 24 * 3600_000

  function tierOf(user) {
    const planUuid = user.plan?.planUuid
    if (planUuid && config.tiers[planUuid]) return { id: planUuid, ...config.tiers[planUuid] }
    if (user.plan?.active) return { id: planUuid || 'plan', name: user.plan.planName || 'Subscriber', draftsPerDay: 0 }
    return { id: 'free', name: config.billingRequired ? 'No plan' : 'Free', draftsPerDay: config.freeDraftsPerDay }
  }

  async function entitlement(user) {
    if (!config.billingRequired) return { ok: true, tier: tierOf(user) }
    if (!config.appUuid) return { ok: true, tier: tierOf(user) } /* billing on, app id missing: do not lock everyone out */
    const fresh = user.plan && Date.now() - user.plan.checkedAt < PLAN_TTL
    if (!fresh) {
      try {
        const res = await children.call(user.id, `/api/internal/subscription?app=${encodeURIComponent(config.appUuid)}`, { internal: true })
        const inner = res.body
        if (res.status === 200 && inner?.status === 200 && inner.body) {
          const b = inner.body.data ?? inner.body
          user.plan = {
            active: Boolean(b.hasActiveSubscription),
            status: b.status ?? 'none',
            planUuid: b.planUuid ?? null,
            planName: b.planName ?? null,
            periodEnd: b.currentPeriodEnd ?? null,
            checkedAt: Date.now(),
            okAt: Date.now(),
          }
          store.save()
        } else if (res.status === 200 && inner && [401, 403, 404].includes(inner.status)) {
          user.plan = { active: false, status: 'none', planUuid: null, planName: null, periodEnd: null, checkedAt: Date.now(), okAt: Date.now() }
          store.save()
        }
        /* Any other answer: keep what we knew, and try again next time. */
      } catch {
        /* the process or Fanvue could not be reached: fall through to the grace rule */
      }
    }
    /* A plan read that is more than a day old, with Fanvue unreachable since, no longer counts. */
    const known = user.plan
    if (known?.active && Date.now() - known.okAt < PLAN_GRACE) return { ok: true, tier: tierOf(user) }
    return { ok: false, tier: tierOf(user) }
  }

  /* ---------- the creator's process ---------- */

  async function proxy(req, res, user, { body = null, pathOverride = null, onStatus = null } = {}) {
    let entry
    try {
      entry = await children.ensure(user.id)
    } catch (error) {
      const busy = error.code === 'busy'
      json(res, busy ? 503 : 502, { error: busy ? 'busy' : 'unavailable', message: busy ? 'The site is busy. Try again in a minute.' : 'Your console could not start. Try again.' })
      return
    }
    children.touch(user.id)
    const headers = { ...req.headers }
    delete headers.authorization
    for (const k of Object.keys(headers)) if (k.startsWith('x-forwarded') || k === 'forwarded' || k === 'x-real-ip') delete headers[k]
    const oauth = cookies(req).bs_oauth
    if (oauth) headers.cookie = `bs_oauth=${oauth}`
    else delete headers.cookie
    headers.host = `127.0.0.1:${entry.port}`
    if (headers.origin) headers.origin = `http://127.0.0.1:${entry.port}`
    delete headers['sec-fetch-site']
    if (body) {
      headers['content-length'] = String(body.length)
      delete headers['transfer-encoding']
    }
    await new Promise((done) => {
      const up = httpRequest(
        { host: '127.0.0.1', port: entry.port, method: req.method, path: pathOverride ?? req.url, headers, timeout: 130_000 },
        (upRes) => {
          onStatus?.(upRes.statusCode)
          res.writeHead(upRes.statusCode, upRes.headers)
          upRes.pipe(res)
          upRes.on('end', done)
          upRes.on('error', done)
        },
      )
      up.on('timeout', () => up.destroy(new Error('timeout')))
      up.on('error', () => {
        if (!res.headersSent) json(res, 502, { error: 'upstream', message: 'Your console did not answer. Try again.' })
        else res.end()
        done()
      })
      if (body) up.end(body)
      else req.pipe(up)
    })
  }

  async function status(user) {
    try {
      const r = await children.call(user.id, '/api/auth/status')
      return r.body || {}
    } catch {
      return {}
    }
  }

  /* ---------- static files that need no sign-in ---------- */

  function sendStatic(res, rel) {
    const file = resolve(DIST, `.${rel}`)
    if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile() || file.endsWith(`${sep}index.html`)) return false
    const data = readFileSync(file)
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'content-length': data.length,
      'cache-control': rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    })
    res.end(data)
    return true
  }

  function legal(name, title) {
    const file = join(config.legalDir, `${name}.md`)
    if (!existsSync(file)) return null
    const text = readFileSync(file, 'utf8')
      .replaceAll('{{COMPANY_NAME}}', config.company)
      .replaceAll('{{PRODUCT_NAME}}', config.productName)
      .replaceAll('{{SUPPORT_EMAIL}}', config.supportEmail)
      .replaceAll('{{SECURITY_EMAIL}}', config.securityEmail)
      .replaceAll('{{PUBLIC_URL}}', config.publicUrl)
      .replaceAll('{{EFFECTIVE_DATE}}', config.effectiveDate)
    return docPage(config, title, markdown(text))
  }

  /* ---------- webhooks from Fanvue ---------- */

  function verifySignature(raw, header) {
    let t = ''
    const macs = []
    let key = ''
    for (const part of String(header || '').split(',')) {
      const i = part.indexOf('=')
      if (i !== -1) key = part.slice(0, i).trim()
      const value = part.slice(i + 1).trim()
      if (key === 't') t = value
      else if (key === 'v0') macs.push(value)
    }
    if (!/^[0-9]+$/.test(t) || !macs.length) return false
    if (Math.abs(Math.floor(Date.now() / 1000) - Number(t)) > 300) return false
    const expected = createHmac('sha256', config.webhookSecret).update(`${t}.${raw.toString('utf8')}`).digest('hex')
    return macs.some((m) => m.length === expected.length && timingSafeEqual(Buffer.from(m), Buffer.from(expected)))
  }

  async function webhook(req, res) {
    if (!config.webhookSecret) return json(res, 503, { error: 'not_configured' })
    let raw
    try {
      raw = await readBody(req, 256 * 1024)
    } catch {
      return json(res, 413, { error: 'too_large' })
    }
    if (!verifySignature(raw, req.headers['x-fanvue-signature'])) return json(res, 401, { error: 'bad_signature' })
    let event = null
    try {
      event = JSON.parse(raw.toString('utf8'))
    } catch {
      return json(res, 400, { error: 'bad_json' })
    }
    if (event?.id && store.seenEvent(String(event.id))) return json(res, 200, { ok: true, duplicate: true })
    const type = String(event?.type ?? '')
    if (/^app\.(subscription|payment|refund|dispute)\./.test(type)) {
      const buyer = event?.data?.buyer?.uuid
      const user = buyer ? store.userByFanvue(buyer) : null
      if (user?.plan) {
        user.plan.checkedAt = 0 /* read the plan again on the next visit */
        store.save()
      }
    }
    json(res, 200, { ok: true })
  }

  /* ---------- accounts ---------- */

  async function startSignup(req, res) {
    const ip = clientIp(req)
    if (!config.signupsOpen) return html(res, 403, loginPage(config, { error: 'New sign-ups are closed.', signupsOpen: false }))
    if (!config.clientId || !config.clientSecret) {
      return html(res, 503, loginPage(config, { error: 'This site is not connected to Fanvue yet. The owner needs to set FANVUE_CLIENT_ID and FANVUE_CLIENT_SECRET.' }))
    }
    if (signupIp.blocked(ip)) return html(res, 429, loginPage(config, { error: 'Too many sign-up attempts. Try again in an hour.' }))
    signupIp.fail(ip)
    if (config.maxUsers && Object.keys(store.book.users).length >= config.maxUsers) {
      return html(res, 403, loginPage(config, { error: 'This site is full right now.', signupsOpen: false }))
    }
    if (store.count('pending') >= 200) return html(res, 503, loginPage(config, { error: 'Many people are signing up. Try again shortly.' }))
    const user = store.createUser()
    const token = store.createSession(user.id, 1)
    try {
      await children.ensure(user.id)
    } catch {
      store.removeUser(user.id)
      return html(res, 503, loginPage(config, { error: 'The site is busy. Try again in a minute.' }))
    }
    redirect(res, '/api/auth/start', sessionCookie(token, 86400), 302)
  }

  async function login(req, res) {
    const ip = clientIp(req)
    const form = await readForm(req)
    const name = String(form.username ?? '').trim().toLowerCase().slice(0, 64)
    const password = String(form.password ?? '').slice(0, 256)
    if (loginIp.blocked(ip) || loginName.blocked(name)) {
      return html(res, 429, loginPage(config, { error: 'Too many tries. Wait 15 minutes and try again.', signupsOpen: config.signupsOpen }))
    }
    const user = store.userByName(name)
    /* A check runs either way, so the time does not show whether the name exists. */
    const good = await checkPassword(password, user?.passHash ?? 'scrypt$32768$AAAAAAAAAAAAAAAAAAAAAA==$AAAA')
    if (!user || !good) {
      loginIp.fail(ip)
      loginName.fail(name)
      return html(res, 401, loginPage(config, { error: 'That username and password do not match.', signupsOpen: config.signupsOpen }))
    }
    loginName.clear(name)
    user.lastLogin = Date.now()
    const token = store.createSession(user.id)
    redirect(res, '/', sessionCookie(token))
  }

  async function chooseSlug(user, handle) {
    const base = sanitizeSlug(handle) || `creator-${user.id.slice(0, 6)}`
    const slug = store.claimSlug(base, user.id) ? base : (store.claimSlug(`${base}-${user.id.slice(0, 4)}`, user.id), `${base}-${user.id.slice(0, 4)}`)
    try {
      await children.call(user.id, '/api/links', { method: 'POST', body: { slug } })
    } catch {
      /* the page address can be set later in Settings */
    }
  }

  async function finish(req, res, user, token) {
    const st = await status(user)
    const profile = st.profile
    if (!st.connected || !profile?.uuid) {
      return html(res, 200, notConnectedPage(config, st.lastError || 'Fanvue did not confirm the sign-in.'))
    }
    const existing = store.userByFanvue(profile.uuid)
    const mode = existing && existing.id !== user.id ? 'reset' : 'new'
    if (req.method === 'GET') {
      return html(res, 200, finishPage(config, { mode, handle: profile.handle, username: mode === 'reset' ? existing.username : '' }))
    }
    if (passwordTries.blocked(clientIp(req))) return html(res, 429, finishPage(config, { mode, handle: profile.handle, username: existing?.username ?? '', error: 'Too many tries. Wait a few minutes.' }))
    const form = await readForm(req)
    const again = (error, username = '') => html(res, 400, finishPage(config, { mode, handle: profile.handle, username: mode === 'reset' ? existing.username : username, error }))
    const name = mode === 'reset' ? existing.username : String(form.username ?? '').trim().toLowerCase()
    const password = String(form.password ?? '')
    if (mode === 'new') {
      const problem = usernameProblem(name)
      if (problem) return again(problem, name)
      if (store.userByName(name)) return again('That username is taken.', name)
    }
    const problem = passwordProblem(password, name)
    if (problem) return again(problem, name)
    if (password !== String(form.password2 ?? '')) return again('The two passwords do not match.', name)
    const passHash = await hashPassword(password)

    if (mode === 'reset') {
      existing.passHash = passHash
      existing.handle = profile.handle ?? existing.handle
      existing.lastLogin = Date.now()
      store.dropSessionsOf(existing.id)
      store.dropSession(token)
      const fresh = store.createSession(existing.id)
      store.save()
      await children.remove(user.id)
      store.removeUser(user.id)
      return redirect(res, '/', sessionCookie(fresh))
    }

    user.username = name
    user.passHash = passHash
    user.fanvueUuid = profile.uuid
    user.handle = profile.handle ?? null
    user.status = 'active'
    user.lastLogin = Date.now()
    store.dropSession(token)
    const fresh = store.createSession(user.id)
    store.save()
    await chooseSlug(user, profile.handle)
    redirect(res, '/', sessionCookie(fresh))
  }

  function exportData(user) {
    const dir = children.userDir(user.id)
    const read = (name, sealed) => {
      try {
        const parsed = JSON.parse(readFileSync(join(dir, name), 'utf8'))
        return sealed && isSealed(parsed) ? unseal(parsed, children.sealKey(user.id)) : parsed
      } catch {
        return null
      }
    }
    const ai = read('.backstage-ai.json', true)
    const session = read('.fanvue-session.json', true)
    return {
      exportedAt: new Date().toISOString(),
      account: { username: user.username, fanvueHandle: user.handle, createdAt: new Date(user.createdAt).toISOString() },
      settings: read('.backstage-settings.json', false),
      savedFanvueData: read('.backstage-data.json', true),
      ai: ai ? { baseUrl: ai.baseUrl, model: ai.model, keySaved: Boolean(ai.apiKey) } : null,
      connectedFanvueAccounts: session?.accounts ? Object.values(session.accounts).map((a) => a.profile?.handle).filter(Boolean) : [],
    }
  }

  /* ---------- the request handler ---------- */

  async function handle(req, res) {
    baseHeaders(res)
    const url = new URL(req.url || '/', config.publicUrl)
    const path = url.pathname
    const get = req.method === 'GET' || req.method === 'HEAD'

    if (path === '/healthz') return json(res, 200, { ok: true, creators: children.size() })

    if (!hosts.has(String(req.headers.host || '').toLowerCase())) {
      return json(res, 421, { error: 'bad_host', message: `Open this site at ${config.publicUrl}.` })
    }
    if (path === '/webhooks/fanvue' && req.method === 'POST') return webhook(req, res)
    if (!sameOrigin(req)) return json(res, 403, { error: 'bad_origin', message: 'This change did not come from this site.' })

    /* ----- public ----- */
    if (get && path === '/web/site.css') {
      res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=3600' })
      return res.end(siteCss)
    }
    if (get && ['/privacy', '/terms', '/support', '/security'].includes(path)) {
      const titles = { '/privacy': 'Privacy Policy', '/terms': 'Terms of Service', '/support': 'Support', '/security': 'Security' }
      const page = legal(path.slice(1), titles[path])
      return page ? html(res, 200, page) : json(res, 404, { error: 'not_found' })
    }
    if (get && (path.startsWith('/assets/') || path === '/favicon.ico' || /\.(png|svg|webp|jpg|woff2|webmanifest)$/.test(path))) {
      if (sendStatic(res, path)) return
    }

    /* public link pages: any visitor, routed to the creator who owns the address */
    const link = path.match(/^\/l\/([a-z0-9-]+)(?:\/[a-zA-Z0-9]+)?$/)
    if (link && get) {
      if (!config.linkPages) return json(res, 404, { error: 'not_found' })
      const owner = store.book.slugs[link[1]]
      const ownerUser = owner ? store.book.users[owner] : null
      if (!ownerUser || ownerUser.status !== 'active') return json(res, 404, { error: 'not_found', message: 'No link page has that address.' })
      return proxy(req, res, ownerUser)
    }

    const token = cookies(req)[SESSION_COOKIE]

    if (req.method === 'POST' && path === '/web/login') return login(req, res)
    if (get && path === '/web/signup') return startSignup(req, res)
    if (req.method === 'POST' && path === '/web/logout') {
      store.dropSession(token)
      return redirect(res, '/', sessionCookie('', 0))
    }

    const user = store.sessionUser(token)

    /* ----- not signed in ----- */
    if (!user) {
      if (path.startsWith('/api/') || path === '/web/me' || path === '/web/export') return json(res, 401, { error: 'login_required', message: 'Sign in first.' })
      if (get) return html(res, 200, loginPage(config, { signupsOpen: config.signupsOpen }), token ? { 'set-cookie': sessionCookie('', 0) } : {})
      return json(res, 401, { error: 'login_required' })
    }

    if (path.startsWith('/api/internal')) return json(res, 404, { error: 'not_found' })

    /* ----- connected with Fanvue, no login chosen yet ----- */
    if (user.status === 'pending') {
      if (path === '/web/finish' && (get || req.method === 'POST')) return finish(req, res, user, token)
      if (path.startsWith('/api/auth/')) return proxy(req, res, user)
      if (get && !path.startsWith('/api/')) {
        const st = await status(user)
        if (st.connected && st.profile?.uuid) return redirect(res, '/web/finish')
        return html(res, 200, notConnectedPage(config, st.lastError))
      }
      return json(res, 401, { error: 'setup_incomplete', message: 'Finish setting up your login first.' })
    }

    /* ----- signed in ----- */
    if (get && path === '/web/me') {
      const e = await entitlement(user)
      return json(res, 200, { username: user.username, handle: user.handle, plan: e.tier.name, billing: config.billingRequired, account: '/account' })
    }
    if (get && path === '/account') return html(res, 200, accountPage(config, { user, plan: tierOf(user).name, notice: url.searchParams.get('ok') ? 'Saved.' : '' }))
    if (get && path === '/web/export') {
      const body = JSON.stringify(exportData(user), null, 2)
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="${config.productName.replace(/[^A-Za-z0-9]+/g, '-')}-data-${user.username}.json"`,
        'cache-control': 'no-store',
      })
      return res.end(body)
    }
    if (req.method === 'POST' && path === '/web/password') {
      const form = await readForm(req)
      const page = (error) => html(res, 400, accountPage(config, { user, plan: tierOf(user).name, error }))
      if (passwordTries.blocked(user.id)) return page('Too many tries. Wait a few minutes.')
      if (!(await checkPassword(String(form.current ?? ''), user.passHash))) {
        passwordTries.fail(user.id)
        return page('The current password is not right.')
      }
      const problem = passwordProblem(String(form.password ?? ''), user.username)
      if (problem) return page(problem)
      user.passHash = await hashPassword(String(form.password))
      store.dropSessionsOf(user.id, token)
      store.save()
      return redirect(res, '/account?ok=1')
    }
    if (req.method === 'POST' && path === '/web/logout-all') {
      store.dropSessionsOf(user.id)
      return redirect(res, '/', sessionCookie('', 0))
    }
    if (req.method === 'POST' && path === '/web/delete') {
      const form = await readForm(req)
      const page = (error) => html(res, 400, accountPage(config, { user, plan: tierOf(user).name, error }))
      if (passwordTries.blocked(user.id)) return page('Too many tries. Wait a few minutes.')
      if (String(form.confirm ?? '').trim() !== 'DELETE') return page('Type DELETE to confirm.')
      if (!(await checkPassword(String(form.password ?? ''), user.passHash))) {
        passwordTries.fail(user.id)
        return page('The password is not right.')
      }
      await children.remove(user.id)
      store.removeUser(user.id)
      return redirect(res, '/', sessionCookie('', 0))
    }

    /* the plan gate: the account, sign-out and the Fanvue reconnect stay open */
    const open = path.startsWith('/web/') || path === '/account' || path.startsWith('/api/auth/')
    let tier = tierOf(user)
    if (!open) {
      const e = await entitlement(user)
      tier = e.tier
      if (!e.ok) {
        if (path.startsWith('/api/')) return json(res, 402, { error: 'subscription_required', message: 'A plan is needed. Choose one on Fanvue.', url: config.appUrl })
        return html(res, 402, paywallPage(config, { checkoutUrl: config.appUrl }))
      }
    }

    if (get && !path.startsWith('/api/') && !path.startsWith('/l/')) {
      if (sendStatic(res, path)) return
      return proxy(req, res, user, { pathOverride: '/' })
    }

    /* the link-page address must be unique across the site */
    if (req.method === 'POST' && path === '/api/links') {
      let raw
      try {
        raw = await readBody(req, 20 * 1024)
      } catch {
        return json(res, 413, { error: 'too_large' })
      }
      let slug = ''
      try {
        slug = sanitizeSlug(JSON.parse(raw.toString('utf8') || '{}')?.slug)
      } catch {
        /* the creator's process answers a bad body */
      }
      if (slug.length >= 2) {
        const owner = store.book.slugs[slug]
        if (owner && owner !== user.id) return json(res, 409, { error: 'slug_taken', message: 'Someone else already uses that address. Pick another.' })
      }
      return proxy(req, res, user, { body: raw, onStatus: (s) => { if (s === 200 && slug.length >= 2) store.claimSlug(slug, user.id) } })
    }

    /* AI drafts: the plan can cap them per day */
    if (req.method === 'POST' && path === '/api/ai/draft') {
      const day = new Date().toISOString().slice(0, 10)
      if (user.usage?.day !== day) user.usage = { day, drafts: 0 }
      if (tier.draftsPerDay && user.usage.drafts >= tier.draftsPerDay) {
        return json(res, 429, { error: 'quota', message: `Your plan covers ${tier.draftsPerDay} AI drafts a day. The count restarts at midnight UTC.` })
      }
      return proxy(req, res, user, { onStatus: (s) => { if (s === 200) { user.usage.drafts += 1; store.save() } } })
    }

    return proxy(req, res, user)
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.log(`${req.method} ${String(req.url).split('?')[0]} failed:`, error?.message || error)
      if (res.headersSent) return res.end()
      json(res, error?.code === 'too_large' ? 413 : 500, { error: 'server_error', message: 'Something went wrong on the site.' })
    })
  })
  server.headersTimeout = 20_000
  server.requestTimeout = 0

  /* Sign-ups that never finished are removed after a day. */
  const housekeeping = setInterval(() => {
    store.sweep()
    for (const u of Object.values(store.book.users)) {
      if (u.status === 'pending' && Date.now() - u.createdAt > 86_400_000) {
        void children.remove(u.id).then(() => store.removeUser(u.id))
      }
    }
  }, 10 * 60_000)
  housekeeping.unref()

  return {
    config, store, children, server,
    listen: () => new Promise((r) => server.listen(config.port, config.bind, r)),
    async close() {
      clearInterval(housekeeping)
      await new Promise((r) => server.close(r))
      server.closeAllConnections?.()
      await children.stopAll()
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gateway = createGateway()
  gateway.listen().then(() => {
    const c = gateway.config
    console.log(`${c.productName} web edition on ${c.bind}:${c.port}  (public address ${c.publicUrl})`)
    console.log(`Fanvue redirect URI to register: ${c.publicUrl}/api/auth/callback`)
    console.log(c.clientId ? `Fanvue client ${c.clientId.slice(0, 6)}… ready.` : 'FANVUE_CLIENT_ID and FANVUE_CLIENT_SECRET are not set: sign-up is off.')
    console.log(c.billingRequired ? `Billing is ON (app ${c.appUuid || 'FANVUE_APP_UUID missing'}).` : 'Billing is OFF: every signed-in creator has access.')
    if (!c.secure) console.log('PUBLIC_URL is not https. Fanvue needs https for a public site.')
  })
  const stop = async () => {
    await gateway.close()
    process.exit(0)
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
}
