/* Rankd: the fan score, built only from facts Fanvue returns to this app.
   Fanvue does not return spend yet, so no spend figure is added here.
   The tier settings are this console's own switches: they change nothing on
   Fanvue, and sending is not wired. */

import { useMemo, useState } from 'react'
import { RefreshCw, Search, RotateCcw } from 'lucide-react'
import {
  Avatar,
  Badge,
  Btn,
  Empty,
  PageHead,
  Panel,
  Pills,
  Stat,
} from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { timeAgo, useLive, type ChatList, type ChatSummary } from '../live'
import { membershipOf, useMemberships } from '../membership'
import { go } from '../nav'

export type Tier =
  | 'Elite'
  | 'Diamond'
  | 'Platinum'
  | 'Gold'
  | 'Silver'
  | 'Bronze'
  | 'Placement'
  | 'Unranked'

type Posture = 'Soft' | 'Warm' | 'Direct'

type TierSetting = { share: number; delay: number; posture: Posture }
type TierSettings = Record<Tier, TierSetting>

/* Highest first. The share and the delay are sample figures: this app has no
   rate card from Fanvue, so they are the console's own settings. */
export const TIERS: {
  name: Tier
  meaning: string
  share: number
  delay: number
  posture: Posture
}[] = [
  {
    name: 'Elite',
    meaning: 'Top spender, online now, no unread message.',
    share: 150,
    delay: 3,
    posture: 'Soft',
  },
  { name: 'Diamond', meaning: 'Top spender, online now.', share: 140, delay: 5, posture: 'Soft' },
  { name: 'Platinum', meaning: 'Top spender, no unread message.', share: 130, delay: 8, posture: 'Warm' },
  { name: 'Gold', meaning: 'Top spender. Fanvue sets this flag.', share: 120, delay: 12, posture: 'Warm' },
  { name: 'Silver', meaning: 'In a custom list on Fanvue.', share: 110, delay: 20, posture: 'Warm' },
  { name: 'Bronze', meaning: 'Has an unread message.', share: 100, delay: 30, posture: 'Direct' },
  { name: 'Placement', meaning: 'Has a last message, and no other signal.', share: 95, delay: 45, posture: 'Direct' },
  { name: 'Unranked', meaning: 'A new chat with nothing to score yet.', share: 90, delay: 60, posture: 'Direct' },
]

const TIER_ORDER = new Map(TIERS.map((t, i) => [t.name, i]))

export const tierOf = (chat: ChatSummary): Tier => {
  const top = chat.user.isTopSpender
  const unread = chat.unreadMessagesCount > 0
  if (top && chat.online && !unread) return 'Elite'
  if (top && chat.online) return 'Diamond'
  if (top && !unread) return 'Platinum'
  if (top) return 'Gold'
  if (chat.customLists?.length) return 'Silver'
  if (unread) return 'Bronze'
  if (chat.lastMessage || chat.lastMessageAt) return 'Placement'
  return 'Unranked'
}

/* The facts that put a fan in a tier. Each one comes from Fanvue. */
export const tierFacts = (chat: ChatSummary): string[] => {
  const facts: string[] = []
  facts.push(chat.user.isTopSpender ? 'Top spender' : 'Not a top spender')
  facts.push(
    chat.online
      ? 'Online now'
      : chat.lastSeenAt
        ? `Seen ${timeAgo(chat.lastSeenAt)}`
        : 'No last seen time',
  )
  facts.push(
    chat.unreadMessagesCount > 0
      ? `${chat.unreadMessagesCount} unread message${chat.unreadMessagesCount === 1 ? '' : 's'}`
      : 'No unread message',
  )
  if (chat.customLists?.length) facts.push(`List: ${chat.customLists.map((l) => l.name).join(', ')}`)
  return facts
}

const nameOf = (chat: ChatSummary) => chat.user.displayName || chat.user.nickname || chat.user.handle
const dash = '—'

const STORE_KEY = 'backstage.rankd'

function defaultSettings(): TierSettings {
  return Object.fromEntries(
    TIERS.map((t) => [t.name, { share: t.share, delay: t.delay, posture: t.posture }]),
  ) as TierSettings
}

function loadSettings(): TierSettings {
  const base = defaultSettings()
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Record<string, unknown> | null
    if (!saved || typeof saved !== 'object') return base
    for (const tier of TIERS) {
      const entry = saved[tier.name] as Partial<TierSetting> | undefined
      if (!entry) continue
      base[tier.name] = {
        share: Number(entry.share) > 0 ? Number(entry.share) : tier.share,
        delay: Number(entry.delay) >= 0 ? Number(entry.delay) : tier.delay,
        posture:
          entry.posture === 'Soft' || entry.posture === 'Warm' || entry.posture === 'Direct'
            ? entry.posture
            : tier.posture,
      }
    }
  } catch {
    /* no saved settings: the sample figures stand */
  }
  return base
}

