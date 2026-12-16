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
     GET  /api/accounts         every connected account, seat 1 first
     POST /api/accounts/active  switch the seat every screen reads
     POST /api/accounts/remove  drop one account and its saved copy
     GET  /api/store            what the app saved from this account
     DELETE /api/store          drop the saved copy
     POST /api/store/location   pick the folder that holds the data file
     POST /api/sync             copy the account into the file now
     POST /api/sync/settings    timed sync on or off, and the minutes
     GET  /api/links            the link page: address, links and clicks
     POST /api/links            save the page name, bio and address
     POST /api/links/items      save the list of links
     GET  /api/tracking-links   Fanvue tracking links, read only
     GET  /api/ai/config        the AI address and model; never the key
     POST /api/ai/config        save the AI address, model and key
     GET  /api/ai/models        the models that address offers
     POST /api/ai/test          one short call, to check the connection
     POST /api/ai/draft         write a draft reply for one chat
     GET  /l/:slug              the public link page
     GET  /l/:slug/:id          count a click, then send the fan on

   The data routes read only. Sending messages is not wired: a click in this
   console must not put words into a real creator's chats. A draft is text for
   the creator to copy, edit and send on Fanvue.

   The session (tokens, scope, name) is written to .fanvue-session.json in the
   project root, readable by this user only, and gitignored. A restart of this
   server loads it again, so you stay connected. A timer renews the access
   token before it runs out, so an idle app does not lose the connection. */

import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isSealed, seal, unseal } from './seal.mjs'
import { AiError, buildPrompt, complete, listModels, localAiAllowed, nextConfig, publicConfig, readDraft } from './ai.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')

/* Web mode: this process serves one creator behind the web gateway
   (server/web.mjs). Their files live in their own folder, the tokens are
   encrypted at rest, and the routes that reach the host machine are shut. */
const WEB = process.env.BACKSTAGE_WEB === '1'
const DATA_ROOT = process.env.BACKSTAGE_DATA_DIR ? resolve(process.env.BACKSTAGE_DATA_DIR) : ROOT
const SEAL_KEY = process.env.BACKSTAGE_SEAL_KEY || ''
const INTERNAL_TOKEN = process.env.BACKSTAGE_INTERNAL_TOKEN || ''
if (WEB && !SEAL_KEY) {
  console.log('Web mode needs BACKSTAGE_SEAL_KEY.')
  process.exit(1)
}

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
const API = process.env.FANVUE_API_BASE || 'https://api.fanvue.com'
const API_VERSION = '2025-06-26'
const AUTH = process.env.FANVUE_AUTH_BASE || 'https://auth.fanvue.com'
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

/* Writing to Fanvue is a separate, opt-in step. Nothing asks for these unless
   the creator presses "Allow sending and posting" in Settings, and nothing
   uses them except a button the creator presses for one message or one post. */
const WRITE_SCOPES = ['write:chat', 'write:post']

const configured = Boolean(CLIENT_ID && CLIENT_SECRET)

/* A call to Fanvue that never answers must not hold a screen or a sync. */
const FANVUE_TIMEOUT_MS = 30_000

/* The names this server answers to. It binds to this machine only, but a web
   page can point its own domain name at 127.0.0.1, and a tunnel can forward
   the public internet here. Neither sends one of these names as the Host, so
   neither reaches the data. Only the public link page stays open to them. */
const APP_URL = new URL(APP_ORIGIN)
const LOCAL_HOSTS = new Set(
  [APP_URL.host, APP_URL.port, String(PORT)].flatMap((entry) => {
    if (entry === APP_URL.host) return [entry]
    return entry ? [`127.0.0.1:${entry}`, `localhost:${entry}`] : []
  }),
)

/* state -> { verifier, at }. Kept for 10 minutes, in memory only. */
const pending = new Map()

/* Every connected account, keyed by its handle. `activeKey` is the seat the
   console reads: every screen and the data file follow it. A seat is one
   object for as long as it is connected, so a slow call can tell whether the
   account it started for is still here. */
const sessions = new Map()
let activeKey = null
let primaryKey = null /* seat 1: the account that connected first */
let session = null /* the active seat, under the name the rest of this file uses */
/* seat -> its token refresh in flight */
const refreshing = new Map()

/* The last thing that went wrong, in words the Settings screen can show. */
let lastError = null

/* Where the session survives a restart. Outside the repo's tracked files,
   and removed on disconnect. */
const SESSION_FILE = join(DATA_ROOT, '.fanvue-session.json')

/* The AI address, model and key. Its own file, so the key sits apart from the
   settings, readable by this user only, gitignored and never sent out. */
const AI_FILE = join(DATA_ROOT, '.backstage-ai.json')

function loadAi() {
  try {
    const saved = readJson(AI_FILE)
    return {
      baseUrl: typeof saved?.baseUrl === 'string' ? saved.baseUrl : '',
      model: typeof saved?.model === 'string' ? saved.model : '',
      apiKey: typeof saved?.apiKey === 'string' ? saved.apiKey : '',
    }
  } catch {
    setAside(AI_FILE)
    return { baseUrl: '', model: '', apiKey: '' }
  }
}

/* The app's own settings: the data folder picked in Settings, and the sync
   timer. Gitignored, and not copied by the installer. */
const SETTINGS_FILE = join(DATA_ROOT, '.backstage-settings.json')
const DATA_NAME = '.backstage-data.json'
let settings = loadSettings()

/* The link page: one page that holds every link the creator shares. Clicks
   are counted here, not on Fanvue. */
function emptyLinks() {
  return { slug: '', title: '', bio: '', views: 0, clicks: {}, items: [] }
}

