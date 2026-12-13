/* Mock data for the prototype. Everything here stands in for the
   Fanvue API and the app's own store. No network calls are made. */

export const money = (n: number, compact = false) =>
  n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: compact && Math.abs(n) >= 1000 ? 0 : 2,
    notation: compact && Math.abs(n) >= 10000 ? 'compact' : 'standard',
  })

export const num = (n: number) => n.toLocaleString('en-US')

export const creator = {
  name: 'Mira Vale',
  handle: 'miravale',
  followers: 41_280,
  subscribers: 1_842,
  since: 'Feb 2024',
}

/* Procedural cover art: gradient + light leak, so mock media reads
   as film frames instead of empty boxes. */
const artPairs = [
  ['#5b2a3c', '#2a1a2f', '#c9856f'],
  ['#2f3a4a', '#1a2029', '#9db3c4'],
  ['#4a2f52', '#241a2c', '#c9a0b8'],
  ['#54352a', '#2a1f18', '#d8a878'],
  ['#2a4038', '#182420', '#93b8a4'],
  ['#3d2a4f', '#201829', '#a98cc4'],
  ['#4f2a2a', '#291818', '#d19a92'],
  ['#2a3b4f', '#181f28', '#8fa9c4'],
]

export function art(seed: number, angle = 145): string {
  const [a, b, c] = artPairs[seed % artPairs.length]
  return `radial-gradient(120% 90% at ${20 + (seed % 5) * 14}% ${10 + (seed % 4) * 18}%, ${c}44, transparent 54%), linear-gradient(${
    angle + (seed % 7) * 6
  }deg, ${a}, ${b} 72%)`
}

/* ---------------- metrics ---------------- */

export const revenueDays = [
  412, 388, 501, 604, 566, 720, 688, 742, 611, 690, 812, 934, 878, 1046,
]

export const revenueLabels = ['Nov 27', 'Dec 10']

export const revenue = {
  today: 1_046,
  week: 6_382,
  lastWeek: 5_214,
  month: 24_918,
  net: 21_180,
  fees: 3_738,
  aiShare: 0.71,
  unlockRate: 38.4,
  ppvSales: 214,
  tips: 1_412,
  subscribersNew: 96,
  subscribersLost: 31,
}

export const funnel = [
  { stage: 'DMs sent', value: 3_420 },
  { stage: 'Replies', value: 1_986 },
  { stage: 'Offers sent', value: 782 },
  { stage: 'Paid', value: 214 },
]

export const topFans = [
  { name: 'Daniel R.', spend: 1_284, messages: 412 },
  { name: 'Sasha M.', spend: 962, messages: 308 },
  { name: 'Marc T.', spend: 811, messages: 226 },
  { name: 'Leo V.', spend: 690, messages: 512 },
  { name: 'Andre K.', spend: 604, messages: 148 },
]

/* ---------------- vault ---------------- */

export type VaultItem = {
  id: string
  title: string
  type: 'image' | 'video' | 'audio'
  level: 'L1' | 'L2' | 'L3' | 'L4'
  folder: string
  price: number | null
  used: boolean
  sentCount: number
  size: string
  tags: string[]
  date: string
  description: string
  offer: boolean
}

const v = (
  id: string,
  title: string,
  type: VaultItem['type'],
  level: VaultItem['level'],
  folder: string,
  price: number | null,
  used: boolean,
  sentCount: number,
  size: string,
  tags: string[],
  date: string,
  description: string,
  offer = false,
): VaultItem => ({
  id,
  title,
  type,
  level,
  folder,
  price,
  used,
  sentCount,
  size,
  tags,
  date,
  description,
  offer,
})

