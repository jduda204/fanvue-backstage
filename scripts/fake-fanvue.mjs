/* A stand-in for Fanvue, for tests, demos and sales screenshots.
   It speaks just enough of the OAuth and the REST API for Backstage, and its
   creators, fans and messages are all made up. Safe for work.

   node scripts/fake-fanvue.mjs                 (port 5900)
   (FAKE_BIND=0.0.0.0 lets a Docker container reach it.) Then start Backstage with
     FANVUE_API_BASE=http://127.0.0.1:5900  FANVUE_AUTH_BASE=http://127.0.0.1:5900

   POST /__who {"who":"max"}  chooses who the next sign-in is. */

import { createServer } from 'node:http'

const PORT = Number(process.env.FAKE_PORT) || 5900
const BASE = process.env.FAKE_BASE || `http://127.0.0.1:${PORT}`
let nextWho = process.env.FAKE_WHO || 'luna'

const CREATORS = {
  luna: { uuid: '11111111-1111-4111-8111-111111111111', name: 'Luna Vale', handle: 'lunavale', plan: { uuid: '22222222-2222-4222-8222-222222222222', name: 'Pro' } },
  max: { uuid: '33333333-3333-4333-8333-333333333333', name: 'Max Reed', handle: 'maxreed', plan: null },
  ivy: { uuid: '44444444-4444-4444-8444-444444444444', name: 'Ivy Chen', handle: 'ivychen', plan: { uuid: '55555555-5555-4555-8555-555555555555', name: 'Starter' } },
}

const ago = (hours) => new Date(Date.now() - hours * 3600_000).toISOString()
const ahead = (hours) => new Date(Date.now() + hours * 3600_000).toISOString()

