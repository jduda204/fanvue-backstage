/* Backstage API server.
   Runs the Fanvue OAuth 2.0 flow for an API-only app and keeps the tokens
   on this machine. The browser never sees the client secret or the tokens.

   Endpoints
     GET  /api/auth/status      what the UI shows: configured, connected, scopes
     GET  /api/auth/start       sends the browser to Fanvue to authorise
     GET  /api/auth/callback    exchanges the code for tokens
     POST /api/auth/disconnect  drops the tokens from memory
     GET  /api/me               one authenticated call, to test the connection
     GET  /api/chats            live chats, newest first
     GET  /api/chats/:uuid/messages  messages in one chat
     GET  /api/media            live vault media, with thumbnails
     GET  /api/vault/folders    vault folder names
     GET  /api/posts            posts, priced and free
     GET  /api/store            what the app saved from this account
     DELETE /api/store          drop the saved copy

   The data routes read only. Sending messages is not wired: a click in this
   console must not put words into a real creator's chats.

   The session (tokens, scope, name) is written to .fanvue-session.json in the
   project root, readable by this user only, and gitignored. A restart of this
   server loads it again, so you stay connected. A timer renews the access
   token before it runs out, so an idle app does not lose the connection. */

import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')

function loadEnv() {
  try {
    const text = readFileSync(join(ROOT, '.env'), 'utf8')
    for (const line of text.split('\n')) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (!match) continue
      let value = match[2]
      if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1)
      else value = value.replace(/\s+#.*$/, '') /* drop a trailing comment */
      if (!(match[1] in process.env)) process.env[match[1]] = value
    }
  } catch {
    /* no .env file: use the environment as it is */
  }
}
loadEnv()

/* Own variable name: a generic PORT is often set by other tools. */
const PORT = Number(process.env.API_PORT) || 5184
const APP_ORIGIN = (process.env.APP_ORIGIN || 'http://127.0.0.1:5183').replace(/\/$/, '')
const REDIRECT_URI = process.env.FANVUE_REDIRECT_URI || `${APP_ORIGIN}/api/auth/callback`
const CLIENT_ID = process.env.FANVUE_CLIENT_ID || ''
const CLIENT_SECRET = process.env.FANVUE_CLIENT_SECRET || ''
const API = 'https://api.fanvue.com'
const API_VERSION = '2025-06-26'
const AUTH = 'https://auth.fanvue.com'
const SETTINGS = `${APP_ORIGIN}/#settings`

/* Ask for the least this console needs. Every scope must also be enabled on
   the app in the Fanvue Developer Area, or Fanvue answers with invalid_scope. */
const SYSTEM_SCOPES = ['openid', 'offline_access', 'offline']
const SCOPES = (
  process.env.FANVUE_SCOPES ||
  'read:self read:creator read:chat write:chat read:fan read:media write:media read:post write:post read:insights'
)
  .split(/\s+/)
  .filter(Boolean)

const configured = Boolean(CLIENT_ID && CLIENT_SECRET)

/* state -> { verifier, at }. Kept for 10 minutes, in memory only. */
const pending = new Map()

/* The one connected account for this install. `generation` goes up on every
   connect and disconnect, so a slow refresh cannot bring back a session the
   user has already dropped. */
let session = null
let generation = 0
let refreshing = null

/* The last thing that went wrong, in words the Settings screen can show. */
let lastError = null

/* Where the session survives a restart. Outside the repo's tracked files,
   and removed on disconnect. */
const SESSION_FILE = join(ROOT, '.fanvue-session.json')

/* Everything the app reads from Fanvue is also written to this file, with the
   name and handle of the account it came from. The file is gitignored and an
   installer copy starts without it, so a fresh distribution has no data. */
const DATA_FILE = join(ROOT, '.backstage-data.json')
const DATA_NAME = '.backstage-data.json'
let collected = loadCollected()