export const vaultItems: VaultItem[] = [
  v('V-104', 'Red silk, morning light', 'image', 'L2', 'Studio / December', 12, false, 0, '4.2 MB', ['silk', 'window', 'tease'], 'Dec 09', 'Sitting on the bed edge in red silk, window light from the left, face turned away.', true),
  v('V-103', 'Balcony, 3 minute clip', 'video', 'L3', 'Studio / December', 34, false, 0, '184 MB', ['balcony', 'night', 'clip'], 'Dec 09', 'Night clip on the balcony, city lights behind, slow pan from shoulders to knees.', true),
  v('V-102', 'Kitchen morning, set of 4', 'image', 'L2', 'Sets / Domestic', 22, true, 38, '11 MB', ['kitchen', 'set', 'candid'], 'Dec 08', 'Four frame set. Oversized shirt, coffee, close detail shots on hands and collarbone.', false),
  v('V-101', 'Voice note, goodnight', 'audio', 'L2', 'Voice / Library', null, true, 121, '0.9 MB', ['voice', 'free', 'goodnight'], 'Dec 07', 'Forty second voice note. Cloned voice, warm, slow. Reusable freebie.', false),
  v('V-100', 'Sheer, hallway mirror', 'image', 'L4', 'Studio / December', 48, false, 0, '5.8 MB', ['mirror', 'sheer', 'hallway'], 'Dec 07', 'Hallway mirror, sheer set, low light, full length. Marked explicit, subscribers only.', true),
  v('V-099', 'Hotel pool, late', 'video', 'L3', 'Sets / Travel', 55, true, 76, '240 MB', ['pool', 'hotel', 'travel'], 'Dec 06', 'Two minute pool clip, late evening, wet hair, no dialogue.', true),
  v('V-098', 'Stockings, detail', 'image', 'L3', 'Studio / Archive', 18, true, 92, '3.1 MB', ['detail', 'stockings'], 'Dec 05', 'Close detail, stockings and ankle. Works well as an opener teaser.', false),
  v('V-097', 'Boudoir series, 6 frames', 'image', 'L3', 'Sets / Boudoir', 40, false, 0, '18 MB', ['boudoir', 'set', 'film'], 'Dec 04', 'Six frame film grain series on the chaise. Best used as a paid set, not singles.', false),
  v('V-096', 'Gym, post workout', 'image', 'L1', 'Sets / Lifestyle', null, true, 210, '2.9 MB', ['gym', 'sfw', 'lifestyle'], 'Dec 03', 'Safe for work. Sports bra and leggings, mirror selfie. Used for feed posts and free teasers.', false),
  v('V-095', 'Behind the curtain, teaser', 'image', 'L2', 'Studio / December', null, true, 340, '3.4 MB', ['teaser', 'free', 'curtain'], 'Dec 02', 'Free teaser. Silhouette behind the curtain, nothing revealed. Best conversion on record.', false),
  v('V-094', 'Birthday set, 9 frames', 'image', 'L3', 'Sets / Events', 32, true, 44, '26 MB', ['birthday', 'set', 'party'], 'Nov 30', 'Nine frames from the birthday shoot. Cake, candles, small dress. Seasonal, repost in a year.', false),
  v('V-093', 'Shower, 4 minute clip', 'video', 'L4', 'Studio / Archive', 68, true, 51, '410 MB', ['shower', 'clip', 'explicit'], 'Nov 28', 'Four minute shower clip. Explicit. Never send without an interest signal first.', true),
  v('V-092', 'Sofa, Sunday', 'image', 'L2', 'Sets / Domestic', 14, true, 63, '4.0 MB', ['sofa', 'sunday', 'soft'], 'Nov 26', 'Soft Sunday sofa shot, oversized knit, no makeup note in the caption.', false),
  v('V-091', 'Airport lounge, candid', 'image', 'L1', 'Sets / Travel', null, true, 148, '3.2 MB', ['travel', 'candid', 'sfw'], 'Nov 24', 'Candid in the airport lounge, sunglasses, coffee. Safe for work, good for stories.', false),
  v('V-090', 'Late call, audio', 'audio', 'L3', 'Voice / Library', 9, false, 0, '1.6 MB', ['voice', 'call', 'audio'], 'Nov 22', 'Ninety second audio styled as a late night call. Reusable per fan with a name swap.', true),
  v('V-089', 'Silk robe, back turned', 'image', 'L3', 'Studio / December', 26, false, 0, '4.6 MB', ['silk', 'robe', 'back'], 'Nov 21', 'Back turned, robe slipping off one shoulder. Face not visible, so it works for any persona.', true),
  v('V-088', 'Bath, candles', 'image', 'L4', 'Studio / Archive', 44, true, 29, '6.2 MB', ['bath', 'candles', 'explicit'], 'Nov 19', 'Bath with candles, explicit. High price point, low volume. Use for VIP only.', true),
  v('V-087', 'Studio, contact sheet', 'image', 'L1', 'Studio / Archive', null, false, 0, '8.8 MB', ['contact', 'sheet', 'sfw'], 'Nov 18', 'Contact sheet of 12 safe frames used for carousel grouping tests.', false),
]

/* ---------------- fans ---------------- */

export type Fan = {
  id: string
  name: string
  handle: string
  status: 'Subscriber' | 'Expiring' | 'Expired' | 'Follower' | 'Trial'
  spend: number
  messages: number
  lastSeen: string
  online: boolean
  autopilot: boolean
  stage: 'Warming' | 'Building' | 'Engaged' | 'VIP'
  note: string
  tags: string[]
}