/* ---------- made-up fans ---------- */
const FANS = [
  ['mia_k', 'Mia K.', true, true, 'Loved the sunrise set. Is there more like it coming this week?', 2, 24],
  ['dan.rivers', 'Dan Rivers', true, false, 'Hey Luna! Could you do a custom good-morning clip with my name on it?', 5, 24],
  ['tomas_b', 'Tomas B.', false, true, 'Just resubscribed. Missed your behind-the-scenes posts', 9, 12],
  ['sofia.m', 'Sofia M.', true, false, 'Thank you for the birthday shout-out yesterday, it made my week', 14, 12],
  ['jj_ward', 'JJ Ward', false, false, 'What time do you usually go live on Fridays?', 20, 12],
  ['kevin_o', 'Kevin O.', true, true, 'The cooking stream was great. Recipe for that pasta?', 27, 36],
  ['priya.n', 'Priya N.', false, false, 'Hi! New here. Where should I start?', 31, 0],
  ['alex_t', 'Alex T.', true, false, 'Is the studio tour bundle still available?', 40, 12],
  ['noah.f', 'Noah F.', false, false, 'Quick question about the VIP tier', 52, 12],
  ['grace_l', 'Grace L.', true, true, 'You are the best part of my Mondays', 61, 36],
  ['omar.h', 'Omar H.', false, false, 'Do you ship signed prints?', 75, 12],
  ['bea_c', 'Bea C.', false, false, 'Can I get a shout-out for my sister?', 90, 0],
]
const fanUuid = (i) => `f0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
const avatar = (h) => `${BASE}/avatar/${encodeURIComponent(h)}.svg`

const chats = FANS.map(([handle, name, top, online, text, hours, subHours], i) => ({
  createdAt: ago(24 * (30 + i * 9)),
  lastMessageAt: ago(hours),
  isRead: i > 3,
  isMuted: false,
  unreadMessagesCount: i <= 3 ? (i === 0 ? 2 : 1) : 0,
  online,
  lastSeenAt: ago(hours / 2),
  isCreator: false,
  user: { uuid: fanUuid(i), handle, displayName: name, nickname: null, avatarUrl: avatar(handle), isTopSpender: top },
  lastMessage: { text, type: 'SINGLE_RECIPIENT', sentAt: ago(hours), hasMedia: false, mediaType: null, senderRole: 'fan' },
  _subHours: subHours,
}))

const REPLIES = [
  'Thank you so much, that really means a lot to me!',
  'Of course! I am planning a new set for Thursday evening.',
  'Welcome back, I am so glad you are here again.',
]
function messagesFor(uuid, who) {
  const i = FANS.findIndex((_, k) => fanUuid(k) === uuid)
  const fan = FANS[i] ?? FANS[0]
  const c = CREATORS[who] ?? CREATORS.luna
  const mk = (n, fromFan, text, h) => ({
    uuid: `m-${uuid.slice(-4)}-${n}`,
    text,
    sentAt: ago(h),
    type: 'SINGLE_RECIPIENT',
    isRead: true,
    sender: fromFan ? { uuid, handle: fan[0] } : { uuid: c.uuid, handle: c.handle },
    recipient: fromFan ? { uuid: c.uuid, handle: c.handle } : { uuid, handle: fan[0] },
    isSubscribed: true,
    isFollowing: true,
    gif: null,
  })
  const h = fan[5]
  return [
    mk(1, true, 'Hi Luna, I just found your page. Love the style!', h + 70),
    mk(2, false, REPLIES[0], h + 69),
    mk(3, true, 'Do you post on a schedule?', h + 30),
    mk(4, false, 'Most days around 6 pm, with a longer set on Fridays.', h + 29),
    mk(5, true, fan[4], h),
  ].sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
}

/* ---------- media, posts, links ---------- */
const MEDIA_NAMES = ['Sunrise set', 'Studio tour', 'Behind the scenes', 'Golden hour', 'Coffee mornings', 'Spring collection', 'Rooftop day', 'Garden walk', 'Weekend market', 'Travel diary', 'Cooking night', 'Autumn lookbook']
const media = MEDIA_NAMES.map((name, i) => ({
  uuid: `a0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  status: 'ready',
  createdAt: ago(24 * (3 + i * 6)),
  name,
  caption: `${name}, a fan favourite`,
  mediaType: i % 5 === 4 ? 'video' : 'image',
  recommendedPrice: [500, 800, 1200, 1500, 2000][i % 5],
  variants: [
    { variantType: 'thumbnail', url: `${BASE}/img/${i}.svg`, width: 480, height: 600 },
    { variantType: 'main', url: `${BASE}/img/${i}.svg`, width: 1080, height: 1350 },
  ],
  tags: { tags: ['lifestyle', i % 2 ? 'outdoor' : 'studio'], isNsfw: false, nsfwCategory: [] },
}))
const folders = ['Sunrise series', 'Studio days', 'Travel', 'Bundles'].map((n, i) => ({ folderName: n, uuid: `b000000${i}-0000-4000-8000-000000000000` }))
const posts = [
  ['Good morning from the studio. New set goes live tonight.', null, 2, 214, 18, 12400, 6],
  ['Behind the scenes of this week shoot', 900, 30, 163, 11, 9800, 5],
  ['Thank you for 2,000 of you. Q&A in the chat tonight.', null, 55, 342, 47, 22000, 4],
  ['Golden hour on the rooftop', 1200, 80, 198, 9, 15500, 3],
  ['Sunday recipe: lemon pasta', null, 120, 121, 22, 4300, 2],
  ['Autumn lookbook, part one', 1500, 160, 187, 14, 17100, 2],
].map(([text, price, h, likes, comments, tipsGross, mediaN], i) => ({
  uuid: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  createdAt: ago(h), text, price, mediaUuids: media.slice(i, i + 2).map((m) => m.uuid), mediaPreviewUuid: media[i].uuid,
  audience: price ? 'subscribers' : 'subscribers-and-followers', publishAt: null, publishedAt: ago(h), isPinned: i === 2,
  likesCount: likes, commentsCount: comments, tips: { count: Math.round(tipsGross / 900), totalGross: tipsGross, totalNet: Math.round(tipsGross * 0.8) },
}))
posts.unshift({
  uuid: 'c0000000-0000-4000-8000-0000000000aa', createdAt: ago(1), text: 'Friday live stream tonight at 8 pm', price: null, mediaUuids: [], mediaPreviewUuid: null,
  audience: 'subscribers', publishAt: ahead(20), publishedAt: null, isPinned: false, likesCount: 0, commentsCount: 0, tips: { count: 0, totalGross: 0, totalNet: 0 },
})
const tracking = [
  ['Instagram bio', 'ig-bio', 'instagram', 1840, 96, 212],
  ['TikTok pinned', 'tt-pin', 'tiktok', 2630, 141, 388],
  ['YouTube channel', 'yt-about', 'youtube', 720, 38, 97],
  ['Newsletter', 'news', 'other', 410, 29, 51],
].map(([name, linkUrl, platform, clicks, subs, followers], i) => ({
  uuid: `d000000${i}-0000-4000-8000-000000000000`, name, linkUrl, externalSocialPlatform: platform, createdAt: ago(24 * (40 + i * 10)), clicks,
  engagement: { acquiredSubscribers: subs, acquiredFollowers: followers, totalSubscribers: subs, totalFollowers: followers },
  earnings: { totalGross: subs * 1650, totalNet: subs * 1320 },
}))
const subscribers = FANS.map(([handle, name, top], i) => {
  const plan = [999, 1499, 1999, 999, 2499, 999, 1499, 999, 1999, 2499, 999, 1499][i]
  return {
    uuid: fanUuid(i), handle, displayName: name, nickname: null, isTopSpender: top, avatarUrl: avatar(handle),
    registeredAt: ago(24 * (200 + i * 11)), firstSubscribedAt: ago(24 * (150 + i * 9)),
    subscription: i === 5 ? null : { status: 'active', price: plan, amountPaid: plan * (3 + (i % 6)), intervalMonths: 1, currentPeriodStart: ago(24 * 9), currentPeriodEnd: ahead(24 * 21), autoRenewalEnabled: i !== 7 },
  }
})