export default function Rankd() {
  const [filter, setFilter] = useState<'all' | Tier>('all')
  const [query, setQuery] = useState('')
  const [settings, setSettings] = useState<TierSettings>(loadSettings)

  const chats = useLive<ChatList>('/api/chats?size=50')
  const list = useMemo(() => chats.data?.data ?? [], [chats.data])
  const plans = useMemberships(list.map((chat) => chat.user.uuid))

  /* The plan and the reply level, written as one line for the table. */
  const planLine = (chat: ChatSummary) => {
    const plan = membershipOf(chat.user.uuid, plans.byUuid, plans.statuses)
    return `Plan: ${plan.type} · AI level: ${plan.level}`
  }

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return [...list]
      .filter((chat) => (filter === 'all' ? true : tierOf(chat) === filter))
      .filter((chat) => {
        if (!needle) return true
        return (
          nameOf(chat).toLowerCase().includes(needle) ||
          chat.user.handle.toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => {
        const tier = (TIER_ORDER.get(tierOf(a)) ?? 9) - (TIER_ORDER.get(tierOf(b)) ?? 9)
        if (tier !== 0) return tier
        return new Date(b.lastSeenAt ?? 0).getTime() - new Date(a.lastSeenAt ?? 0).getTime()
      })
  }, [list, filter, query])

  const counts = useMemo(() => {
    const out = Object.fromEntries(TIERS.map((t) => [t.name, 0])) as Record<Tier, number>
    for (const chat of list) out[tierOf(chat)] += 1
    return out
  }, [list])

  const ranked = list.length - counts.Unranked

  const setTier = (tier: Tier, patch: Partial<TierSetting>) => {
    setSettings((current) => {
      const next = { ...current, [tier]: { ...current[tier], ...patch } }
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(next))
      } catch {
        /* the change still holds for this window */
      }
      return next
    })
  }

  const reset = () => {
    const next = defaultSettings()
    setSettings(next)
    try {
      localStorage.removeItem(STORE_KEY)
    } catch {
      /* nothing saved, nothing to remove */
    }
  }

  return (
    <div className="page">
      <PageHead
        title="Rankd"
        lede="Every fan gets a score and a tier. The score uses the facts Fanvue returns to this app."
        actions={
          <Btn
            variant="line"
            icon={<RefreshCw size={14} />}
            onClick={chats.reload}
            disabled={chats.loading}
          >
            {chats.loading ? 'Reading Fanvue' : 'Refresh from Fanvue'}
          </Btn>
        }
      />

      <div className="stack" style={{ marginBottom: 16 }}>
        <ApiNotice loading={chats.loading} error={chats.error} reload={chats.reload} what="fans" />
      </div>

      <Panel>
        <div className="statgrid">
          <Stat label="Fans with a chat" value={String(list.length)} note="One row for each Fanvue conversation." />
          <Stat label="Ranked" value={String(ranked)} note="Fans with at least one signal." />
          <Stat label="Unranked" value={String(counts.Unranked)} note="New chats with nothing to score yet." />
          <Stat
            label="Top spenders"
            value={String(list.filter((c) => c.user.isTopSpender).length)}
            note="The flag Fanvue sets on a fan."
          />
        </div>
      </Panel>

      <div style={{ marginTop: 16 }}>
        <Panel
          title="Tiers"
          hint="The share and the delay are sample figures. They are this console's settings, not a Fanvue rate card."
        >
          <div className="stack" style={{ gap: 0 }}>
            {TIERS.map((tier) => {
              const setting = settings[tier.name]
              return (
                <div
                  key={tier.name}
                  className="row row--between row--wrap"
                  style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)', gap: 10 }}
                >
                  <div className="row" style={{ gap: 10, minWidth: 220 }}>
                    <Badge tone={tier.name === 'Elite' || tier.name === 'Diamond' ? 'gilt' : 'quiet'}>
                      {tier.name}
                    </Badge>
                    <div>
                      <div style={{ fontSize: 13 }}>{tier.meaning}</div>
                      <div className="meta">
                        {counts[tier.name]} fan{counts[tier.name] === 1 ? '' : 's'} in this tier
                      </div>
                    </div>
                  </div>
                  <div className="row row--wrap" style={{ gap: 8 }}>
                    <span className="meta">Pays</span>
                    <input
                      className="input input--sm"
                      type="number"
                      min="50"
                      max="300"
                      style={{ width: 74 }}
                      value={setting.share}
                      onChange={(e) => setTier(tier.name, { share: Number(e.target.value) })}
                      aria-label={`${tier.name} price share`}
                    />
                    <span className="meta">%</span>
                    <span className="meta">answer in</span>
                    <input
                      className="input input--sm"
                      type="number"
                      min="0"
                      max="600"
                      style={{ width: 66 }}
                      value={setting.delay}
                      onChange={(e) => setTier(tier.name, { delay: Number(e.target.value) })}
                      aria-label={`${tier.name} reply delay in seconds`}
                    />
                    <span className="meta">s</span>
                    <select
                      className="select select--sm"
                      value={setting.posture}
                      onChange={(e) => setTier(tier.name, { posture: e.target.value as Posture })}
                      aria-label={`${tier.name} selling posture`}
                      style={{ width: 92 }}
                    >
                      <option>Soft</option>
                      <option>Warm</option>
                      <option>Direct</option>
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="row row--between" style={{ marginTop: 12 }}>
            <span className="hint" style={{ margin: 0 }}>
              The share is what a fan in this tier pays against the item price. {settings.Bronze.share}% is the
              base.
            </span>
            <Btn size="sm" variant="line" icon={<RotateCcw size={13} />} onClick={reset}>
              Reset to sample
            </Btn>
          </div>
        </Panel>
      </div>

      <div className="row row--between row--wrap" style={{ margin: '18px 0 12px', gap: 10 }}>
        <Pills
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all' as const, label: `All ${list.length}` },
            ...TIERS.map((tier) => ({
              value: tier.name as 'all' | Tier,
              label: `${tier.name} ${counts[tier.name]}`,
            })),
          ]}
        />
        <div className="search">
          <Search size={14} />
          <input
            className="input input--sm"
            placeholder="Name or handle"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search fans"
          />
        </div>
      </div>

      <Panel flush>
        <table className="table">
          <thead>
            <tr>
              <th>Fan</th>
              <th>Tier</th>
              <th>Why</th>
              <th>Last seen</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((chat) => (
              <tr key={chat.user.uuid}>
                <td>
                  <div className="table__cell">
                    <Avatar name={nameOf(chat)} size="sm" />
                    <div style={{ minWidth: 0 }}>
                      <div className="table__name">{nameOf(chat)}</div>
                      <div className="table__sub">@{chat.user.handle}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <Badge
                    tone={tierOf(chat) === 'Elite' || tierOf(chat) === 'Diamond' ? 'gilt' : 'quiet'}
                  >
                    {tierOf(chat)}
                  </Badge>
                </td>
                <td>
                  <div className="table__sub" style={{ whiteSpace: 'normal', maxWidth: 420 }}>
                    {tierFacts(chat).join(' · ')} · {planLine(chat)}
                  </div>
                </td>
                <td className="table__sub">
                  {chat.online ? 'Online now' : chat.lastSeenAt ? timeAgo(chat.lastSeenAt) : dash}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {chats.error ? null : rows.length === 0 ? (
          <Empty
            title={list.length === 0 ? 'No fan to score yet' : 'No fan in this tier'}
            body={
              list.length === 0
                ? 'Fanvue returned no conversations for this account.'
                : 'Pick another tier, or clear the search.'
            }
          />
        ) : null}
        <div className="panel__foot">
          <span>
            {rows.length} of {list.length} fans
          </span>
          <span className="spacer" />
          <Btn size="sm" variant="ghost" onClick={() => go('fans')}>
            Open Fans
          </Btn>
        </div>
      </Panel>

      <div style={{ marginTop: 16 }}>
        <Panel title="How the score moves" hint="The tier is worked out, never set by hand.">
          <div className="stack stack--sm">
            <p className="hint" style={{ margin: 0 }}>
              A fan who buys and writes climbs. The top spender flag on Fanvue lifts a fan to Gold or above.
            </p>
            <p className="hint" style={{ margin: 0 }}>
              A fan who goes quiet drops. Each new fact can move the tier on the next read.
            </p>
            <p className="hint" style={{ margin: 0 }}>
              A new fan waits at Unranked or Placement until there is enough to judge.
            </p>
            <p className="hint" style={{ margin: 0, color: 'var(--text-dim)' }}>
              Fanvue does not return spend to this app yet. The score starts from behaviour it can see: the top
              spender flag, presence, unread messages, lists and the last message.
            </p>
          </div>
        </Panel>
      </div>

      <div style={{ marginTop: 16 }}>
        <Panel title="Where this leads" hint="The tier is used in three places.">
          <div className="stack stack--sm">
            <p className="hint" style={{ margin: 0 }}>
              Pricing: a fan pays the item price times the share above.
            </p>
            <p className="hint" style={{ margin: 0 }}>
              Selling posture: Soft, Warm or Direct, and the AI keeps it for that tier.
            </p>
            <p className="hint" style={{ margin: 0 }}>
              Reply speed: each tier waits its own time, so an answer never looks machine fast.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  )
}