export const fans: Fan[] = [
  { id: 'F-1', name: 'Daniel R.', handle: 'danr_88', status: 'Subscriber', spend: 1_284, messages: 412, lastSeen: '2 min ago', online: true, autopilot: true, stage: 'VIP', note: 'Buys every Friday. Likes voice notes. Do not pitch anything under $30.', tags: ['whale', 'voice'] },
  { id: 'F-2', name: 'Sasha M.', handle: 'sasham', status: 'Subscriber', spend: 962, messages: 308, lastSeen: '12 min ago', online: true, autopilot: true, stage: 'VIP', note: 'Prefers photo sets to clips. Asked about a custom set last week.', tags: ['whale', 'custom'] },
  { id: 'F-3', name: 'Marc T.', handle: 'mtravel', status: 'Subscriber', spend: 811, messages: 226, lastSeen: '1 h ago', online: false, autopilot: true, stage: 'Engaged', note: 'Travels often, replies late at night. Timezone is CET.', tags: ['travel'] },
  { id: 'F-4', name: 'Leo V.', handle: 'leov', status: 'Expiring', spend: 690, messages: 512, lastSeen: '3 h ago', online: false, autopilot: true, stage: 'Engaged', note: 'Chats a lot, buys rarely. Keep replies short with him.', tags: ['chatty'] },
  { id: 'F-5', name: 'Andre K.', handle: 'andrek', status: 'Subscriber', spend: 604, messages: 148, lastSeen: '25 min ago', online: true, autopilot: false, stage: 'Building', note: 'Handles his own chats. Autopilot off by request.', tags: ['manual'] },
  { id: 'F-6', name: 'Tom H.', handle: 'tomh_uk', status: 'Trial', spend: 0, messages: 34, lastSeen: '40 min ago', online: true, autopilot: true, stage: 'Warming', note: 'Day 2 of a 3 day trial. No purchase yet.', tags: ['trial'] },
  { id: 'F-7', name: 'Ravi S.', handle: 'ravi.s', status: 'Follower', spend: 88, messages: 96, lastSeen: '5 h ago', online: false, autopilot: true, stage: 'Building', note: 'Follows but never subscribed. Asked about the price twice.', tags: ['price'] },
  { id: 'F-8', name: 'Jonas B.', handle: 'jonasb', status: 'Expired', spend: 210, messages: 187, lastSeen: '2 d ago', online: false, autopilot: true, stage: 'Building', note: 'Let the subscription lapse on Nov 28. In re-engagement sequence, step 2.', tags: ['lapsed'] },
  { id: 'F-9', name: 'Elliot P.', handle: 'elliotp', status: 'Subscriber', spend: 342, messages: 76, lastSeen: '8 min ago', online: true, autopilot: true, stage: 'Engaged', note: 'New this month. Responds to the teasing tone, not the direct one.', tags: ['new'] },
  { id: 'F-10', name: 'Nate C.', handle: 'natec', status: 'Subscriber', spend: 128, messages: 240, lastSeen: '1 d ago', online: false, autopilot: true, stage: 'Building', note: 'Asked for a discount twice. Pitch rules block repeat discounts for him.', tags: ['discount'] },
  { id: 'F-11', name: 'Owen D.', handle: 'owend', status: 'Expired', spend: 41, messages: 18, lastSeen: '6 d ago', online: false, autopilot: false, stage: 'Warming', note: 'Went quiet after one purchase. Re-engagement paused until the 12 day mark.', tags: ['quiet'] },
  { id: 'F-12', name: 'Kai L.', handle: 'kail', status: 'Subscriber', spend: 2_140, messages: 388, lastSeen: '1 min ago', online: true, autopilot: false, stage: 'VIP', note: 'Highest spend. Manual chats only, approval required for every offer.', tags: ['whale', 'manual'] },
]

/* ---------------- conversations ---------------- */

export type Message = {
  id: string
  from: 'fan' | 'ai' | 'human' | 'offer'
  text: string
  time: string
  price?: number
  meta?: string
}

export type Thread = {
  id: string
  fanId: string
  unread: number
  needs: 'ai' | 'approval' | 'human' | 'idle'
  status: string
  messages: Message[]
}

export const threads: Thread[] = [
  {
    id: 'T-1',
    fanId: 'F-1',
    unread: 0,
    needs: 'ai',
    status: 'AI replying, natural pace',
    messages: [
      { id: 'm1', from: 'fan', text: 'morning. still thinking about that balcony clip you mentioned', time: '9:02' },
      { id: 'm2', from: 'ai', text: 'you would be. I shot it at 2am in just the robe, the city was still awake', time: '9:04', meta: 'natural pace · 9.2s' },
      { id: 'm3', from: 'fan', text: 'can I see it', time: '9:05' },
      { id: 'm4', from: 'ai', text: 'since it is you. I kept the long version for people who actually watch them twice', time: '9:07', meta: 'buying signal detected' },
      { id: 'm5', from: 'offer', text: 'Balcony, 3 minute clip', time: '9:07', price: 34, meta: 'unlocked 12 times' },
    ],
  },
  {
    id: 'T-2',
    fanId: 'F-6',
    unread: 2,
    needs: 'ai',
    status: 'Trial, warming stage',
    messages: [
      { id: 'm1', from: 'fan', text: 'just joined. what do I get on here', time: '8:40' },
      { id: 'm2', from: 'ai', text: 'whatever I feel like posting that day, love. today it is the kitchen set', time: '8:41', meta: 'warming · short reply' },
      { id: 'm3', from: 'fan', text: 'is that included or paid', time: '8:46' },
    ],
  },
  {
    id: 'T-3',
    fanId: 'F-12',
    unread: 3,
    needs: 'approval',
    status: 'Offer drafted, needs review',
    messages: [
      { id: 'm1', from: 'fan', text: 'the bath one. how much', time: '9:20' },
      { id: 'm2', from: 'ai', text: 'I do not send that one often. $44 and it stays between us', time: '9:21', meta: 'draft, above $20 threshold' },
    ],
  },
  {
    id: 'T-4',
    fanId: 'F-8',
    unread: 0,
    needs: 'human',
    status: 'Escalated: asked about AI',
    messages: [
      { id: 'm1', from: 'fan', text: 'honest question, am I talking to you or a bot', time: '7:58' },
      { id: 'm2', from: 'ai', text: '', time: '7:58', meta: 'held: escalation rule' },
    ],
  },
  {
    id: 'T-5',
    fanId: 'F-3',
    unread: 0,
    needs: 'idle',
    status: 'Re-engagement step 1 sent',
    messages: [
      { id: 'm1', from: 'ai', text: 'you went quiet on me. I am not mad, just taking notes', time: '22:14', meta: 'quiet fan sequence · opener: curiosity' },
    ],
  },
  {
    id: 'T-6',
    fanId: 'F-9',
    unread: 0,
    needs: 'ai',
    status: 'AI replying, fast pace',
    messages: [
      { id: 'm1', from: 'fan', text: 'that curtain teaser is unfair', time: '9:32' },
      { id: 'm2', from: 'ai', text: 'that is the point. the full set is not blurry though', time: '9:32', meta: 'fast · 7.4s' },
      { id: 'm3', from: 'human', text: 'want me to send it to you now?', time: '9:34', meta: 'you · manual takeover' },
    ],
  },
]