/* ---------- art: soft abstract gradients, nothing else ---------- */
function art(seed) {
  const hues = [[28, 340], [200, 260], [150, 190], [10, 45], [270, 320], [175, 215], [330, 20], [60, 120], [220, 280], [100, 160], [15, 350], [240, 300]]
  const [a, b] = hues[seed % hues.length]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a} 70% 62%)"/><stop offset="1" stop-color="hsl(${b} 65% 38%)"/></linearGradient><radialGradient id="s" cx=".3" cy=".25" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="480" height="600" fill="url(#g)"/><circle cx="${140 + (seed * 37) % 200}" cy="${180 + (seed * 53) % 160}" r="${110 + (seed * 11) % 60}" fill="url(#s)"/><path d="M0 470 Q 140 ${400 + (seed % 5) * 14} 260 460 T 480 430 V600 H0Z" fill="#000" opacity=".16"/><path d="M0 520 Q 160 470 300 520 T 480 500 V600 H0Z" fill="#000" opacity=".18"/></svg>`
}
function avatarSvg(handle) {
  const h = [...handle].reduce((n, c) => n + c.charCodeAt(0), 0) % 360
  const letter = (handle.replace(/[^a-z]/gi, '')[0] || 'f').toUpperCase()
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="hsl(${h} 45% 42%)"/><text x="32" y="42" text-anchor="middle" font-family="Arial" font-size="28" fill="#fff">${letter}</text></svg>`
}

/* ---------- the server ---------- */
const codeScope = new Map()
const lastScope = new Map()
const sent = []
function grantedFor(w, asked) { lastScope.set(w, asked); return asked }
const codes = new Map()
const who = (req) => String(req.headers.authorization || '').replace('Bearer ', '').split('-')[0]
const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}

createServer(async (req, res) => {
  const url = new URL(req.url, BASE)
  const p = url.pathname
  const body = await new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c).toString())) })

  if (p === '/__who' && req.method === 'POST') {
    nextWho = JSON.parse(body || '{}').who || 'luna'
    return send(res, 200, { who: nextWho })
  }
  if (p.startsWith('/img/')) return send(res, 200, art(parseInt(p.slice(5)) || 0), 'image/svg+xml')
  if (p.startsWith('/avatar/')) return send(res, 200, avatarSvg(decodeURIComponent(p.slice(8).replace('.svg', ''))), 'image/svg+xml')

  /* OAuth */
  if (p === '/oauth2/auth') {
    const code = `code${Math.random().toString(36).slice(2)}`
    codes.set(code, nextWho)
    codeScope.set(code, url.searchParams.get('scope') || '')
    const back = new URL(url.searchParams.get('redirect_uri'))
    back.searchParams.set('code', code)
    back.searchParams.set('state', url.searchParams.get('state'))
    res.writeHead(302, { location: back.toString() })
    return res.end()
  }
  if (p === '/oauth2/token') {
    const form = new URLSearchParams(body)
    let w = nextWho
    let granted = null
    if (form.get('grant_type') === 'authorization_code') {
      granted = codeScope.get(form.get('code')) ?? null
      w = codes.get(form.get('code'))
      if (!w) return send(res, 400, { error: 'invalid_grant' })
      codes.delete(form.get('code'))
    } else {
      w = String(form.get('refresh_token') || '').split('-')[0]
      if (!CREATORS[w]) return send(res, 400, { error: 'invalid_grant' })
    }
    return send(res, 200, {
      access_token: `${w}-at-${Math.random().toString(36).slice(2)}`,
      refresh_token: `${w}-rt`,
      expires_in: 3600,
      token_type: 'bearer',
      scope: granted ? grantedFor(w, granted) : String(process.env.FAKE_SCOPES || 'openid offline_access offline read:self read:creator read:chat read:fan read:media read:post read:insights read:tracking_links'),
    })
  }

  /* API */
  const w = who(req)
  const c = CREATORS[w]
  if (!c) return send(res, 401, { error: 'unauthorized' })
  if (p === '/__sent') return send(res, 200, sent)
  const sendMsg = p.match(/^\/v1\/chats\/([^/]+)\/message$/)
  if (sendMsg && req.method === 'POST') {
    if (!String(lastScope.get(w) || '').includes('write:chat')) return send(res, 403, { error: 'insufficient_scope' })
    sent.push({ kind: 'message', chat: sendMsg[1], body: JSON.parse(body || '{}') })
    return send(res, 201, { messageUuid: '99999999-9999-4999-8999-999999999999' })
  }
  if (p === '/v1/posts' && req.method === 'POST') {
    if (!String(lastScope.get(w) || '').includes('write:post')) return send(res, 403, { error: 'insufficient_scope' })
    sent.push({ kind: 'post', body: JSON.parse(body || '{}') })
    return send(res, 201, { uuid: '88888888-8888-4888-8888-888888888888' })
  }
  if (p === '/v1/users/me') return send(res, 200, { uuid: c.uuid, displayName: c.name, username: c.handle })
  const m = p.match(/^\/apps\/([^/]+)\/subscription\/me$/)
  if (m) {
    return send(res, 200, c.plan
      ? { userUuid: c.uuid, appUuid: m[1], hasActiveSubscription: true, status: 'active', planUuid: c.plan.uuid, planName: c.plan.name, currentPeriodEnd: ahead(24 * 20), cancelAtPeriodEnd: false, managedCreators: [] }
      : { userUuid: c.uuid, appUuid: m[1], hasActiveSubscription: false, status: 'none', planUuid: null, planName: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, managedCreators: [] })
  }
  if (w !== 'luna' && p.startsWith('/v1/') && p !== '/v1/users/me') {
    /* other demo creators have a small account */
    if (p === '/v1/chats') return send(res, 200, { data: chats.slice(0, 3).map(({ _subHours, ...x }) => x), nextCursor: null, total: 3 })
  }
  const msg = p.match(/^\/v1\/chats\/([^/]+)\/messages$/)
  if (msg) return send(res, 200, { data: messagesFor(decodeURIComponent(msg[1]), w) })
  if (p === '/v1/chats') return send(res, 200, { data: chats.map(({ _subHours, ...x }) => x), nextCursor: null, total: chats.length })
  if (p === '/v1/media') return send(res, 200, { data: media, nextCursor: null })
  if (p === '/v1/vault/folders') return send(res, 200, { data: folders })
  if (p === '/v1/posts') return send(res, 200, { data: posts, nextCursor: null, total: posts.length })
  if (p === '/v1/subscribers') return send(res, 200, { data: subscribers, nextCursor: null })
  if (p === '/v1/tracking-links') return send(res, 200, { data: tracking, nextCursor: null })
  if (p === '/v1/insights/fans/batch') {
    const out = {}
    FANS.forEach(([, , top], i) => { out[fanUuid(i)] = { totalSpent: top ? 42000 - i * 2500 : 9000 - i * 400, messagesCount: 12 + i * 3 } })
    return send(res, 200, out)
  }
  return send(res, 200, { data: [], nextCursor: null })
}).listen(PORT, process.env.FAKE_BIND || '127.0.0.1', () => console.log(`Fake Fanvue on ${BASE} (next sign-in: ${nextWho})`))
