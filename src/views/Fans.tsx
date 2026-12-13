import { useState } from 'react'
import { ArrowUpRight, MessageSquare, RefreshCw, Search, Sparkles, UserPlus } from 'lucide-react'
import {
  Avatar,
  Badge,
  Btn,
  Drawer,
  Empty,
  KV,
  Meter,
  PageHead,
  Panel,
  Pills,
  Seg,
  Stat,
  Switch,
  Tabs,
} from '../components/ui'
import { fans, money, num, type Fan } from '../data'
import { go } from '../nav'

type StatusTab = 'All' | Fan['status'] | 'Need reply'
type Lens = 'all' | 'sequence' | 'auto' | 'vip' | 'needs'

const NEEDS_REPLY = ['F-12', 'F-6', 'F-8']

const attention = [
  {
    id: 'F-12',
    name: 'Kai L.',
    line: '2,140 dollars spent, online now, and every offer still needs your approval.',
  },
  {
    id: 'F-8',
    name: 'Jonas B.',
    line: 'Expired 12 days ago. The re-engagement sequence is off, so nobody has written to him.',
  },
  {
    id: 'F-6',
    name: 'Tom H.',
    line: 'Trial ends in 18 hours. He opened 9 posts and has never seen a paid offer.',
  },
]

const age = (label: string) => {
  const [n, unit] = label.split(' ')
  const value = Number(n)
  if (unit.startsWith('min')) return value
  if (unit.startsWith('h')) return value * 60
  if (unit.startsWith('d')) return value * 60 * 24
  return value
}

const statusTone = (
  status: Fan['status'],
): 'jade' | 'gilt' | 'live' | 'quiet' =>
  status === 'Subscriber'
    ? 'jade'
    : status === 'Expiring'
      ? 'gilt'
      : status === 'Trial'
        ? 'live'
        : 'quiet'