/* ---------------- posting ---------------- */

export type Post = {
  id: string
  day: number
  time: string
  title: string
  audience: 'Public' | 'Subscribers' | 'Followers' | 'Trial'
  price: number | null
  state: 'scheduled' | 'posted' | 'draft'
  byAI: boolean
  likes?: number
  comments?: number
  revenue?: number
}

export const posts: Post[] = [
  { id: 'P-1', day: 1, time: '21:00', title: 'Kitchen morning, frame 1', audience: 'Public', price: null, state: 'posted', byAI: false, likes: 812, comments: 64, revenue: 0 },
  { id: 'P-2', day: 2, time: '20:30', title: 'Behind the curtain teaser', audience: 'Public', price: null, state: 'posted', byAI: true, likes: 1_244, comments: 118, revenue: 0 },
  { id: 'P-3', day: 4, time: '22:00', title: 'Boudoir set, opener', audience: 'Subscribers', price: 12, state: 'posted', byAI: true, likes: 604, comments: 41, revenue: 388 },
  { id: 'P-4', day: 5, time: '21:15', title: 'Sofa, Sunday', audience: 'Subscribers', price: 14, state: 'posted', byAI: true, likes: 522, comments: 37, revenue: 296 },
  { id: 'P-5', day: 6, time: '19:45', title: 'Airport lounge candid', audience: 'Public', price: null, state: 'posted', byAI: false, likes: 690, comments: 52, revenue: 0 },
  { id: 'P-6', day: 7, time: '23:00', title: 'Hotel pool clip', audience: 'Subscribers', price: 55, state: 'posted', byAI: true, likes: 388, comments: 61, revenue: 715 },
  { id: 'P-7', day: 8, time: '20:00', title: 'Stockings detail', audience: 'Subscribers', price: 18, state: 'posted', byAI: true, likes: 455, comments: 29, revenue: 342 },
  { id: 'P-8', day: 9, time: '21:30', title: 'Silk robe, back turned', audience: 'Subscribers', price: 26, state: 'posted', byAI: true, likes: 611, comments: 48, revenue: 494 },
  { id: 'P-9', day: 10, time: '21:40', title: 'Late call, audio teaser', audience: 'Subscribers', price: null, state: 'scheduled', byAI: true },
  { id: 'P-10', day: 11, time: '20:20', title: 'Hallway mirror, subscribers only', audience: 'Subscribers', price: 48, state: 'scheduled', byAI: true },
  { id: 'P-11', day: 12, time: '19:30', title: 'Gym, post workout', audience: 'Public', price: null, state: 'scheduled', byAI: false },
  { id: 'P-12', day: 13, time: '22:10', title: 'Birthday set, reward', audience: 'Trial', price: null, state: 'draft', byAI: true },
  { id: 'P-13', day: 14, time: '21:00', title: 'Balcony clip, full', audience: 'Subscribers', price: 34, state: 'scheduled', byAI: true },
  { id: 'P-14', day: 16, time: '20:45', title: 'Sunday reset, soft set', audience: 'Subscribers', price: 16, state: 'scheduled', byAI: true },
  { id: 'P-15', day: 18, time: '21:20', title: 'Year end set, 9 frames', audience: 'Subscribers', price: 40, state: 'scheduled', byAI: true },
]

export const timeSlots = [
  { day: 'Mon', slots: ['20:00', '22:10'] },
  { day: 'Tue', slots: ['19:45'] },
  { day: 'Wed', slots: ['20:30', '23:00'] },
  { day: 'Thu', slots: ['21:00'] },
  { day: 'Fri', slots: ['21:15', '22:40'] },
  { day: 'Sat', slots: ['11:00', '20:00'] },
  { day: 'Sun', slots: ['20:45'] },
]

/* ---------------- storefront ---------------- */

export type ShopItem = {
  id: string
  title: string
  price: number | null
  style: 'full' | 'locked' | 'splash' | 'polaroid' | 'veil'
  category: 'Photos' | 'Videos' | 'Audio'
  views: number
  requests: number
  state: 'Published' | 'Draft'
  cover: number
}