function loadCollected() {
  try {
    const saved = JSON.parse(readFileSync(DATA_FILE, 'utf8'))
    if (saved?.accounts && typeof saved.accounts === 'object') return saved
  } catch {
    /* no file yet: a fresh install starts empty */
  }
  return { accounts: {} }
}

function saveCollected() {
  try {
    writeFileSync(DATA_FILE, JSON.stringify(collected, null, 2), { mode: 0o600 })
  } catch (error) {
    console.log('Could not save collected data:', String(error?.message || error))
  }
}

function clearCollected() {
  collected = { accounts: {} }
  try {
    rmSync(DATA_FILE, { force: true })
  } catch {
    /* nothing saved, nothing to remove */
  }
}

/* The account key is the handle Fanvue returned for this connection. Without
   a handle there is no account to file the data under, so nothing is kept. */
function accountKey() {
  const handle = session?.profile?.handle
  return handle ? handle.toLowerCase() : null
}

function collect(kind, payload, chatUuid) {
  const key = accountKey()
  if (!key) return
  const entry = collected.accounts[key] ?? { messages: {} }
  entry.account = {
    name: session.profile?.name ?? null,
    handle: session.profile?.handle ?? null,
    uuid: session.profile?.uuid ?? null,
  }
  entry.updatedAt = new Date().toISOString()
  if (chatUuid) {
    entry.messages = entry.messages ?? {}
    entry.messages[chatUuid] = { savedAt: entry.updatedAt, data: payload }
  } else {
    entry[kind] = payload
  }
  collected.accounts[key] = entry
  saveCollected()
}

/* One rule for every read route: keep the answer under the account it came
   from. Unknown routes are not stored. */
function collectRead(path, body) {
  const messages = path.match(/^\/v1\/chats\/([^/?]+)\/messages/)
  if (messages) {
    collect('messages', body, decodeURIComponent(messages[1]))
    return
  }
  if (path.startsWith('/v1/chats')) return collect('chats', body)
  if (path.startsWith('/v1/media')) return collect('media', body)
  if (path.startsWith('/v1/vault/folders')) return collect('folders', body)
  if (path.startsWith('/v1/posts')) return collect('posts', body)
}

function storeSummary() {
  const counts = (entry) => ({
    chats: entry.chats?.data?.length ?? 0,
    messages: entry.messages ? Object.keys(entry.messages).length : 0,
    media: entry.media?.data?.length ?? 0,
    posts: entry.posts?.data?.length ?? 0,
    folders: Array.isArray(entry.folders?.data) ? entry.folders.data.length : 0,
  })
  const accounts = Object.values(collected.accounts).map((entry) => ({
    name: entry.account?.name ?? null,
    handle: entry.account?.handle ?? null,
    updatedAt: entry.updatedAt ?? null,
    counts: counts(entry),
  }))
  const key = accountKey()
  const current = key ? accounts.find((a) => a.handle?.toLowerCase() === key) ?? null : null
  return {
    file: DATA_NAME,
    exists: existsSync(DATA_FILE),
    connectedAccount: session?.profile ?? null,
    current,
    accounts,
  }
}

const base64url = (buf) =>
  buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')

function basicAuth() {
  return `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`
}

function json(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
  })
  res.end(text)
}

function redirect(res, location, cookie) {
  const headers = { location, 'cache-control': 'no-store' }
  if (cookie) headers['set-cookie'] = cookie
  res.writeHead(302, headers)
  res.end()
}

function parseCookies(header = '') {
  const out = {}
  for (const part of header.split(';')) {
    const split = part.indexOf('=')
    if (split < 0) continue
    const key = part.slice(0, split).trim()
    if (!key) continue
    const raw = part.slice(split + 1).trim()
    try {
      out[key] = decodeURIComponent(raw)
    } catch {
      out[key] = raw /* a broken escape must not break the callback */
    }
  }
  return out
}