function sanitizeSlug(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

/* Write beside the file, then swap. A crash or a full disk part way through
   leaves the old file whole. */
function writeJson(file, value, sealed = false) {
  const text = sealed && SEAL_KEY ? seal(value, SEAL_KEY) : JSON.stringify(value, null, 2)
  const temp = `${file}.tmp`
  try {
    writeFileSync(temp, text, { mode: 0o600 })
    renameSync(temp, file)
  } catch {
    /* Windows can refuse the swap while a scanner holds the file open. */
    rmSync(temp, { force: true })
    writeFileSync(file, text, { mode: 0o600 })
  }
}

/* Reads a file written by writeJson. A sealed file needs the key. */
function readJson(file) {
  const parsed = JSON.parse(readFileSync(file, 'utf8'))
  if (isSealed(parsed)) return unseal(parsed, SEAL_KEY)
  return parsed
}

/* A file that is there but cannot be read is set aside, never written over. */
function setAside(file) {
  if (!existsSync(file)) return
  const kept = `${file}.unreadable-${Date.now()}`
  try {
    renameSync(file, kept)
    console.log(`Could not read ${file}. It is kept as ${kept}.`)
  } catch (error) {
    console.log(`Could not set ${file} aside:`, String(error?.message || error))
  }
}

function loadSettings() {
  const base = { dataDir: null, sync: { auto: false, minutes: 30 }, links: emptyLinks(), sent: [] }
  try {
    const saved = JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'))
    const links = saved?.links ?? {}
    return {
      sent: Array.isArray(saved?.sent) ? saved.sent.filter((e) => e && Number(e.at) > 0).slice(-500) : [],
      dataDir: typeof saved?.dataDir === 'string' && saved.dataDir.trim() ? saved.dataDir : null,
      sync: {
        auto: Boolean(saved?.sync?.auto),
        minutes: Number(saved?.sync?.minutes) > 0 ? Math.min(1440, Number(saved.sync.minutes)) : 30,
      },
      links: {
        slug: sanitizeSlug(links.slug),
        title: typeof links.title === 'string' ? links.title.slice(0, 80) : '',
        bio: typeof links.bio === 'string' ? links.bio.slice(0, 300) : '',
        views: Number(links.views) >= 0 ? Number(links.views) : 0,
        clicks: links.clicks && typeof links.clicks === 'object' ? links.clicks : {},
        items: Array.isArray(links.items)
          ? links.items
              .filter((item) => item && typeof item.url === 'string')
              .slice(0, 25)
              .map((item) => ({
                id: String(item.id ?? ''),
                label: String(item.label ?? '').slice(0, 80),
                url: String(item.url),
                on: item.on !== false,
                clicks: Number(item.clicks) || 0,
                lastClickAt: item.lastClickAt ?? null,
              }))
          : [],
      },
    }
  } catch {
    setAside(SETTINGS_FILE)
    return base
  }
}

function saveSettings() {
  try {
    writeJson(SETTINGS_FILE, settings)
  } catch (error) {
    console.log('Could not save settings:', String(error?.message || error))
  }
}

/* ---------- the link page ---------- */

/* The address of the page: the one the creator typed, or the handle. */
function linkSlug() {
  return settings.links.slug || sanitizeSlug(session?.profile?.handle ?? '')
}

function linkUrl() {
  const slug = linkSlug()
  return slug ? `${APP_ORIGIN}/l/${slug}` : null
}

/* Clicks for the last seven days, oldest first. */
function linkDays() {
  const out = []
  for (let back = 6; back >= 0; back -= 1) {
    const at = new Date()
    at.setDate(at.getDate() - back)
    const day = at.toISOString().slice(0, 10)
    out.push({ day, clicks: Number(settings.links.clicks[day]) || 0 })
  }
  return out
}

function linksBody() {
  const items = settings.links.items
  return {
    page: {
      slug: linkSlug(),
      handle: session?.profile?.handle ?? null,
      title: settings.links.title || session?.profile?.name || '',
      bio: settings.links.bio,
      url: linkUrl(),
    },
    items,
    views: settings.links.views,
    days: linkDays(),
    clicks: items.reduce((n, item) => n + item.clicks, 0),
  }
}

function countClick(itemId) {
  const day = new Date().toISOString().slice(0, 10)
  settings.links.clicks[day] = (Number(settings.links.clicks[day]) || 0) + 1
  /* Keep the daily counts for a year, so the file stays small. */
  const days = Object.keys(settings.links.clicks).sort()
  for (const old of days.slice(0, Math.max(0, days.length - 370))) delete settings.links.clicks[old]

  const item = settings.links.items.find((entry) => entry.id === itemId)
  if (item) {
    item.clicks += 1
    item.lastClickAt = new Date().toISOString()
  }
  saveSettings()
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  )
}