export const shopItems: ShopItem[] = [
  { id: 'S-1', title: 'The Balcony Clip', price: 34, style: 'locked', category: 'Videos', views: 1_842, requests: 96, state: 'Published', cover: 0 },
  { id: 'S-2', title: 'Silk, 12 Frames', price: 26, style: 'splash', category: 'Photos', views: 1_204, requests: 71, state: 'Published', cover: 2 },
  { id: 'S-3', title: 'Boudoir, Film Set', price: 40, style: 'veil', category: 'Photos', views: 986, requests: 58, state: 'Published', cover: 4 },
  { id: 'S-4', title: 'Goodnight, Voice Note', price: null, style: 'polaroid', category: 'Audio', views: 640, requests: 132, state: 'Published', cover: 6 },
  { id: 'S-5', title: 'Hotel Pool, Late', price: 55, style: 'full', category: 'Videos', views: 1_512, requests: 84, state: 'Published', cover: 1 },
  { id: 'S-6', title: 'Year End Set', price: 40, style: 'locked', category: 'Photos', views: 0, requests: 0, state: 'Draft', cover: 3 },
]

/* ---------------- offers, drops, scripts ---------------- */

export type Offer = {
  id: string
  name: string
  price: number
  media: number
  folder: string
  sold: number
  revenue: number
  unlockRate: number
  state: 'Live' | 'Paused'
  teaser: string
}

export const offers: Offer[] = [
  { id: 'O-1', name: 'The Balcony Clip', price: 34, media: 1, folder: 'Studio / December', sold: 38, revenue: 1_292, unlockRate: 41, state: 'Live', teaser: 'Blurred first frame with the city behind' },
  { id: 'O-2', name: 'Boudoir Film Set', price: 40, media: 6, folder: 'Sets / Boudoir', sold: 22, revenue: 880, unlockRate: 28, state: 'Live', teaser: 'One free frame from the set' },
  { id: 'O-3', name: 'Hotel Pool, Late', price: 55, media: 1, folder: 'Sets / Travel', sold: 13, revenue: 715, unlockRate: 22, state: 'Live', teaser: 'Half second loop' },
  { id: 'O-4', name: 'Shower Clip, VIP', price: 68, media: 1, folder: 'Studio / Archive', sold: 9, revenue: 612, unlockRate: 34, state: 'Paused', teaser: 'No teaser, VIP only' },
  { id: 'O-5', name: 'Silk Robe Single', price: 26, media: 1, folder: 'Studio / December', sold: 19, revenue: 494, unlockRate: 31, state: 'Live', teaser: 'Crop above the shoulder' },
]

export const drops = [
  { id: 'D-1', name: 'December archive', audience: 'Engaged fans, 30 days', items: 9, queued: 'Dec 14, 20:00', sent: 41, revenue: 806 },
  { id: 'D-2', name: 'Year end set', audience: 'Subscribers spending $100+', items: 3, queued: 'Dec 31, 21:00', sent: 0, revenue: 0 },
]

export const scripts = [
  { id: 'SC-1', name: 'Balcony, curiosity hook', steps: 4, started: 214, completed: 138, paid: 61, revenue: 2_074, state: 'Live' },
  { id: 'SC-2', name: 'Trial to first buy', steps: 3, started: 402, completed: 244, paid: 88, revenue: 1_056, state: 'Live' },
  { id: 'SC-3', name: 'Lapsed subscriber return', steps: 3, started: 96, completed: 52, paid: 14, revenue: 476, state: 'Draft' },
]

/* ---------------- campaigns ---------------- */

export const dmQueue = [
  { id: 'Q-1', name: 'Weekend set, 40% off first buy', audience: 'Non-renewing subscribers · 312', at: 'Today 21:00', state: 'Scheduled' },
  { id: 'Q-2', name: 'New balcony clip', audience: 'Spent over $50 · 148', at: 'Tomorrow 20:30', state: 'Scheduled' },
  { id: 'Q-3', name: 'Trial day 2 nudge', audience: 'Free trial · 64', at: 'Sent 09:00', state: 'Sent' },
  { id: 'Q-4', name: 'Year end bundle', audience: 'VIP · 22', at: 'Failed 07:40', state: 'Failed' },
]

export const dmPerformance = {
  sent: 4_812,
  openRate: 68.4,
  purchaseRate: 6.2,
  revenue: 9_136,
  unsent: 12,
}

export const quietSequence = [
  { step: 'After 12 hours', messages: '1', fans: 84, open: 62 },
  { step: 'After 2 days', messages: '1', fans: 148, open: 71 },
  { step: 'After 7 days', messages: '2', fans: 96, open: 48 },
  { step: 'After 12 days', messages: '2', fans: 41, open: 22 },
]

/* ---------------- persona ---------------- */