function stateCookie(state) {
  const secure = REDIRECT_URI.startsWith('https:') ? '; Secure' : ''
  return `bs_oauth=${state}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=600${secure}`
}

const CLEAR_COOKIE = 'bs_oauth=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0'

async function tokenRequest(body) {
  const res = await fetch(`${AUTH}/oauth2/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: basicAuth(),
    },
    body: new URLSearchParams(body),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

function storeTokens(data, previous = null) {
  session = {
    access: data.access_token,
    refresh: data.refresh_token ?? previous?.refresh ?? null,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    /* A refresh answer may leave the scope out. Keep what we were granted. */
    scope: typeof data.scope === 'string' && data.scope ? data.scope : (previous?.scope ?? ''),
    profile: previous?.profile ?? null,
  }
  saveSession()
}

/* A saved session is useless without a refresh token: an access token on its
   own dies in an hour. */
function saveSession() {
  if (!session?.refresh) return
  try {
    writeFileSync(
      SESSION_FILE,
      JSON.stringify(
        {
          access: session.access,
          refresh: session.refresh,
          expiresAt: session.expiresAt,
          scope: session.scope,
          profile: session.profile,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    )
  } catch (error) {
    console.log('Could not save the session:', String(error?.message || error))
  }
}

function clearSessionFile() {
  try {
    rmSync(SESSION_FILE, { force: true })
  } catch {
    /* nothing saved, nothing to remove */
  }
}

function loadSession() {
  try {
    const saved = JSON.parse(readFileSync(SESSION_FILE, 'utf8'))
    if (!saved?.refresh) return null
    return {
      access: saved.access ?? null,
      refresh: saved.refresh,
      expiresAt: Number(saved.expiresAt) || 0,
      scope: typeof saved.scope === 'string' ? saved.scope : '',
      profile: saved.profile ?? null,
    }
  } catch {
    return null
  }
}

function dropSession(message) {
  lastError = message
  session = null
  generation += 1
  clearSessionFile()
}

/* One refresh at a time: a second worker with the same refresh token breaks
   the chain, and Fanvue then drops every token from this authorisation. */
async function refreshTokens() {
  if (!session?.refresh) throw new Error('not_connected')
  if (refreshing) return refreshing

  const startedAt = generation
  const current = session
  refreshing = (async () => {
    const { ok, data } = await tokenRequest({
      grant_type: 'refresh_token',
      refresh_token: current.refresh,
    })
    if (startedAt !== generation) throw new Error('not_connected')

    if (!ok) {
      if (data.error === 'invalid_grant') {
        dropSession('The Fanvue session ended. Connect again.')
      } else {
        lastError = data.error_description || data.error || 'Fanvue did not refresh the token.'
      }
      throw new Error(lastError)
    }

    storeTokens(data, current)
    lastError = null
    return session
  })()

  try {
    return await refreshing
  } finally {
    refreshing = null
  }
}

async function ensureAccessToken() {
  if (!session) throw new Error('not_connected')

  if (session.expiresAt - Date.now() < 5 * 60_000) {
    /* Without offline access there is no refresh token. Use the token until
       it truly expires, then ask for a new sign-in. */
    if (!session.refresh) {
      if (Date.now() >= session.expiresAt) {
        dropSession('The Fanvue session ended. Connect again.')
        throw new Error('not_connected')
      }
      return session.access
    }
    await refreshTokens()
  }
  return session.access
}

function apiRequest(path, token) {
  return fetch(`${API}${path}`, {
    headers: { authorization: `Bearer ${token}`, 'X-Fanvue-API-Version': API_VERSION },
  })
}

async function apiGet(path) {
  let res = await apiRequest(path, await ensureAccessToken())

  if (res.status === 401 && session?.refresh) {
    await refreshTokens()
    if (!session) throw new Error('not_connected')
    res = await apiRequest(path, session.access)
  }

  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

/* Readable words for a failed Fanvue call. The UI shows `message` and, for a
   missing scope, the scope it needs. */
function readableApiError(status, body, scope) {
  if (status === 401) {
    return {
      error: 'not_authorised',
      message: 'Fanvue did not accept the token. Connect again in Settings.',
    }
  }
  if (status === 403) {
    if (body?.error === 'age_verification_required') {
      return {
        error: 'age_verification_required',
        message: 'Fanvue needs age verification before it shows media.',
        url: body.ageVerificationUrl || null,
      }
    }
    return {
      error: 'missing_scope',
      scope,
      message: `Fanvue refused this call. It needs the ${scope} scope, and Fanvue must allow that scope on the app.`,
    }
  }
  if (status === 429) {
    return { error: 'rate_limited', message: 'Fanvue is limiting calls right now. Wait a moment and try again.' }
  }
  if (status >= 500) {
    return { error: 'upstream', message: 'Fanvue did not answer. Try again in a moment.' }
  }
  return {
    error: body?.error || 'request_failed',
    message: body?.message || body?.error_description || `Fanvue answered with status ${status}.`,
  }
}

const PASS_THROUGH = new Set([
  'cursor',
  'size',
  'filter',
  'search',
  'sortBy',
  'sortDirection',
  'mediaType',
  'folderName',
  'status',
  'variants',
  'usage',
  'name',
  'includeUnpublished',
  'limit',
  'sentBefore',
  'receivedBefore',
])

function passQuery(url, keys) {
  const out = new URLSearchParams()
  for (const key of keys) {
    const value = url.searchParams.get(key)
    if (value !== null && PASS_THROUGH.has(key)) out.set(key, value)
  }
  const text = out.toString()
  return text ? `?${text}` : ''
}

/* One read route: no session means a clear 401, and a Fanvue failure keeps
   its status but arrives with a sentence a person can act on. */
async function sendRead(res, path, scope) {
  if (!session) {
    json(res, 401, { error: 'not_connected', message: 'Connect Fanvue in Settings first.' })
    return
  }
  const { status, body } = await apiGet(path)
  if (status !== 200) {
    json(res, status, readableApiError(status, body, scope))
    return
  }
  collectRead(path, body)
  json(res, 200, body)
}

async function fetchProfile() {
  try {
    const { status, body } = await apiGet('/v1/users/me')
    if (status !== 200 || !body) return null
    const data = body.data ?? body
    const user = data.user ?? data
    return {
      uuid: user.uuid ?? user.id ?? null,
      name: user.displayName ?? user.name ?? user.username ?? null,
      handle: user.username ?? user.handle ?? null,
    }
  } catch {
    return null
  }
}

function statusBody() {
  return {
    appType: 'api_only',
    configured,
    connected: Boolean(session?.access),
    redirectUri: REDIRECT_URI,
    requested: SCOPES,
    scopes: session?.scope ? session.scope.split(/\s+/).filter(Boolean) : [],
    expiresInSeconds: session ? Math.max(0, Math.round((session.expiresAt - Date.now()) / 1000)) : 0,
    profile: session?.profile ?? null,
    lastError,
  }
}

/* The installed app runs without Vite: this server also sends the files in
   dist/. Dev mode keeps using Vite on this same port. */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

function sendFile(res, file) {
  try {
    const body = readFileSync(file)
    res.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': body.length,
      'cache-control': file.includes(`${sep}assets${sep}`)
        ? 'public, max-age=31536000, immutable'
        : 'no-store',
    })
    res.end(body)
    return true
  } catch {
    return false
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', APP_ORIGIN)
  const path = url.pathname

  try {
    /* A page on another site must not post here, even on this machine. */
    if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'cross-site') {
      json(res, 403, { error: 'bad_origin' })
      return
    }

    if (path === '/api/auth/status' && req.method === 'GET') {
      json(res, 200, statusBody())
      return
    }

    if (path === '/api/auth/start' && req.method === 'GET') {
      if (!configured) {
        json(res, 400, {
          error: 'not_configured',
          detail: 'Set FANVUE_CLIENT_ID and FANVUE_CLIENT_SECRET in .env, then restart the API server.',
        })
        return
      }
      const verifier = base64url(randomBytes(32))
      const challenge = base64url(createHash('sha256').update(verifier).digest())
      const state = randomBytes(32).toString('hex')

      for (const [key, value] of pending) {
        if (Date.now() - value.at > 10 * 60_000) pending.delete(key)
      }
      pending.set(state, { verifier, at: Date.now() })
      lastError = null

      const auth = new URL(`${AUTH}/oauth2/auth`)
      auth.searchParams.set('client_id', CLIENT_ID)
      auth.searchParams.set('redirect_uri', REDIRECT_URI)
      auth.searchParams.set('response_type', 'code')
      auth.searchParams.set('scope', [...SYSTEM_SCOPES, ...SCOPES].join(' '))
      auth.searchParams.set('state', state)
      auth.searchParams.set('code_challenge', challenge)
      auth.searchParams.set('code_challenge_method', 'S256')

      redirect(res, auth.toString(), stateCookie(state))
      return
    }

    if (path === '/api/auth/callback' && req.method === 'GET') {
      const state = url.searchParams.get('state')
      const saved = state ? pending.get(state) : null
      if (state) pending.delete(state)
      const cookieState = parseCookies(req.headers.cookie).bs_oauth

      /* Always end on Settings, with a reason. A JSON page here would leave
         the person looking at an error they cannot act on. */
      const fail = (message) => {
        lastError = message
        redirect(res, SETTINGS, CLEAR_COOKIE)
      }

      const denied = url.searchParams.get('error')
      if (denied) {
        fail(
          url.searchParams.get('error_description') ||
            (denied === 'access_denied'
              ? 'You did not approve the Fanvue sign-in.'
              : `Fanvue refused the sign-in: ${denied}`),
        )
        return
      }

      if (!url.searchParams.get('code') || !state || !saved || cookieState !== state) {
        fail('The sign-in link is out of date. Start the connection again.')
        return
      }

      const { ok, data } = await tokenRequest({
        grant_type: 'authorization_code',
        code: url.searchParams.get('code'),
        redirect_uri: REDIRECT_URI,
        code_verifier: saved.verifier,
      })
      if (!ok) {
        fail(
          data.error === 'invalid_scope'
            ? 'A scope in the list is not enabled on the Fanvue app.'
            : data.error_description || data.error || 'Fanvue did not exchange the code.',
        )
        return
      }

      generation += 1
      storeTokens(data)
      lastError = null
      session.profile = await fetchProfile()
      saveSession() /* again: the name is in the saved file now */
      redirect(res, SETTINGS, CLEAR_COOKIE)
      return
    }

    if (path === '/api/auth/disconnect' && req.method === 'POST') {
      generation += 1
      session = null
      pending.clear()
      lastError = null
      clearSessionFile()
      /* The saved copy belongs to the account that is now gone. */
      clearCollected()
      res.writeHead(204, { 'cache-control': 'no-store' })
      res.end()
      return
    }

    if (path === '/api/me' && req.method === 'GET') {
      if (!session) {
        json(res, 401, { error: 'not_connected' })
        return
      }
      const { status, body } = await apiGet('/v1/users/me')
      /* A profile saved before the ID was kept gets it now. */
      if (status === 200 && body) {
        const data = body.data ?? body
        const user = data.user ?? data
        session.profile = {
          uuid: user.uuid ?? user.id ?? session.profile?.uuid ?? null,
          name: user.displayName ?? user.name ?? user.username ?? session.profile?.name ?? null,
          handle: user.username ?? user.handle ?? session.profile?.handle ?? null,
        }
        saveSession()
      }
      json(res, status, body ?? { error: 'empty_response' })
      return
    }

    if (path === '/api/chats' && req.method === 'GET') {
      const query = passQuery(url, ['cursor', 'size', 'filter', 'search', 'sortBy', 'sortDirection'])
      await sendRead(res, `/v1/chats${query}`, 'read:chat')
      return
    }

    const messages = path.match(/^\/api\/chats\/([^/]+)\/messages$/)
    if (messages && req.method === 'GET') {
      const chat = encodeURIComponent(decodeURIComponent(messages[1]))
      /* markAsRead is not passed on: this server must not change a real chat. */
      const query = passQuery(url, ['limit', 'sentBefore', 'receivedBefore'])
      const extra = query ? `${query}&markAsRead=false` : '?markAsRead=false'
      await sendRead(res, `/v1/chats/${chat}/messages${extra}`, 'read:chat')
      return
    }

    if (path === '/api/media' && req.method === 'GET') {
      const query = passQuery(url, [
        'cursor',
        'size',
        'mediaType',
        'folderName',
        'status',
        'variants',
        'usage',
        'name',
      ])
      await sendRead(res, `/v1/media${query}`, 'read:media')
      return
    }

    if (path === '/api/vault/folders' && req.method === 'GET') {
      await sendRead(res, '/v1/vault/folders', 'read:media')
      return
    }

    if (path === '/api/posts' && req.method === 'GET') {
      const query = passQuery(url, ['cursor', 'size', 'includeUnpublished'])
      await sendRead(res, `/v1/posts${query}`, 'read:post')
      return
    }

    if (path === '/api/store' && req.method === 'GET') {
      json(res, 200, storeSummary())
      return
    }

    if (path === '/api/store' && req.method === 'DELETE') {
      clearCollected()
      json(res, 200, storeSummary())
      return
    }

    /* Everything that is not an API call is a file of the built app. */
    if (req.method === 'GET' && !path.startsWith('/api/')) {
      const wanted = resolve(DIST, `.${path === '/' ? '/index.html' : path}`)
      if (wanted.startsWith(DIST + sep) && existsSync(wanted) && statSync(wanted).isFile()) {
        if (sendFile(res, wanted)) return
      }
      /* The app uses a hash router, so any other path opens it too. */
      if (sendFile(res, join(DIST, 'index.html'))) return
    }

    json(res, 404, { error: 'not_found' })
  } catch (error) {
    const message = String(error?.message || error)
    json(res, message === 'not_connected' ? 401 : 502, { error: message })
  }
})

/* Renew 10 minutes before the hour ends. Without this, an idle app lets the
   access token die, and the next call has to wait for a refresh. */
const KEEP_ALIVE_MS = 5 * 60_000
let keepAlive = null

async function keepSessionAlive() {
  if (!session?.refresh || refreshing) return
  if (session.expiresAt - Date.now() > 10 * 60_000) return
  try {
    await refreshTokens()
  } catch (error) {
    /* refreshTokens() already dropped the session on invalid_grant */
    console.log('Token renewal failed:', String(error?.message || error))
  }
}

server.listen(PORT, '127.0.0.1', () => {
  session = loadSession()
  if (session) {
    console.log(
      `Saved session loaded for ${session.profile?.handle ? `@${session.profile.handle}` : 'the connected account'}.`,
    )
    keepAlive = setInterval(keepSessionAlive, KEEP_ALIVE_MS)
    void keepSessionAlive() /* renew at once if it is nearly out */
    if (!session.profile?.uuid) {
      void fetchProfile().then((profile) => {
        if (profile && session) {
          session.profile = profile
          saveSession()
        }
      })
    }
  }
  console.log(`Fanvue API server on http://127.0.0.1:${PORT}`)
  console.log(`Redirect URI: ${REDIRECT_URI}`)
  console.log(
    configured
      ? `Client ${CLIENT_ID.slice(0, 6)}… ready. Scopes: ${SCOPES.join(' ')}`
      : 'No credentials yet. Put FANVUE_CLIENT_ID and FANVUE_CLIENT_SECRET in .env.',
  )
})