function linkPageHtml() {
  const slug = linkSlug()
  const title = settings.links.title || session?.profile?.name || 'Links'
  const items = settings.links.items.filter((item) => item.on)
  const rows = items.length
    ? items
        .map(
          (item) =>
            `<a class="link" href="/l/${escapeHtml(slug)}/${escapeHtml(item.id)}">${escapeHtml(item.label || item.url)}</a>`,
        )
        .join('\n')
    : '<p class="none">No link is on this page yet.</p>'
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 32px 18px;
    background: radial-gradient(120% 90% at 50% 0%, #2a1f26 0%, #141013 55%, #0d0b0d 100%);
    color: #f4eef0; font: 16px/1.5 ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif; }
  main { width: 100%; max-width: 420px; }
  .card { background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.09); border-radius: 18px; padding: 26px 20px; }
  h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: -.01em; }
  .bio { margin: 0 0 22px; color: #c9bcc2; font-size: 14px; white-space: pre-wrap; }
  .link { display: block; padding: 13px 16px; margin-bottom: 10px; border-radius: 12px; text-decoration: none;
    color: #1b1116; background: linear-gradient(180deg, #f6dfe6, #ecc9d5); font-weight: 600;
    border: 1px solid rgba(0,0,0,.08); transition: transform .12s ease, filter .12s ease; }
  .link:hover { transform: translateY(-1px); filter: brightness(1.04); }
  .none { color: #9a8e94; font-size: 14px; }
  footer { margin-top: 18px; text-align: center; color: #7e7177; font-size: 11.5px; letter-spacing: .08em; text-transform: uppercase; }
</style></head>
<body><main><div class="card">
<h1>${escapeHtml(title)}</h1>
${settings.links.bio ? `<p class="bio">${escapeHtml(settings.links.bio)}</p>` : ''}
${rows}
</div><footer>Backstage link page</footer></main></body></html>`
}

/* The folder picked in Settings, or the app folder until one is picked. One
   folder holds the data of every account this install has. */
function dataFile() {
  return settings.dataDir ? join(settings.dataDir, DATA_NAME) : join(DATA_ROOT, DATA_NAME)
}

/* Everything the app reads from Fanvue is also written to this file, with the
   name and handle of the account it came from. The file is gitignored and an
   installer copy starts without it, so a fresh distribution has no data. */
let collected = loadCollected()

/* What the last sync did, for the Settings screen. */
const syncState = { syncing: false, lastSync: null, lastError: null, counts: null }

function loadCollected() {
  try {
    const saved = readJson(dataFile())
    if (saved?.accounts && typeof saved.accounts === 'object') return saved
  } catch {
    /* no file yet: a fresh install starts empty */
    setAside(dataFile())
  }
  return { accounts: {} }
}

function saveCollected() {
  try {
    writeJson(dataFile(), collected, true)
    return true
  } catch (error) {
    console.log('Could not save collected data:', String(error?.message || error))
    return false
  }
}

/* One account, or all of them. The file goes when no account is left. */
function clearCollected(key = null) {
  if (key) {
    delete collected.accounts[key]
    if (Object.keys(collected.accounts).length) {
      saveCollected()
      return
    }
  } else {
    collected = { accounts: {} }
  }
  try {
    rmSync(dataFile(), { force: true })
  } catch {
    /* nothing saved, nothing to remove */
  }
}

/* The account key is the handle Fanvue returned for this connection. Without
   a handle there is no account to file the data under, so nothing is kept. */
function accountKey() {
  return accountKeyOf(session)
}

function accountKeyOf(seat) {
  const profile = seat?.profile
  return profile?.handle ? profile.handle.toLowerCase() : profile?.uuid ?? null
}

function collect(seat, kind, payload, chatUuid) {
  /* An account removed while its read was on the way leaves nothing behind. */
  if (!isConnected(seat)) return
  const key = accountKeyOf(seat)
  if (!key) return
  const entry = collected.accounts[key] ?? { messages: {} }
  entry.account = {
    name: seat.profile?.name ?? null,
    handle: seat.profile?.handle ?? null,
    uuid: seat.profile?.uuid ?? null,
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

/* A search, a filter or a later page holds only part of a list. Storing it
   would replace the saved list with that part. */
const PARTIAL_READ = [
  'cursor',
  'filter',
  'search',
  'name',
  'mediaType',
  'folderName',
  'usage',
  'startDate',
  'endDate',
  'sentBefore',
  'receivedBefore',
]

/* One rule for every read route: keep the answer under the account it came
   from. Unknown routes are not stored. */
function collectRead(seat, path, body) {
  const url = new URL(path, API)
  if (PARTIAL_READ.some((key) => url.searchParams.has(key))) return
  const route = url.pathname
  const messages = route.match(/^\/v1\/chats\/([^/]+)\/messages$/)
  if (messages) {
    collect(seat, 'messages', body, decodeURIComponent(messages[1]))
    return
  }
  if (route === '/v1/chats') return collect(seat, 'chats', body)
  if (route === '/v1/media') return collect(seat, 'media', body)
  if (route === '/v1/vault/folders') return collect(seat, 'folders', body)
  if (route === '/v1/posts') return collect(seat, 'posts', body)
  if (route === '/v1/subscribers') return collect(seat, 'subscribers', body)
}

function storeSummary() {
  const counts = (entry) => ({
    chats: entry.chats?.data?.length ?? 0,
    messages: entry.messages ? Object.keys(entry.messages).length : 0,
    media: entry.media?.data?.length ?? 0,
    posts: entry.posts?.data?.length ?? 0,
    folders: Array.isArray(entry.folders?.data) ? entry.folders.data.length : 0,
    subscribers: entry.subscribers?.data?.length ?? 0,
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
    file: dataFile(),
    exists: existsSync(dataFile()),
    connectedAccount: session?.profile ?? null,
    location: {
      file: dataFile(),
      name: DATA_NAME,
      dir: settings.dataDir,
      defaultFile: join(DATA_ROOT, DATA_NAME),
    },
    sync: {
      syncing: syncState.syncing,
      lastSync: syncState.lastSync,
      lastError: syncState.lastError,
      counts: syncState.counts,
      auto: settings.sync.auto,
      minutes: settings.sync.minutes,
    },
    current,
    accounts,
  }
}

/* The reads a sync copies. Small pages: a sync must not stall the console. */
const SYNC_READS = [
  {
    path: '/v1/chats?size=50',
    kind: 'chats',
    scope: 'read:chat',
    count: (body) => body?.data?.length ?? 0,
  },
  {
    path: '/v1/media?size=50',
    kind: 'media',
    scope: 'read:media',
    count: (body) => body?.data?.length ?? 0,
  },
  {
    path: '/v1/vault/folders',
    kind: 'folders',
    scope: 'read:media',
    count: (body) => (Array.isArray(body?.data) ? body.data.length : 0),
  },
  {
    path: '/v1/posts?size=50',
    kind: 'posts',
    scope: 'read:post',
    count: (body) => body?.data?.length ?? 0,
  },
  /* The plan each fan holds. It sets the level of AI reply a fan gets. */
  {
    path: '/v1/subscribers?size=50',
    kind: 'subscribers',
    scope: 'read:fan',
    count: (body) => body?.data?.length ?? 0,
  },
]

/* Copy the active account into the data file. A failed read keeps its
   sentence, and the rest of the sync still runs. */
async function runSync() {
  const seat = session
  if (!seat) return { ok: false, message: 'Connect Fanvue first. Nothing was read.' }
  if (syncState.syncing) return { ok: false, message: 'A sync is running now. Wait for it to finish.' }

  syncState.syncing = true
  const counts = { chats: 0, messages: 0, media: 0, posts: 0, folders: 0, subscribers: 0 }
  let failure = null

  try {
    for (const read of SYNC_READS) {
      const { status, body } = await apiGet(read.path, seat)
      if (status !== 200) {
        failure = failure ?? readableApiError(status, body, read.scope).message
        continue
      }
      collect(seat, read.kind, body)
      counts[read.kind] = read.count(body)
    }

    /* The newest words of the newest chats, so the copy shows what a fan said. */
    const entry = collected.accounts[accountKeyOf(seat)]
    const chats = entry?.chats?.data ?? []
    for (const chat of chats.slice(0, 8)) {
      /* The chat id is the fan's uuid on the chat list; the same one the
         Fans screen opens a message list with. */
      const chatId = chat?.uuid ?? chat?.user?.uuid
      if (!chatId) continue
      const { status, body } = await apiGet(
        `/v1/chats/${encodeURIComponent(chatId)}/messages?limit=20&markAsRead=false`,
        seat,
      )
      if (status !== 200) {
        failure = failure ?? readableApiError(status, body, 'read:chat').message
        continue
      }
      collect(seat, 'messages', body, chatId)
      counts.messages += 1
    }
  } catch (error) {
    failure =
      error?.message === 'not_connected'
        ? 'The account was disconnected while the sync ran.'
        : String(error?.message || error)
  } finally {
    syncState.syncing = false
  }

  syncState.lastSync = new Date().toISOString()
  syncState.lastError = failure
  syncState.counts = counts
  return {
    ok: !failure,
    message: failure ?? 'Sync finished. The data file is up to date.',
    counts,
    lastSync: syncState.lastSync,
    error: failure,
  }
}

/* A folder for the data file. Empty means the app folder. */
function chooseDataDir(input) {
  const text = String(input ?? '').trim()
  if (!text) return { dir: null }
  const full = resolve(text)
  try {
    if (!statSync(full).isDirectory()) return { error: 'That path is a file. Pick a folder.' }
  } catch {
    return { error: 'That folder does not exist. Make it first, then save the path.' }
  }
  return { dir: full }
}

/* True when two paths name one file, so a move can never delete its target.
   Windows paths differ in case and can reach one folder by two names. */
function sameFile(a, b) {
  const real = (file) => {
    try {
      const path = realpathSync.native(file)
      return process.platform === 'win32' ? path.toLowerCase() : path
    } catch {
      return file
    }
  }
  return real(a) === real(b)
}

/* Move the data file to the picked folder. The old copy holds private fan
   messages, so it goes once the new one is written. */
function applyDataDir(dir) {
  const before = dataFile()
  settings.dataDir = dir
  saveSettings()
  /* Data already in the picked folder stays: only accounts this run has not
     seen are read in. */
  try {
    const other = readJson(dataFile())
    for (const [key, entry] of Object.entries(other?.accounts ?? {})) {
      if (!collected.accounts[key]) collected.accounts[key] = entry
    }
  } catch {
    /* nothing there yet, or a file that cannot be read */
    setAside(dataFile())
  }
  if (!Object.keys(collected.accounts).length) return
  if (!saveCollected()) return
  if (!sameFile(before, dataFile())) rmSync(before, { force: true })
}

const base64url = (buf) =>
  buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')

function basicAuth() {
  return `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`
}

function readBody(req) {
  return new Promise((done) => {
    let text = ''
    req.on('data', (chunk) => {
      text += chunk
      if (text.length > 100_000) req.destroy()
    })
    /* A destroyed request never ends. This keeps the promise from hanging. */
    req.on('close', () => done({}))
    req.on('end', () => {
      try {
        done(text ? JSON.parse(text) : {})
      } catch {
        done({}) /* a body this server cannot read changes nothing */
      }
    })
    req.on('error', () => done({}))
  })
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
    signal: AbortSignal.timeout(FANVUE_TIMEOUT_MS),
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: basicAuth(),
    },
    body: new URLSearchParams(body),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

function buildSession(data, previous = null) {
  const base = previous ?? {}
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? base.refresh ?? null,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    /* A refresh answer may leave the scope out. Keep what we were granted. */
    scope: typeof data.scope === 'string' && data.scope ? data.scope : (base.scope ?? ''),
    profile: base.profile ?? null,
    addedAt: base.addedAt ?? Date.now(),
  }
}

/* A new sign-in becomes a seat of its own, and the console points at it. The
   first seat ever connected stays seat 1. */
function adoptSession(added) {
  const key = accountKeyOf(added)
  if (!key) return null
  added.key = key
  sessions.set(key, added)
  if (!primaryKey) primaryKey = key
  useAccount(key)
  saveSession()
  return key
}

/* Still the same seat that is connected under this name? */
function isConnected(seat) {
  return Boolean(seat) && sessions.get(seat.key) === seat
}

/* A saved session is useless without a refresh token: an access token on its
   own dies in an hour. */
function saveSession() {
  const accounts = {}
  for (const [key, seat] of sessions) {
    if (!seat?.refresh) continue
    accounts[key] = {
      access: seat.access,
      refresh: seat.refresh,
      expiresAt: seat.expiresAt,
      scope: seat.scope,
      profile: seat.profile,
      addedAt: seat.addedAt ?? Date.now(),
    }
  }
  if (!Object.keys(accounts).length) {
    clearSessionFile()
    return
  }
  try {
    writeJson(SESSION_FILE, { version: 2, active: activeKey, primary: primaryKey, accounts }, true)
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
  let saved = null
  try {
    saved = readJson(SESSION_FILE)
  } catch {
    setAside(SESSION_FILE)
    return null
  }

  /* Version 1 of this file held one account at the top level. */
  const stored =
    saved?.accounts && typeof saved.accounts === 'object'
      ? saved.accounts
      : saved?.refresh
        ? { [saved.profile?.handle?.toLowerCase() ?? 'account']: saved }
        : {}

  for (const [key, seat] of Object.entries(stored)) {
    if (!seat?.refresh) continue
    sessions.set(key, {
      key,
      access: seat.access ?? null,
      refresh: seat.refresh,
      expiresAt: Number(seat.expiresAt) || 0,
      scope: typeof seat.scope === 'string' ? seat.scope : '',
      profile: seat.profile ?? null,
      addedAt: Number(seat.addedAt) || Date.now(),
    })
  }
  if (!sessions.size) return null

  primaryKey = saved?.primary && sessions.has(saved.primary) ? saved.primary : sessions.keys().next().value
  useAccount(saved?.active && sessions.has(saved.active) ? saved.active : primaryKey)
  return session
}

/* The seat the screens read. */
function useAccount(key) {
  activeKey = key ?? null
  session = key ? sessions.get(key) ?? null : null
}

function sessionEntries() {
  return [...sessions.entries()].sort((a, b) => {
    if (a[0] === primaryKey) return -1
    if (b[0] === primaryKey) return 1
    return (a[1].addedAt ?? 0) - (b[1].addedAt ?? 0)
  })
}

function accountsBody() {
  return {
    accounts: sessionEntries().map(([key, seat]) => ({
      key,
      uuid: seat.profile?.uuid ?? null,
      name: seat.profile?.name ?? null,
      handle: seat.profile?.handle ?? null,
      addedAt: seat.addedAt ? new Date(seat.addedAt).toISOString() : null,
      expiresInSeconds: Math.max(0, Math.round((seat.expiresAt - Date.now()) / 1000)),
      scopes: seat.scope ? seat.scope.split(/\s+/).filter(Boolean) : [],
      active: key === activeKey,
      primary: key === primaryKey,
    })),
    activeKey,
    primaryKey,
    count: sessions.size,
  }
}

/* Drop one seat. If it was in use, another takes its place, or none. */
function dropSeat(key) {
  sessions.delete(key)
  if (primaryKey === key) primaryKey = sessions.keys().next().value ?? null
  useAccount(sessions.has(activeKey) ? activeKey : primaryKey)
  saveSession()
}

/* The seat's sign-in is over. */
function endSeat(seat) {
  if (!isConnected(seat)) return
  lastError = seat.profile?.handle
    ? `The Fanvue session for @${seat.profile.handle} ended. Connect again.`
    : 'The Fanvue session ended. Connect again.'
  dropSeat(seat.key)
}

/* One refresh at a time for each seat: a second worker with the same refresh
   token breaks the chain, and Fanvue then drops every token from this
   authorisation. The new tokens are written into the seat that asked, even if
   the console has since switched to another account. */
function refreshTokens(seat) {
  if (!seat?.refresh) return Promise.reject(new Error('not_connected'))
  const running = refreshing.get(seat)
  if (running) return running

  const work = (async () => {
    const { ok, data } = await tokenRequest({
      grant_type: 'refresh_token',
      refresh_token: seat.refresh,
    })
    if (!isConnected(seat)) throw new Error('not_connected')

    if (!ok) {
      if (data.error === 'invalid_grant') {
        endSeat(seat)
        throw new Error('not_connected')
      }
      lastError = data.error_description || data.error || 'Fanvue did not refresh the token.'
      throw new Error(lastError)
    }

    Object.assign(seat, buildSession(data, seat))
    saveSession()
    lastError = null
    return seat
  })().finally(() => refreshing.delete(seat))

  refreshing.set(seat, work)
  return work
}

async function ensureAccessToken(seat) {
  if (!seat) throw new Error('not_connected')

  if (seat.expiresAt - Date.now() < 5 * 60_000) {
    /* Without offline access there is no refresh token. Use the token until
       it truly expires, then ask for a new sign-in. */
    if (!seat.refresh) {
      if (Date.now() >= seat.expiresAt) {
        endSeat(seat)
        throw new Error('not_connected')
      }
      return seat.access
    }
    await refreshTokens(seat)
  }
  return seat.access
}

/* One call to Fanvue for one seat, with one retry after a refused token. */
async function callFanvue(seat, path, init = {}) {
  const call = (token) =>
    fetch(`${API}${path}`, {
      ...init,
      headers: {
        ...init.headers,
        authorization: `Bearer ${token}`,
        'X-Fanvue-API-Version': API_VERSION,
      },
      signal: AbortSignal.timeout(FANVUE_TIMEOUT_MS),
    })

  let res = await call(await ensureAccessToken(seat))
  if (res.status === 401 && seat.refresh) {
    await refreshTokens(seat)
    res = await call(seat.access)
  }

  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

/* The seat is fixed when the call is made, so an account switch part way
   through cannot file one account's answer under another. */
function apiGet(path, seat = session) {
  return callFanvue(seat, path)
}

/* A read that Fanvue wants as a POST: the fan insights batch. It changes
   nothing on Fanvue and keeps the same failure wording as a GET read. */
async function sendReadPost(res, path, body, scope) {
  if (!session) {
    json(res, 401, { error: 'not_connected', message: 'Connect Fanvue in Settings first.' })
    return
  }
  const { status, body: payload } = await callFanvue(session, path, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (status !== 200) {
    json(res, status, readableApiError(status, payload, scope))
    return
  }
  json(res, 200, payload)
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
  'sortField',
  'sortDirection',
  'startDate',
  'endDate',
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
  const seat = session
  if (!seat) {
    json(res, 401, { error: 'not_connected', message: 'Connect Fanvue in Settings first.' })
    return
  }
  const { status, body } = await apiGet(path, seat)
  if (status !== 200) {
    json(res, status, readableApiError(status, body, scope))
    return
  }
  collectRead(seat, path, body)
  json(res, 200, body)
}

/* The words of one chat go to the AI address set in Settings, and a draft
   comes back. The chat is read here, unread marks untouched. */
async function sendDraft(res, input) {
  const seat = session
  if (!seat) {
    json(res, 401, { error: 'not_connected', message: 'Connect Fanvue in Settings first.' })
    return
  }
  const chatUuid = typeof input?.chatUuid === 'string' ? input.chatUuid : ''
  if (!chatUuid) {
    json(res, 400, { error: 'bad_request', message: 'Pick a chat first.' })
    return
  }
  const age = Number(input?.style?.persona?.age)
  if (input?.style?.persona?.age && !(age >= 18)) {
    json(res, 400, { error: 'bad_persona', message: 'The persona age must be 18 or over.' })
    return
  }
  const config = loadAi()
  if (!config.baseUrl || !config.model) {
    json(res, 400, { error: 'ai_not_set', message: 'Set the AI address and model in Settings, on the AI tab.' })
    return
  }

  const path = `/v1/chats/${encodeURIComponent(chatUuid)}/messages?limit=30&markAsRead=false`
  const { status, body } = await apiGet(path, seat)
  if (status !== 200) {
    json(res, status, readableApiError(status, body, 'read:chat'))
    return
  }
  const messages = Array.isArray(body?.data) ? body.data : []
  if (!messages.length) {
    json(res, 400, { error: 'empty_chat', message: 'This chat has no messages to answer.' })
    return
  }

  const prompt = buildPrompt({
    creator: seat.profile?.name,
    style: input.style,
    fan: input.fan,
    messages,
    fanUuid: chatUuid,
  })
  const reply = await complete(config, prompt, Number(input?.style?.temperature ?? NaN))
  const last = messages[0]
  json(res, 200, {
    ...readDraft(reply),
    account: accountKeyOf(seat),
    model: config.model,
    replyingTo: last?.sender?.uuid === chatUuid ? last.text ?? '' : null,
  })
}

/* The name on a new sign-in, read before the seat is filed. */
async function fetchProfile(seat) {
  try {
    const { status, body } = await apiGet('/v1/users/me', seat)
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
    appType: WEB ? 'off_platform' : 'api_only',
    web: WEB,
    configured,
    connected: Boolean(session?.access),
    redirectUri: REDIRECT_URI,
    requested: SCOPES,
    scopes: session?.scope ? session.scope.split(/\s+/).filter(Boolean) : [],
    expiresInSeconds: session ? Math.max(0, Math.round((session.expiresAt - Date.now()) / 1000)) : 0,
    localAi: localAiAllowed,
    canSend: hasScope(session, 'write:chat'),
    canPost: hasScope(session, 'write:post'),
    sentToday: sentToday(),
    sendLimit: SEND_LIMIT,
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
  '.webmanifest': 'application/manifest+json',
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

/* A browser names the page that sends a change. Another site, or another app
   on another port of this machine, must not change anything here. */
function foreignChange(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return false
  if (req.headers['sec-fetch-site'] === 'cross-site') return true
  const origin = req.headers.origin
  if (!origin) return false
  try {
    return !LOCAL_HOSTS.has(new URL(origin).host)
  } catch {
    return true
  }
}

/* ---------- writing to Fanvue (opt-in, one press, one item) ---------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SEND_LIMIT = Math.max(1, Number(process.env.BACKSTAGE_SEND_LIMIT) || 200)

function hasScope(seat, scope) {
  return Boolean(seat?.scope && seat.scope.split(/\s+/).includes(scope))
}

/* What was sent, never the words: a time and a size per message. */
function sentToday() {
  const since = Date.now() - 24 * 3600_000
  return (settings.sent ?? []).filter((entry) => entry.at > since).length
}

function noteSent(kind, chars) {
  settings.sent = [...(settings.sent ?? []), { at: Date.now(), kind, chars }].slice(-500)
  saveSettings()
}

function needWrite(res, scope, what) {
  if (!session) {
    json(res, 401, { error: 'not_connected', message: 'Connect Fanvue in Settings first.' })
    return false
  }
  if (!hasScope(session, scope)) {
    json(res, 403, {
      error: 'write_not_allowed',
      scope,
      message: `${what} is switched off. Press "Allow sending and posting" in Settings, and approve it at Fanvue.`,
    })
    return false
  }
  return true
}

async function sendOneMessage(res, chatUuid, input) {
  if (!needWrite(res, 'write:chat', 'Sending')) return
  if (!UUID.test(chatUuid)) return json(res, 400, { error: 'bad_chat', message: 'That chat id is not valid.' })
  if (input?.confirm !== true) {
    return json(res, 400, { error: 'not_confirmed', message: 'A message is sent only when you press Send on it.' })
  }
  const text = typeof input?.text === 'string' ? input.text.trim() : ''
  if (!text || text.length > 5000) {
    return json(res, 400, { error: 'bad_text', message: 'A message needs between 1 and 5000 characters.' })
  }
  if (sentToday() >= SEND_LIMIT) {
    return json(res, 429, {
      error: 'daily_limit',
      message: `That is ${SEND_LIMIT} messages in 24 hours, the limit set here. It lifts as older ones pass the 24-hour mark.`,
    })
  }
  const { status, body } = await callFanvue(session, `/v1/chats/${chatUuid}/message`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  if (status !== 200 && status !== 201) {
    return json(res, status, readableApiError(status, body, 'write:chat'))
  }
  noteSent('message', text.length)
  json(res, 200, { ok: true, messageUuid: body?.messageUuid ?? null, sentToday: sentToday() })
}

async function createOnePost(res, input) {
  if (!needWrite(res, 'write:post', 'Posting')) return
  if (input?.confirm !== true) {
    return json(res, 400, { error: 'not_confirmed', message: 'A post goes out only when you press Post or Schedule on it.' })
  }
  const audiences = ['subscribers', 'followers-and-subscribers', 'followers-only']
  const audience = audiences.includes(input?.audience) ? input.audience : null
  if (!audience) return json(res, 400, { error: 'bad_audience', message: 'Choose who can see the post.' })
  const text = typeof input?.text === 'string' ? input.text.trim() : ''
  if (text.length > 5000) return json(res, 400, { error: 'bad_text', message: 'Post text is 5000 characters at most.' })
  const mediaUuids = Array.isArray(input?.mediaUuids) ? input.mediaUuids.filter((id) => UUID.test(id)).slice(0, 100) : []
  if (!text && !mediaUuids.length) return json(res, 400, { error: 'empty', message: 'Add text or media.' })
  const body = { audience }
  if (text) body.text = text
  if (mediaUuids.length) body.mediaUuids = mediaUuids
  if (input?.price !== undefined && input?.price !== null && input.price !== '') {
    const price = Number(input.price)
    if (!Number.isFinite(price) || price < 300 || !mediaUuids.length) {
      return json(res, 400, { error: 'bad_price', message: 'A paid post needs media and a price of at least 3.00 (300 cents).' })
    }
    body.price = Math.round(price)
  }
  if (input?.publishAt) {
    const at = Date.parse(input.publishAt)
    if (!Number.isFinite(at) || at < Date.now() + 60_000 || at > Date.now() + 364 * 86400_000) {
      return json(res, 400, { error: 'bad_time', message: 'Pick a time between a minute from now and a year ahead.' })
    }
    body.publishAt = new Date(at).toISOString()
  }
  const { status, body: payload } = await callFanvue(session, '/v1/posts', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (status !== 200 && status !== 201) {
    return json(res, status, readableApiError(status, payload, 'write:post'))
  }
  noteSent('post', text.length)
  json(res, 200, { ok: true, uuid: payload?.uuid ?? null, scheduled: Boolean(body.publishAt) })
}

const server = createServer(async (req, res) => {
  try {
    /* Parsed inside the try: a malformed address must not stop the server. */
    const url = new URL(req.url || '/', APP_ORIGIN)
    const path = url.pathname

    if (!LOCAL_HOSTS.has(String(req.headers.host ?? '').toLowerCase()) && !path.startsWith('/l/')) {
      json(res, 403, { error: 'bad_host', message: `Open this app at ${APP_ORIGIN}.` })
      return
    }

    if (foreignChange(req)) {
      json(res, 403, { error: 'bad_origin', message: `Changes are accepted from ${APP_ORIGIN} only.` })
      return
    }

    /* Web mode only: the gateway asks what plan the creator holds. It is the
       one caller that knows the token; a browser never gets here, because the
       gateway does not forward /api/internal/. */
    if (path === '/api/internal/subscription' && WEB) {
      if (!INTERNAL_TOKEN || req.headers['x-internal-token'] !== INTERNAL_TOKEN) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const appUuid = String(url.searchParams.get('app') ?? '')
      if (!/^[0-9a-f-]{36}$/i.test(appUuid) || !session) {
        json(res, 400, { error: 'bad_request' })
        return
      }
      const { status, body } = await apiGet(`/apps/${appUuid}/subscription/me`, session)
      json(res, 200, { status, body })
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
      const withWrite = url.searchParams.get('write') === '1'
      auth.searchParams.set(
        'scope',
        [...SYSTEM_SCOPES, ...new Set([...SCOPES.filter((x) => withWrite || !x.startsWith('write:')), ...(withWrite ? WRITE_SCOPES : [])])].join(' '),
      )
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

      /* This sign-in is an account of its own. The seat in use stays in use
         until the new one has a name. */
      const added = buildSession(data)
      added.profile = await fetchProfile(added)
      if (!adoptSession(added)) {
        fail('Fanvue did not send a handle for this account. It cannot be filed under a name.')
        return
      }
      lastError = null
      redirect(res, SETTINGS, CLEAR_COOKIE)
      return
    }

    if (path === '/api/auth/disconnect' && req.method === 'POST') {
      pending.clear()
      /* The saved copy belongs to the account that is now gone. */
      const leaving = session
      if (leaving) {
        dropSeat(leaving.key)
        clearCollected(accountKeyOf(leaving))
      }
      lastError = null
      json(res, 200, accountsBody())
      return
    }

    if (path === '/api/me' && req.method === 'GET') {
      const seat = session
      if (!seat) {
        json(res, 401, { error: 'not_connected' })
        return
      }
      const { status, body } = await apiGet('/v1/users/me', seat)
      /* A profile saved before the ID was kept gets it now. */
      if (status === 200 && body) {
        const data = body.data ?? body
        const user = data.user ?? data
        seat.profile = {
          uuid: user.uuid ?? user.id ?? seat.profile?.uuid ?? null,
          name: user.displayName ?? user.name ?? user.username ?? seat.profile?.name ?? null,
          handle: user.username ?? user.handle ?? seat.profile?.handle ?? null,
        }
        saveSession()
      }
      json(res, status, body ?? { error: 'empty_response' })
      return
    }

    const sendRoute = path.match(/^\/api\/chats\/([^/]+)\/send$/)
    if (sendRoute && req.method === 'POST') {
      await sendOneMessage(res, decodeURIComponent(sendRoute[1]), await readBody(req))
      return
    }
    if (path === '/api/posts/create' && req.method === 'POST') {
      await createOnePost(res, await readBody(req))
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

    /* The subscriber list holds each fan's plan: status, price and billing
       cycle. The Fans and Inbox screens read it to show the plan a fan holds. */
    if (path === '/api/subscribers' && req.method === 'GET') {
      const query = passQuery(url, ['cursor', 'size', 'sortField', 'sortDirection', 'startDate', 'endDate'])
      await sendRead(res, `/v1/subscribers${query}`, 'read:fan')
      return
    }

    /* The fan status for a page of fans in one call: subscriber, expired,
       follower or not_contactable. It fills the plan column for a fan who is
       not in the subscriber list. */
    if (path === '/api/insights/fans' && req.method === 'POST') {
      const body = await readBody(req)
      const uuids = Array.isArray(body?.userUuids)
        ? body.userUuids.filter((uuid) => typeof uuid === 'string').slice(0, 100)
        : []
      if (!uuids.length) {
        json(res, 400, { error: 'bad_request', message: 'Send at least one fan ID.' })
        return
      }
      await sendReadPost(res, '/v1/insights/fans/batch', { userUuids: uuids }, 'read:insights')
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

    if (path === '/api/accounts' && req.method === 'GET') {
      json(res, 200, accountsBody())
      return
    }

    if (path === '/api/accounts/active' && req.method === 'POST') {
      const body = await readBody(req)
      const key = typeof body?.key === 'string' ? body.key : ''
      if (!sessions.has(key)) {
        json(res, 404, {
          error: 'unknown_account',
          message: 'That account is not connected on this machine.',
        })
        return
      }
      useAccount(key)
      saveSession()
      lastError = null
      json(res, 200, accountsBody())
      return
    }

    if (path === '/api/accounts/remove' && req.method === 'POST') {
      const body = await readBody(req)
      const key = typeof body?.key === 'string' ? body.key : ''
      if (!sessions.has(key)) {
        json(res, 404, {
          error: 'unknown_account',
          message: 'That account is not connected on this machine.',
        })
        return
      }
      const leaving = sessions.get(key)
      dropSeat(key)
      lastError = null
      clearCollected(accountKeyOf(leaving) ?? key)
      json(res, 200, accountsBody())
      return
    }

    if (path === '/api/store/location' && req.method === 'POST') {
      if (WEB) {
        json(res, 403, { error: 'not_available', message: 'The data folder is managed by the host in the web app.' })
        return
      }
      const body = await readBody(req)
      const picked = chooseDataDir(body?.dir)
      if (picked.error) {
        json(res, 400, { error: 'bad_folder', message: picked.error })
        return
      }
      applyDataDir(picked.dir)
      json(res, 200, storeSummary())
      return
    }

    if (path === '/api/sync' && req.method === 'POST') {
      const result = await runSync()
      json(res, 200, { ...result, store: storeSummary() })
      return
    }

    if (path === '/api/sync/settings' && req.method === 'POST') {
      const body = await readBody(req)
      if (typeof body?.auto === 'boolean') settings.sync.auto = body.auto
      const minutes = Number(body?.minutes)
      if (Number.isFinite(minutes) && minutes >= 1) settings.sync.minutes = Math.min(1440, Math.round(minutes))
      saveSettings()
      json(res, 200, storeSummary())
      return
    }

    /* ---------------------------- link page ---------------------------- */

    if (path === '/api/links' && req.method === 'GET') {
      json(res, 200, linksBody())
      return
    }

    /* The page name, bio and address. The address is the slug a fan types. */
    if (path === '/api/links' && req.method === 'POST') {
      const body = await readBody(req)
      const typed = String(body?.slug ?? '').trim()
      const slug = sanitizeSlug(typed)
      if (typed && slug.length < 2) {
        json(res, 400, {
          error: 'bad_slug',
          message: 'The address needs 2 or more letters, numbers or dashes.',
        })
        return
      }
      settings.links.slug = slug
      if (typeof body?.title === 'string') settings.links.title = body.title.trim().slice(0, 80)
      if (typeof body?.bio === 'string') settings.links.bio = body.bio.trim().slice(0, 300)
      saveSettings()
      json(res, 200, linksBody())
      return
    }

    /* The list of links. Clicks stay with a link that keeps its id. */
    if (path === '/api/links/items' && req.method === 'POST') {
      const body = await readBody(req)
      const list = Array.isArray(body?.items) ? body.items : null
      if (!list) {
        json(res, 400, { error: 'bad_request', message: 'Send the list of links.' })
        return
      }
      if (list.length > 25) {
        json(res, 400, { error: 'too_many', message: 'A page holds up to 25 links.' })
        return
      }

      const items = []
      const seen = new Set()
      for (const raw of list) {
        const url = String(raw?.url ?? '').trim().slice(0, 2000)
        if (!/^https?:\/\//i.test(url)) {
          json(res, 400, {
            error: 'bad_url',
            message: 'A link needs an address that starts with http:// or https://.',
          })
          return
        }
        let id = String(raw?.id ?? '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
        if (!id || seen.has(id)) id = randomBytes(4).toString('hex')
        seen.add(id)
        const old = settings.links.items.find((entry) => entry.id === id)
        const label = String(raw?.label ?? '').trim().slice(0, 80)
        items.push({
          id,
          label: label || url.replace(/^https?:\/\//i, ''),
          url,
          on: raw?.on !== false,
          clicks: old?.clicks ?? 0,
          lastClickAt: old?.lastClickAt ?? null,
        })
      }

      settings.links.items = items
      saveSettings()
      json(res, 200, linksBody())
      return
    }

    /* Fanvue's own tracking links. Read only: this console never creates one. */
    if (path === '/api/tracking-links' && req.method === 'GET') {
      await sendRead(res, '/v1/tracking-links?limit=50', 'read:tracking_links')
      return
    }

    /* ------------------------------ AI -------------------------------- */

    if (path === '/api/ai/config' && req.method === 'GET') {
      json(res, 200, publicConfig(loadAi()))
      return
    }

    if (path === '/api/ai/config' && req.method === 'POST') {
      const saved = nextConfig(loadAi(), await readBody(req))
      if (saved.error) {
        json(res, 400, { error: 'bad_address', message: saved.error })
        return
      }
      writeJson(AI_FILE, saved.config, true)
      json(res, 200, publicConfig(saved.config))
      return
    }

    if (path.startsWith('/api/ai/')) {
      try {
        if (path === '/api/ai/models' && req.method === 'GET') {
          const config = loadAi()
          if (!config.baseUrl) throw new AiError('Save the AI address first.')
          json(res, 200, { models: await listModels(config) })
          return
        }
        if (path === '/api/ai/test' && req.method === 'POST') {
          const config = loadAi()
          const reply = await complete(config, [{ role: 'user', content: 'Answer with the single word: ready' }])
          json(res, 200, { ok: true, reply: reply.slice(0, 80) })
          return
        }
        if (path === '/api/ai/draft' && req.method === 'POST') {
          await sendDraft(res, await readBody(req))
          return
        }
      } catch (error) {
        if (!(error instanceof AiError)) throw error
        json(res, 502, { error: 'ai_failed', message: error.message })
        return
      }
    }

    /* The public page and its click counter. A fan opens /l/<slug>, then taps
       a link and lands on the address it holds. */
    const publicLink = path.match(/^\/l\/([a-z0-9-]+)(?:\/([a-zA-Z0-9]+))?$/)
    if (publicLink && req.method === 'GET') {
      const slug = publicLink[1]
      const itemId = publicLink[2] ?? null
      if (slug !== linkSlug()) {
        json(res, 404, { error: 'not_found', message: 'No link page has that address.' })
        return
      }

      if (itemId) {
        const item = settings.links.items.find((entry) => entry.id === itemId && entry.on)
        if (item) {
          countClick(item.id)
          redirect(res, item.url)
          return
        }
        redirect(res, `/l/${slug}`)
        return
      }

      /* A visit is not a click: the chart counts taps on the links. */
      settings.links.views += 1
      saveSettings()

      const html = linkPageHtml()
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': Buffer.byteLength(html),
      })
      res.end(html)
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
    const reason = String(error?.message || error)
    console.log(`${req.method} ${req.url} failed:`, reason)
    if (res.headersSent) {
      res.end()
      return
    }
    if (reason === 'not_connected') {
      json(res, 401, { error: reason, message: lastError ?? 'Connect Fanvue in Settings first.' })
      return
    }
    json(res, 502, {
      error: 'upstream',
      message:
        error?.name === 'TimeoutError'
          ? 'Fanvue did not answer in time. Try again in a moment.'
          : `The request did not finish: ${reason}`,
    })
  }
})

/* Renew 10 minutes before the hour ends. Without this, an idle app lets the
   access token die, and the next call has to wait for a refresh. Every seat is
   renewed, so switching accounts never lands on a dead one. */
const KEEP_ALIVE_MS = 5 * 60_000

async function keepSessionsAlive() {
  for (const seat of [...sessions.values()]) {
    if (!seat.refresh || seat.expiresAt - Date.now() > 10 * 60_000) continue
    try {
      await refreshTokens(seat)
    } catch (error) {
      /* refreshTokens() already dropped the seat on invalid_grant */
      console.log('Token renewal failed:', String(error?.message || error))
    }
  }
}

/* The timed sync. Every minute it reads the clock, not a countdown, so a
   change to the interval takes effect at once. */
const SYNC_TICK_MS = 60_000

function startSyncTimer() {
  setInterval(() => {
    if (!settings.sync.auto || !session || syncState.syncing) return
    const every = Math.max(1, settings.sync.minutes) * 60_000
    const last = syncState.lastSync ? new Date(syncState.lastSync).getTime() : 0
    if (Date.now() - last >= every) void runSync()
  }, SYNC_TICK_MS)
}

server.listen(PORT, '127.0.0.1', () => {
  session = loadSession()
  startSyncTimer()
  /* Started whether or not a session was saved: an account connected later
     needs renewing too. */
  setInterval(keepSessionsAlive, KEEP_ALIVE_MS)
  void keepSessionsAlive() /* renew at once if one is nearly out */
  if (session) {
    console.log(
      `Saved session loaded for ${session.profile?.handle ? `@${session.profile.handle}` : 'the connected account'} (${sessions.size} account${sessions.size === 1 ? '' : 's'}).`,
    )
    const seat = session
    if (!seat.profile?.uuid) {
      void fetchProfile(seat).then((profile) => {
        if (profile && isConnected(seat)) {
          seat.profile = profile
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