export const persona = {
  name: 'Mira Vale',
  age: 26,
  location: 'Lisbon',
  job: 'Photographer, part time gallery assistant',
  traits: ['dry humour', 'slow to warm', 'notices details', 'hates being rushed'],
  bio: 'Shoots film, works nights, keeps a plant she nearly killed twice. Flirts by being unimpressed, then very impressed.',
  tone: 'Warm, low key, teasing',
  emoji: 'Rare, 1 per 3 messages',
  length: 'Short (1 to 2 lines)',
  energy: 'Calm',
  caps: 'Sentence case, never all caps',
  examples: [
    { q: 'Do you miss me?', a: 'I noticed you were gone. That is all you get.' },
    { q: 'What are you doing?', a: 'Nothing worth telling you. Yet.' },
    { q: 'Send me something?', a: 'Ask nicer and I might. Might.' },
  ],
  rules: [
    'Never share a phone number, email, link or any off-platform contact.',
    'Never claim to be a person when asked directly: hand the chat to Mira.',
    'One pitch. If they say no, drop it for the rest of the day.',
    'Never re-pitch content the fan already bought.',
    'Never argue. If they get angry, stop and escalate.',
    'Stay in the Lisbon timezone. Do not claim to be awake at 4am local.',
  ],
  memory: 'Daniel asked about a custom set. Sasha prefers photos. Marc is in CET and replies at night.',
  readiness: 8.4,
}

/* ---------------- control ---------------- */

export const checklist = [
  { state: 'done' as const, title: 'Fanvue account connected', body: 'API only. OAuth granted: chats, media, posts and insights. No password is shared.', action: 'Manage' },
  { state: 'done' as const, title: 'Persona ready', body: 'Readiness 8.4 of 10. Voice examples and rules saved.', action: 'Edit' },
  { state: 'done' as const, title: 'Vault synced', body: '18 items, 21 minutes ago. 2 items removed on Fanvue, hidden here.', action: 'Review' },
  { state: 'warn' as const, title: '2 offers are paused', body: 'Shower Clip and Year End Bundle are paused and will not send.', action: 'Resume' },
  { state: 'done' as const, title: 'Paid content sells inside Fanvue', body: 'PPV messages carry the price and Fanvue takes the payment. This app charges creators nothing.', action: 'Review' },
  { state: 'done' as const, title: 'Reply engine on', body: '214 chats in autopilot. Approval over $20.', action: 'Settings' },
  { state: 'todo' as const, title: 'AI disclosure not set', body: 'Nothing is sent to fans when they ask if they are talking to AI.', action: 'Set up' },
]

export const blocking = [
  { title: 'No offer sent in 3 chat(s)', link: 'Open chats', tone: 'warn' as const },
  { title: '7 vault items have no tags', link: 'Tag items', tone: 'warn' as const },
  { title: 'Master switch is on, but 4 chats are paused by hand', link: 'See chats', tone: 'none' as const },
  { title: 'Quiet fan sequence is off', link: 'Turn on', tone: 'none' as const },
]

export const activity = [
  { id: 'a1', who: 'Daniel R.', line: 'unlocked The Balcony Clip', amount: 34, time: '2 min ago', kind: 'sale' as const },
  { id: 'a2', who: 'AI', line: 'drafted an offer for Kai L. and is waiting for your review', amount: null, time: '8 min ago', kind: 'review' as const },
  { id: 'a3', who: 'Jonas B.', line: 'asked if he is talking to AI. Chat held and handed to you', amount: null, time: '21 min ago', kind: 'escalation' as const },
  { id: 'a4', who: 'Elliot P.', line: 'bought Boudoir Film Set', amount: 40, time: '34 min ago', kind: 'sale' as const },
  { id: 'a5', who: 'Vault', line: 'sync finished: 3 added, 1 updated, 2 hidden', amount: null, time: '41 min ago', kind: 'system' as const },
  { id: 'a6', who: 'Tom H.', line: 'started a free trial from the curtain teaser', amount: null, time: '1 h ago', kind: 'growth' as const },
  { id: 'a7', who: 'AI', line: 'sent a second short reply to Marc T. after 9s', amount: null, time: '1 h ago', kind: 'ai' as const },
  { id: 'a8', who: 'Mass DM', line: 'Trial day 2 nudge went out to 64 fans', amount: null, time: '2 h ago', kind: 'send' as const },
]

/* ---------------- feature coverage ----------------
   One row per line of the v1 feature list: module | feature |
   Fanvue API support | screen in this app.
   ---------------------------------------------------- */