export default function Fans() {
  const [tab, setTab] = useState<StatusTab>('All')
  const [lens, setLens] = useState<Lens>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'spend' | 'seen'>('spend')
  const [auto, setAuto] = useState<Record<string, boolean>>(
    Object.fromEntries(fans.map((f) => [f.id, f.autopilot])),
  )
  const [selected, setSelected] = useState<Fan | null>(null)
  const [draftNote, setDraftNote] = useState('')
  const [saved, setSaved] = useState(false)
  const [synced, setSynced] = useState(false)

  const counts = {
    All: fans.length,
    Subscriber: fans.filter((f) => f.status === 'Subscriber').length,
    Expiring: fans.filter((f) => f.status === 'Expiring').length,
    Expired: fans.filter((f) => f.status === 'Expired').length,
    Follower: fans.filter((f) => f.status === 'Follower').length,
    Trial: fans.filter((f) => f.status === 'Trial').length,
  }

  const matchesLens = (f: Fan) => {
    if (lens === 'sequence') return f.tags.includes('lapsed') || f.tags.includes('quiet')
    if (lens === 'auto') return auto[f.id]
    if (lens === 'vip') return f.stage === 'VIP'
    if (lens === 'needs') return NEEDS_REPLY.includes(f.id)
    return true
  }

  const rows = fans
    .filter((f) => {
      if (tab === 'Need reply') return NEEDS_REPLY.includes(f.id)
      if (tab !== 'All' && f.status !== tab) return false
      return matchesLens(f)
    })
    .filter((f) => {
      const q = query.trim().toLowerCase()
      if (!q) return true
      return (
        f.name.toLowerCase().includes(q) ||
        f.handle.toLowerCase().includes(q) ||
        f.tags.join(' ').includes(q)
      )
    })
    .sort((a, b) =>
      sort === 'spend' ? b.spend - a.spend : age(a.lastSeen) - age(b.lastSeen),
    )

  const open = (fan: Fan) => {
    setSelected(fan)
    setDraftNote(fan.note)
    setSaved(false)
  }

  const spendTotal = fans.reduce((sum, f) => sum + f.spend, 0)

  return (
    <div className="page">
      <PageHead
        title="Fans"
        lede="1,842 subscribers and 4,120 followers. Six fans want attention today, and three of them are worth more than a nudge."
        actions={
          <>
            <Btn
              variant="line"
              icon={<RefreshCw size={14} />}
              onClick={() => setSynced(true)}
            >
              {synced ? 'Synced just now' : 'Sync from Fanvue'}
            </Btn>
            <Btn variant="primary" icon={<UserPlus size={14} />} onClick={() => go('campaigns')}>
              Add to a list
            </Btn>
          </>
        }
      />

      <Panel>
        <div className="statgrid">
          <Stat label="Subscribers" value={num(1_842)} note="4,120 followers" />
          <Stat label="New this week" value="+96" note={<b>+12%</b>} />
          <Stat label="Average spend per fan" value={money(184)} note="Top 10 fans are 21% of it" small />
          <Stat label="AI cost per fan, today" value="$0.03" note="$6.12 for 214 chats" small />
        </div>
      </Panel>

      <div
        className="row row--between row--wrap"
        style={{ margin: '18px 0 12px', gap: 10 }}
      >
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'All' as const, label: 'All', count: counts.All },
            { value: 'Subscriber' as const, label: 'Subscribers', count: counts.Subscriber },
            { value: 'Expiring' as const, label: 'Expiring', count: counts.Expiring },
            { value: 'Expired' as const, label: 'Expired', count: counts.Expired },
            { value: 'Follower' as const, label: 'Followers', count: counts.Follower },
            { value: 'Trial' as const, label: 'Trial', count: counts.Trial },
          ]}
        />
        <div className="row" style={{ gap: 8 }}>
          <div className="search">
            <Search size={14} />
            <input
              className="input input--sm"
              placeholder="Name, handle or tag"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search fans"
            />
          </div>
          <Seg
            value={sort}
            onChange={setSort}
            options={[
              { value: 'spend' as const, label: 'Spend' },
              { value: 'seen' as const, label: 'Last seen' },
            ]}
          />
        </div>
      </div>

      <div className="row row--wrap" style={{ marginBottom: 12 }}>
        <span className="meta" style={{ marginRight: 4 }}>
          Show
        </span>
        <Pills
          value={lens}
          onChange={setLens}
          options={[
            { value: 'all' as const, label: 'Everyone' },
            { value: 'sequence' as const, label: 'In re-engagement' },
            { value: 'auto' as const, label: 'Autopilot on' },
            { value: 'vip' as const, label: 'VIP' },
            { value: 'needs' as const, label: 'Needs reply' },
          ]}
        />
      </div>

      <Panel flush>
        <table className="table">
          <thead>
            <tr>
              <th>Fan</th>
              <th>Status</th>
              <th>Stage</th>
              <th className="num">Spend</th>
              <th className="num">Messages</th>
              <th>Last seen</th>
              <th>Autopilot</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr
                key={f.id}
                onClick={() => open(f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    open(f)
                  }
                }}
                tabIndex={0}
                style={{ cursor: 'pointer' }}
              >
                <td>
                  <div className="table__cell">
                    <Avatar name={f.name} size="sm" />
                    <div style={{ minWidth: 0 }}>
                      <div className="table__name">{f.name}</div>
                      <div className="table__sub">@{f.handle}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <Badge tone={statusTone(f.status)}>{f.status}</Badge>
                </td>
                <td>
                  <span className="row" style={{ gap: 6 }}>
                    <i
                      className="dot"
                      style={
                        f.stage === 'VIP'
                          ? { background: 'var(--gilt)' }
                          : f.stage === 'Engaged'
                            ? { background: 'var(--rouge)' }
                            : undefined
                      }
                    />
                    {f.stage}
                  </span>
                </td>
                <td className="num">{money(f.spend)}</td>
                <td className="num">{num(f.messages)}</td>
                <td>
                  <span className="table__sub">
                    <span className="row" style={{ gap: 6 }}>
                      {f.online ? (
                        <>
                          <i className="dot dot--live" />
                          <span style={{ color: 'var(--jade)' }}>Online now</span>
                        </>
                      ) : (
                        <>
                          <i className="dot" />
                          <span>Seen {f.lastSeen}</span>
                        </>
                      )}
                    </span>
                  </span>
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <Switch
                    checked={auto[f.id]}
                    onChange={(v) => setAuto((cur) => ({ ...cur, [f.id]: v }))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <Empty
            title="No fans in this view"
            body="Change the filters, or sync with Fanvue to pull the latest list."
          />
        )}
        <div className="panel__foot">
          <span>
            {rows.length} of {fans.length} fans · {money(spendTotal)} combined spend
          </span>
          <span className="spacer" />
          <span>Synced from Fanvue 4 minutes ago</span>
        </div>
      </Panel>

      <div className="grid grid--2" style={{ marginTop: 16 }}>
        <Panel
          title="Fans worth a look"
          hint="Plain reasons, no scores."
          foot={
            <>
              <Sparkles size={13} />
              Built from spend, last message and offer history.
            </>
          }
        >
          <div className="feed" style={{ margin: '-16px' }}>
            {attention.map((a) => (
              <button
                key={a.id}
                className="feeditem"
                onClick={() => {
                  const fan = fans.find((f) => f.id === a.id)
                  if (fan) open(fan)
                }}
              >
                <Avatar name={a.name} size="sm" />
                <div className="feeditem__body">
                  <div className="feeditem__line">
                    <b>{a.name}</b>
                  </div>
                  <div className="table__sub" style={{ whiteSpace: 'normal' }}>
                    {a.line}
                  </div>
                </div>
                <ArrowUpRight size={14} style={{ color: 'var(--text-faint)', marginTop: 4 }} />
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Loyalty and risk" hint="Stages are worked out from messages and spend.">
          <div className="stack">
            {[
              { label: 'VIP · $100 or set by hand', value: 22, max: 120, tone: 'gilt' as const },
              { label: 'Engaged · 13 messages or $50 spent', value: 96, max: 400, tone: undefined },
              { label: 'Building · 6 to 12 messages', value: 41, max: 120, tone: undefined },
              { label: 'Warming · 0 to 5 messages', value: 18, max: 120, tone: 'jade' as const },
            ].map((row) => (
              <div key={row.label} className="stack stack--sm">
                <div className="row row--between" style={{ fontSize: 13 }}>
                  <span>{row.label}</span>
                  <span className="meta num">{num(row.value)}</span>
                </div>
                <Meter value={(row.value / row.max) * 100} tone={row.tone} />
              </div>
            ))}
            <hr className="rule" />
            <div className="row row--between">
              <span className="meta">Churn risk, next 14 days</span>
              <Badge tone="gilt">38 expiring</Badge>
            </div>
            <p className="hint">
              Expiring means the subscription renews in under 7 days and the fan has not bought in 14.
            </p>
          </div>
        </Panel>
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? selected.name : ''}
        footer={
          <>
            <Btn
              variant="primary"
              icon={<MessageSquare size={14} />}
              onClick={() => go('inbox')}
              style={{ flex: 1 }}
            >
              Open chat
            </Btn>
            <Btn variant="line" onClick={() => setSelected(null)}>
              Close
            </Btn>
          </>
        }
      >
        {selected && (
          <div className="stack">
            <div className="row" style={{ gap: 11 }}>
              <Avatar name={selected.name} size="lg" />
              <div>
                <div className="row" style={{ gap: 7 }}>
                  <span className="section-title">@{selected.handle}</span>
                  <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
                  {selected.online ? <Badge tone="live">Online now</Badge> : <Badge tone="quiet">Offline</Badge>}
                </div>
                <div className="meta">
                  {selected.stage} · {selected.online ? 'talking now' : `seen ${selected.lastSeen}`}
                </div>
              </div>
            </div>

            <div className="panel panel--plain" style={{ padding: '2px 14px' }}>
              <KV k="Lifetime spend" v={money(selected.spend)} />
              <KV k="Messages sent" v={num(selected.messages)} />
              <KV k="Last purchase" v={selected.spend > 0 ? 'Dec 4, Boudoir set' : 'Never'} />
              <KV k="AI cost this month" v={money(0.42)} />
            </div>

            <div className="stack stack--sm">
              <span className="label">Tags</span>
              <div className="row row--wrap">
                {selected.tags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
                <Btn size="sm" variant="ghost">
                  + Add tag
                </Btn>
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="fan-note">
                Your note
              </label>
              <textarea
                id="fan-note"
                className="textarea"
                value={draftNote}
                onChange={(e) => {
                  setDraftNote(e.target.value)
                  setSaved(false)
                }}
              />
              <div className="row row--between">
                <span className="hint">{saved ? 'Saved to this fan.' : 'Only you see this.'}</span>
                <Btn size="sm" variant="line" onClick={() => setSaved(true)}>
                  Save note
                </Btn>
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="fan-memory">
                What the AI remembers
              </label>
              <textarea
                id="fan-memory"
                className="textarea"
                defaultValue="Prefers photo sets to clips. Asked about a custom set on Dec 3. Do not use the balcony clip again."
              />
              <span className="hint">Facts the fan stated, kept for the next 2,500 characters.</span>
            </div>

            <hr className="rule" />

            <div className="stack stack--sm">
              <span className="label">Overrides for this fan</span>
              <div className="row row--between">
                <span>Autopilot replies</span>
                <Switch
                  checked={auto[selected.id]}
                  onChange={(v) => setAuto((cur) => ({ ...cur, [selected.id]: v }))}
                />
              </div>
              <div className="row row--between">
                <span>Re-engagement sequence</span>
                <Switch checked={selected.tags.includes('lapsed')} onChange={() => {}} />
              </div>
              <div className="row row--between">
                <span>PPV offers in chat</span>
                <Switch checked={!selected.tags.includes('manual')} onChange={() => {}} />
              </div>
              <div className="row row--between">
                <span>Hide from inbox</span>
                <Switch checked={false} onChange={() => {}} />
              </div>
              <div className="row row--between">
                <span>Daily AI spend limit</span>
                <input
                  className="input input--sm"
                  style={{ width: 88 }}
                  defaultValue="$2.00"
                  aria-label="Daily AI spend limit"
                />
              </div>
            </div>

            <div className="row">
              <Btn size="sm" variant="line" onClick={() => {}}>
                Mark purchased
              </Btn>
              <Btn size="sm" variant="line" onClick={() => {}}>
                Add to list
              </Btn>
            </div>

            <p className="hint">
              All figures on this screen are mock data. Fan records, notes and memory would sync from Fanvue and the
              app's own store.
            </p>
          </div>
        )}
      </Drawer>
    </div>
  )
}