const coverageRaw = `
Storefront|Shareable shop page at /shop/handle|Not needed|Storefront
Storefront|Locked teaser tile grid|Not needed|Storefront
Storefront|Unlock or Request buttons|Yes|Storefront
Storefront|PPV delivery in fan DMs|Yes|Storefront
Storefront|Item editor|Not needed|Storefront
Storefront|Tile styles|Not needed|Storefront
Storefront|Cover and preview images|Not needed|Storefront
Storefront|Private deliverables|Yes|Storefront
Storefront|Live fan preview|Not needed|Storefront
Storefront|Item dashboard|Not needed|Storefront
Storefront|Checkout readiness check|Yes|Storefront
Storefront|Sales page and funnel|Yes|Storefront
Storefront|Brand settings|Not needed|Settings
Storefront|Request message template|Yes|Storefront
Vault|Sync and upload media|Yes|Vault
Vault|AI categorising and descriptions|Partial|Vault
Vault|Browse, search and filter|Yes|Vault
Vault|PPV prices per item|Not needed|Vault
Vault|Vault price index|No|Out of scope
Vault|AI context description per file|Not needed|Vault
Vault|Search by title, filename or description|Not needed|Vault
Vault|Times-sent count per file|Not needed|Vault
Vault|Sync report that keeps sales history|Yes|Vault
Vault|Delete media from the list|Yes|Vault
Vault|Per-item AI switch, price and tags|Not needed|Vault
Vault|Selling, requested and missing tags|Not needed|Out of scope
Posting|Calendar and list views|Yes|Posting
Posting|Sent archive|Yes|Posting
Posting|Bulk upload and schedule|Yes|Posting
Posting|AI captions in your voice|Not needed|Posting
Posting|Posting time slots|Not needed|Posting
Posting|Default audience and price|Yes|Posting
Posting|AI scheduler wizard|Yes|Posting
Posting|Carousel grouping|Yes|Posting
Posting|Autonomous or approve mode|Not needed|Posting
Posting|Auto-repost|Yes|Posting
Posting|Follower visibility rule|Yes|Posting
Posting|AI comment replies|Yes|Posting
Posting|Stories, polls, pins|Yes|Posting
Posting|Feed planner from character's day|Yes|Posting
Mass DMs|Performance dashboard|Yes|Campaigns
Mass DMs|Composer with AI options|Yes|Campaigns
Mass DMs|Queue and scheduled list|Yes|Campaigns
Mass DMs|Auto-DM on traffic patterns|Partial|Campaigns
Mass DMs|Send time slots|Not needed|Campaigns
Mass DMs|Audience include and exclude lists|Yes|Campaigns
Mass DMs|Tone of voice and auto-unsend|Yes|Campaigns
AI chat|24/7 replies in persona|Yes|Inbox
AI chat|Guard checks|Not needed|Inbox
AI chat|Human-like pacing|Yes|Inbox
AI chat|Away delay and offline hours|Not needed|Inbox
AI chat|Conversation context|Yes|Inbox
AI chat|Reads fan photos and videos|Yes|Inbox
AI chat|Relationship stages|Not needed|Fans
AI chat|Long-term fan memory|Not needed|Inbox
AI chat|Optional second short reply|Yes|Inbox
AI chat|Send content on request|Yes|Inbox
AI chat|38 languages|Not needed|Inbox
AI chat|Voice notes in cloned voice|Partial|Inbox
AI chat|Account and conversation reply switches|Not needed|Inbox
AI chat|Memory depth and reply delay|Not needed|Inbox
AI chat|Weekly active hours|Not needed|Inbox
AI chat|Understands fan voice notes|Partial|Inbox
AI chat|Skip creator accounts|Yes|Inbox
Persona|Persona profile|Not needed|Persona
Persona|Writing style controls|Not needed|Persona
Persona|Training examples|Not needed|Persona
Persona|Many personalities with rating|Not needed|Persona
Persona|Import character bio|Not needed|Persona
Persona|Life planner|Not needed|Persona
Persona|Photo stories|Yes|Persona
Persona|Persona templates|Not needed|Persona
Persona|Detailed creator profile|Not needed|Persona
Persona|Model, temperature and reply length|Not needed|Persona
Persona|Different persona and rules per audience|Not needed|Persona
Sales|Sales strategies|Not needed|Sales
Sales|Buying signal detection and auto PPV|Yes|Inbox
Sales|Per-fan pricing|Yes|Sales
Sales|PPV offer templates|Yes|Sales
Sales|Offer gating|Not needed|Sales
Sales|Pitch rules|Not needed|Sales
Sales|Content drops|Yes|Sales
Sales|Funnels|Not needed|Sales
Sales|Bundles and storylines|Not needed|Sales
Sales|Custom request negotiation|Partial|Inbox
Sales|PPV campaign builder|Yes|Sales
Sales|Smart starter pricing|Not needed|Sales
Sales|Offer safety limits|Not needed|Sales
Sales|Automation mode|Not needed|Sales
Sales|Fan-facing price menu|Yes|Sales
Sales|Content drop rules and warnings|Yes|Sales
Sales|Auto-built funnels|Yes|Sales
Sales|Ask for tips after a purchase|Yes|Sales
Scripts|Step-by-step script builder|Yes|Campaigns
Scripts|Script matching context|Not needed|Campaigns
Scripts|Script timing and locks|Not needed|Campaigns
Scripts|Script funnel and live runs|Not needed|Campaigns
Playground|Sandbox chat test|Yes|Playground
Playground|Simulated AI fan|Not needed|Playground
Control|Approval modes|Not needed|Settings
Control|Review queue|Yes|Inbox
Control|Manual takeover|Yes|Inbox
Control|Control deck|Not needed|Overview
Control|Conversation rules|Not needed|Persona
Control|Escalation to creator|Not needed|Inbox
Control|Nudges|Not needed|Settings
Control|Rules on fan metrics|Not needed|Inbox
Control|Per-fan overrides|Yes|Fans
Control|SFW, teasing, NSFW levels|Not needed|Vault
Control|Help assistant|Not needed|Overview
Control|Telegram alerts and daily briefing|Not needed|Settings
Control|Priority queue and shortcuts|Yes|Inbox
Control|Per-fan chat tools|Not needed|Inbox
Control|What is blocking sales checklist|Not needed|Overview
Control|Scheduled assistant jobs|Not needed|Settings
Control|Goal presets|Not needed|Overview
Control|Browser and email notifications|Yes|Settings
Re-engagement|Quiet fan sequences|Yes|Campaigns
Re-engagement|Repeat and limits|Not needed|Campaigns
Re-engagement|Opener strategies|Not needed|Campaigns
Re-engagement|Free teaser library|Yes|Campaigns
Re-engagement|Preview, approval and status|Not needed|Campaigns
Re-engagement|Online fan nudges|Partial|Campaigns
Re-engagement|Nudge limits|Yes|Campaigns
Re-engagement|Online and gone-quiet sweeps|Yes|Campaigns
Fans|Fan list and filters|Yes|Fans
Fans|Fan value scoring|Yes|Fans
Fans|AI cost per fan and daily caps|Not needed|Fans
Fans|Unified inbox|Yes|Inbox
Fans|Memory suggestions queue|Not needed|Fans
Fans|Choose who AI may answer|Yes|Inbox
Fans|Fan table with spend and presence|Yes|Fans
Fans|Loyalty tiers and risk scores|Not needed|Fans
Analytics|Overview dashboard|Yes|Overview
Analytics|Top 10 fans|Yes|Analytics
Analytics|Trends and projections|Yes|Analytics
Analytics|Post analytics|Yes|Analytics
Analytics|Revenue attribution|Partial|Analytics
Analytics|Retention and unsubscribe reasons|Yes|Analytics
Analytics|AI revenue dashboard|Yes|Analytics
Analytics|Live activity feed and health counts|Yes|Overview
Analytics|Net revenue overview|Yes|Analytics
Analytics|Stated attribution windows|Not needed|Analytics
Analytics|Creator league leaderboard|No|Out of scope
Collabs (SFS)|Creator discovery|No|Out of scope
Collabs (SFS)|Requests and auto-scheduled swaps|No|Out of scope
Collabs (SFS)|Weekly availability and reminders|Not needed|Out of scope
Collabs (SFS)|SFS profile and promo assets|Not needed|Out of scope
Collabs (SFS)|Favourites and history|Not needed|Out of scope
Accounts|Multiple creator accounts|Yes|Settings
Accounts|Team roles|Yes|Settings
Accounts|Connection test and disconnect|Yes|Settings
Accounts|Dark mode|Not needed|Settings
Accounts|Connection tracker|Yes|Settings
Other channels|Telegram business bot|Not needed|Out of scope
Other channels|X outreach|Not needed|Out of scope
Other channels|Link-in-bio page|Not needed|Out of scope
AI providers|Standard AI services|Not needed|Settings
AI providers|OpenAI-compatible endpoints|Not needed|Settings
AI studio|Consistent character builder|Not needed|Out of scope
AI studio|Image and video models|Not needed|Out of scope
AI studio|Plain-English creation agent|Not needed|Out of scope
AI studio|Talking video, motion control, reel cloning|Not needed|Out of scope
AI studio|Publish straight to Fanvue|Yes|Out of scope
AI studio|Tool access for AI assistants (MCP)|Not needed|Out of scope
Safety and listing|AI disclosure to fans|Not needed|Settings
Safety and listing|Content moderation|Partial|Settings
Safety and listing|Fanvue Payments for paid features|Yes|Settings
Safety and listing|Fanvue builder SDK|Yes|Settings
Safety and listing|Hosted site and legal pages|Not needed|Settings
Safety and listing|Reviewer access and minimal permissions|Yes|Settings
Safety and listing|Fans are never sent off Fanvue|Not needed|Persona
Safety and listing|Label and watermark AI content|Not needed|Vault
Setup|One-click first draft|Yes|Overview
Setup|Readiness checklist before start|Not needed|Overview
Setup|Goal picker and setup reminders|Not needed|Overview
Setup|Simple and Advanced views|Not needed|Settings
`

export type FeatureRow = { module: string; feature: string; support: string; screen: string }

export const featureRows: FeatureRow[] = coverageRaw
  .trim()
  .split('\n')
  .map((line) => {
    const [module, feature, support, screen] = line.split('|')
    return { module, feature, support, screen }
  })

export const modules = Array.from(new Set(featureRows.map((r) => r.module)))

/* how far each screen goes in this prototype */
export const screenState: Record<string, string> = {
  Overview: 'Full screen',
  Inbox: 'Full screen',
  Storefront: 'Full screen',
  Vault: 'Full screen',
  Posting: 'Full screen',
  Campaigns: 'Full screen',
  Sales: 'Full screen',
  Fans: 'Full screen',
  Persona: 'Full screen',
  Analytics: 'Full screen',
  Settings: 'Full screen',
  Playground: 'Full screen',
  Coverage: 'This page',
  'Out of scope': 'Not in v1',
}
