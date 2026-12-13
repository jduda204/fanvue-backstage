import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Clock,
  GitBranch,
  Info,
  Layers,
  Megaphone,
  MessageSquare,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react'
import {
  Badge,
  Btn,
  Field,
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
import { dmPerformance, dmQueue, money, num, quietSequence, scripts, vaultItems } from '../data'
import { ApiNotice } from '../components/ApiNotice'
import { useLive, type ChatList, type MediaItem, type MediaList } from '../live'

type Tab = 'dm' | 'quiet' | 'scripts' | 'mass' | 'drops' | 'funnels'
type Opener = 'Natural reconnect' | 'Curiosity hook' | 'Warm tease' | 'Direct' | 'Custom'
type Nudge = 'Soft' | 'Flirty' | 'Direct'

const AUDIENCES = [
  'Subscribers',
  'Auto-renewing',
  'Non-renewing',
  'Followers',
  'Free trial',
  'Expired',
  'Spent over $50',
  'Muted',
  'Creators',
  'Custom list',
]

const IDEAS = [
  'I shot something last night that I am not sure I should send you. Want to know why I hesitated?',
  'You have been quiet. I noticed. The balcony clip is still up, if you are curious.',
  'Two frames from the new set. The third one is the reason I am writing to you.',
  'I am giving the weekend set to the people who asked first. That is you, if you want it.',
  'Nothing new here. Just wanted to know if the last thing I sent you was worth it.',
  'It is 2am and the city is finally quiet. My kind of hour. Yours too, I think.',
]

const OPENER_PREVIEW: Record<Opener, string> = {
  'Natural reconnect': 'Hey. You went quiet, so I will keep this short. How was your week?',
  'Curiosity hook': 'I found something in my camera roll from the night you missed. Do not ask, just look.',
  'Warm tease': 'I am not going to chase you. But I did think about you at 2am, so there is that.',
  Direct: 'New set is up. $26, twelve frames, no blur. Want it?',
  Custom: 'Your own text goes here. Keep it under 500 characters and use one idea.',
}

const scriptSteps = [
  {
    n: 1,
    kind: 'Free message',
    body: '“you asked what I do when the city goes quiet. I take photos I should not send.”',
    note: 'Wait for a reply. No offer yet.',
  },
  {
    n: 2,
    kind: 'Free image',
    body: '“this one is safe. the next one is not.”',
    note: 'Attach Behind the curtain teaser (V-095).',
  },
  {
    n: 3,
    kind: 'PPV offer',
    body: 'Balcony, 3 minute clip · $34',
    note: 'Locked after purchase. Needs 2 messages before the end step.',
  },
  {
    n: 4,
    kind: 'End step',
    body: '“watch it twice and tell me which part you went back to.”',
    note: '48 hour timeout. 7 day cooldown before this script can match again.',
  },
]

type QueueRow = { id: string; name: string; audience: string; at: string; state: string }

/* ---------- the selling tools ----------
   A drop sends a set to an audience on a schedule. A funnel is a sequence of
   steps over hours or days. A mass message is one send to many fans. All three
   are planned here. Sending is not wired to Fanvue in this build, so the send
   button stays off and the plan is kept in this browser. */

type Drop = { id: string; name: string; audience: string; at: string; state: string }
type FunnelStep = { kind: 'Free message' | 'Free image' | 'PPV offer'; text: string; wait: number }
type Funnel = { id: string; name: string; steps: FunnelStep[] }
type MassDraft = { id: string; text: string; audience: string; reach: number; at: string; price: string }

const DROPS_KEY = 'backstage.drops'
const FUNNELS_KEY = 'backstage.funnels'
const MASS_KEY = 'backstage.mass'
const SETS_KEY = 'backstage.vault.sets'

function loadPlan<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key)
    return text ? (JSON.parse(text) as T) : fallback
  } catch {
    return fallback
  }
}

function savePlan(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* the plan still holds for this window */
  }
}

const EXAMPLE_DROPS: Drop[] = [
  { id: 'ex-1', name: 'Balcony set, three parts', audience: 'Subscribers', at: 'Friday 21:00', state: 'Example' },
  { id: 'ex-2', name: 'Weekend clip', audience: 'Top spenders', at: 'Saturday 22:30', state: 'Example' },
]

const EXAMPLE_FUNNEL: Funnel = {
  id: 'fn-example',
  name: 'Quiet fan restart (example)',
  steps: [
    { kind: 'Free message', text: 'You went quiet. I kept the last set aside.', wait: 0 },
    { kind: 'Free image', text: 'One frame from it. The rest stays locked.', wait: 20 },
    { kind: 'PPV offer', text: 'The full set, three parts. Part one opens the rest.', wait: 6 },
  ],
}

/* What a mass message can filter on. These are facts in the chat list. The
   follower, trial and subscriber split needs the fan list, which this build
   does not read. */
const MASS_FILTERS = [
  { id: 'unread', label: 'Unread' },
  { id: 'online', label: 'Online' },
  { id: 'top', label: 'Top spenders' },
  { id: 'listed', label: 'On a list' },
  { id: 'creator', label: 'Creator accounts' },
  { id: 'all', label: 'All returned' },
] as const

type MassFilter = (typeof MASS_FILTERS)[number]['id']

const TAB_NOTE: Record<Tab, string> = {
  dm: 'Sent to a chosen audience, once, from the queue.',
  quiet: 'Wakes fans who stopped replying. Off until you turn it on.',
  scripts: 'Step by step flows the AI matches to a chat.',
  mass: 'One message to many fans, at one price.',
  drops: 'A set sent to an audience on a schedule.',
  funnels: 'A sequence of steps over hours or days.',
}

const mediaTitle = (item: MediaItem) =>
  item.name?.trim() || item.caption?.trim() || `Media ${item.uuid.slice(0, 6)}`

export default function Campaigns() {
  const [tab, setTab] = useState<Tab>('mass')
  const [draft, setDraft] = useState('')
  const [ideas, setIdeas] = useState<string[]>([])
  const [ideaSet, setIdeaSet] = useState(0)
  const [include, setInclude] = useState<string[]>(['Subscribers', 'Non-renewing'])
  const [exclude, setExclude] = useState<string[]>(['Muted', 'Creators'])
  const [unsend, setUnsend] = useState('24 hours')
  const [queue, setQueue] = useState<QueueRow[]>(dmQueue)
  const [sequenceOn, setSequenceOn] = useState(false)
  const [opener, setOpener] = useState<Opener>('Curiosity hook')
  const [nudge, setNudge] = useState<Nudge>('Soft')
  const [slots, setSlots] = useState('2 a day')
  const [includeEmpty, setIncludeEmpty] = useState(false)
  const [skipRecent, setSkipRecent] = useState(true)
  const [activeScript, setActiveScript] = useState('SC-1')

  /* mass message */
  const chats = useLive<ChatList>('/api/chats?size=50')
  const media = useLive<MediaList>('/api/media?size=50&status=ready&variants=thumbnail')
  const [massFilter, setMassFilter] = useState<MassFilter>('unread')
  const [massText, setMassText] = useState('')
  const [massFree, setMassFree] = useState(true)
  const [massPrice, setMassPrice] = useState('18')
  const [massMedia, setMassMedia] = useState('')
  const [massAt, setMassAt] = useState('')
  const [drafts, setDrafts] = useState<MassDraft[]>(() => loadPlan<MassDraft[]>(MASS_KEY, []))

  /* drops */
  const [drops, setDrops] = useState<Drop[]>(() => loadPlan<Drop[]>(DROPS_KEY, EXAMPLE_DROPS))
  const [dropName, setDropName] = useState('')
  const [dropSet, setDropSet] = useState('')
  const [dropAudience, setDropAudience] = useState('Subscribers')
  const [dropAt, setDropAt] = useState('')

  /* funnels */
  const [funnels, setFunnels] = useState<Funnel[]>(() => loadPlan<Funnel[]>(FUNNELS_KEY, [EXAMPLE_FUNNEL]))
  const [funnelId, setFunnelId] = useState('fn-example')
  const [stepKind, setStepKind] = useState<FunnelStep['kind']>('Free message')
  const [stepText, setStepText] = useState('')
  const [stepWait, setStepWait] = useState('6')

  const chatRows = chats.data?.data ?? []
  const reachRows = chatRows.filter((chat) => {
    if (massFilter === 'all') return true
    if (massFilter === 'unread') return chat.unreadMessagesCount > 0
    if (massFilter === 'online') return chat.online
    if (massFilter === 'top') return chat.user.isTopSpender
    if (massFilter === 'listed') return (chat.customLists?.length ?? 0) > 0
    return chat.isCreator
  })
  const reachLabel = MASS_FILTERS.find((f) => f.id === massFilter)?.label ?? 'Audience'

  /* The sets booked in the Vault screen, read again whenever this tab opens. */
  const vaultSets = useMemo(
    () => loadPlan<{ id: string; name: string; price: number }[]>(SETS_KEY, []),
    [tab],
  )

  const writeDrafts = (next: MassDraft[]) => {
    setDrafts(next)
    savePlan(MASS_KEY, next)
  }

  const writeDrops = (next: Drop[]) => {
    setDrops(next)
    savePlan(DROPS_KEY, next)
  }

  const writeFunnels = (next: Funnel[]) => {
    setFunnels(next)
    savePlan(FUNNELS_KEY, next)
  }

  const saveMassDraft = () => {
    const text = massText.trim()
    if (!text) return
    const price = massFree ? 'Free' : money(Number(massPrice))
    writeDrafts([
      {
        id: `draft-${Date.now()}`,
        text,
        audience: reachLabel,
        reach: reachRows.length,
        at: massAt || 'No time set',
        price,
      },
      ...drafts,
    ])
    setMassText('')
  }

  const addDrop = () => {
    const name = dropName.trim()
    if (!name) return
    writeDrops([
      {
        id: `drop-${Date.now()}`,
        name,
        audience: `${dropAudience}${dropSet ? ` · ${dropSet}` : ''}`,
        at: dropAt || 'No time set',
        state: 'Planned',
      },
      ...drops.filter((drop) => drop.state !== 'Example'),
    ])
    setDropName('')
    setDropAt('')
    setDropSet('')
  }

  const activeFunnel = funnels.find((funnel) => funnel.id === funnelId) ?? funnels[0] ?? null

  const addFunnel = () => {
    const next: Funnel = { id: `fn-${Date.now()}`, name: `Funnel ${funnels.length + 1}`, steps: [] }
    writeFunnels([...funnels, next])
    setFunnelId(next.id)
  }

  const addStep = () => {
    if (!activeFunnel || !stepText.trim()) return
    const step: FunnelStep = {
      kind: stepKind,
      text: stepText.trim(),
      wait: Math.max(0, Math.round(Number(stepWait) || 0)),
    }
    writeFunnels(
      funnels.map((funnel) =>
        funnel.id === activeFunnel.id ? { ...funnel, steps: [...funnel.steps, step] } : funnel,
      ),
    )
    setStepText('')
  }

  const toggleIn = (name: string) =>
    setInclude((cur) => (cur.includes(name) ? cur.filter((c) => c !== name) : [...cur, name]))
  const toggleOut = (name: string) =>
    setExclude((cur) => (cur.includes(name) ? cur.filter((c) => c !== name) : [...cur, name]))

  const generate = () => {
    const start = ideaSet % IDEAS.length
    setIdeas([IDEAS[start], IDEAS[(start + 1) % IDEAS.length], IDEAS[(start + 2) % IDEAS.length]])
    setIdeaSet((n) => n + 1)
  }

  const saveToQueue = () => {
    if (!draft.trim()) return
    setQueue((cur) => [
      {
        id: `Q-${cur.length + 1}`,
        name: draft.trim().slice(0, 64),
        audience: `${include[0] ?? 'All fans'} · ${num(include.length ? 312 : 1_842)}`,
        at: 'Today 22:30',
        state: 'Scheduled',
      },
      ...cur,
    ])
    setDraft('')
  }

  const setRowState = (id: string, state: string) =>
    setQueue((cur) => cur.map((r) => (r.id === id ? { ...r, state } : r)))

  const selectedScript = scripts.find((s) => s.id === activeScript) ?? scripts[0]

  return (
    <div className="page">
      <PageHead
        title="Campaigns"
        lede="One place for mass DMs, content drops, funnels, quiet fan sequences and scripts. Every send is written in the persona voice and held to the same limits."
        actions={
          <>
            <Btn variant="line" icon={<ArrowUpRight size={14} />} onClick={() => setTab('scripts')}>
              View live runs
            </Btn>
            <Btn variant="primary" icon={<Zap size={14} />} onClick={() => setTab('mass')}>
              New campaign
            </Btn>
          </>
        }
      />

      <div className="row row--between row--wrap" style={{ marginBottom: 18 }}>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'mass', label: 'Mass message' },
            { value: 'drops', label: 'Content drops' },
            { value: 'funnels', label: 'Funnels' },
            { value: 'dm', label: 'Mass DMs' },
            { value: 'quiet', label: 'Re-engagement' },
            { value: 'scripts', label: 'Scripts' },
          ]}
        />
        <span className="meta">{TAB_NOTE[tab]}</span>
      </div>

      {tab === 'dm' && (
        <>
          <Panel>
            <div className="statgrid">
              <Stat label="Sent this month" value={num(dmPerformance.sent)} note="Across 6 campaigns" />
              <Stat label="Open rate" value={`${dmPerformance.openRate}%`} note={<b>+4.1 pts</b>} />
              <Stat label="Purchase rate" value={`${dmPerformance.purchaseRate}%`} note="Fan paid within 24 h" />
              <Stat label="Revenue" value={money(dmPerformance.revenue, true)} note="After fees $8,124" />
            </div>
          </Panel>

          <div className="split" style={{ marginTop: 16 }}>
            <div className="stack">
              <Panel
                title="Composer"
                hint="One idea per message. Links and handles are stripped before sending."
                actions={
                  <Btn size="sm" variant="line" icon={<Wand2 size={13} />} onClick={generate}>
                    Generate 10 options
                  </Btn>
                }
                foot={
                  <>
                    <span>{draft.length} / 500 characters</span>
                    <span className="spacer" />
                    <Btn size="sm" variant="ghost" onClick={() => setDraft('')}>
                      Clear
                    </Btn>
                    <Btn size="sm" variant="primary" disabled={!draft.trim()} onClick={saveToQueue}>
                      Save to queue
                    </Btn>
                  </>
                }
              >
                <div className="stack">
                  <textarea
                    className="textarea"
                    value={draft}
                    maxLength={500}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write the message, or generate options and pick one."
                    aria-label="Message"
                  />

                  {ideas.length > 0 && (
                    <div className="stack stack--sm">
                      <span className="label">Options in the persona voice</span>
                      {ideas.map((idea) => (
                        <button
                          key={idea}
                          className="panel panel--plain"
                          style={{
                            textAlign: 'left',
                            padding: '9px 11px',
                            fontSize: 13,
                            cursor: 'pointer',
                            background: 'var(--ink-750)',
                          }}
                          onClick={() => setDraft(idea)}
                        >
                          {idea}
                        </button>
                      ))}
                      <p className="hint">
                        Showing 3 of 10. Generated from the persona, the last 20 chats and what each audience bought.
                      </p>
                    </div>
                  )}

                  <div className="grid grid--2">
                    <div className="stack stack--sm">
                      <span className="label">Include</span>
                      <div className="row row--wrap">
                        {AUDIENCES.slice(0, 6).map((a) => (
                          <button
                            key={a}
                            className={`pill${include.includes(a) ? ' is-active' : ''}`}
                            onClick={() => toggleIn(a)}
                          >
                            {a}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="stack stack--sm">
                      <span className="label">Then remove</span>
                      <div className="row row--wrap">
                        {AUDIENCES.slice(6).map((a) => (
                          <button
                            key={a}
                            className={`pill${exclude.includes(a) ? ' is-active' : ''}`}
                            onClick={() => toggleOut(a)}
                          >
                            {a}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid--3">
                    <Field label="Tone">
                      <select className="select select--sm" defaultValue="Warm, low key">
                        <option>Warm, low key</option>
                        <option>Teasing</option>
                        <option>Direct</option>
                        <option>Playful</option>
                      </select>
                    </Field>
                    <Field label="Auto-unsend">
                      <select
                        className="select select--sm"
                        value={unsend}
                        onChange={(e) => setUnsend(e.target.value)}
                      >
                        <option>Never</option>
                        <option>12 hours</option>
                        <option>24 hours</option>
                        <option>48 hours</option>
                      </select>
                    </Field>
                    <Field label="Speed">
                      <select className="select select--sm" defaultValue="Slow, 1 per 20s">
                        <option>Slow, 1 per 20s</option>
                        <option>Normal, 1 per 8s</option>
                        <option>Fast, 1 per 2s</option>
                      </select>
                    </Field>
                  </div>
                </div>
              </Panel>

              <Panel
                title="Queue"
                hint="Scheduled, sent and failed. Unsend works for 24 hours on Fanvue."
                actions={<Badge tone="quiet">{queue.length} in list</Badge>}
                flush
              >
                <table className="table">
                  <thead>
                    <tr>
                      <th>Message</th>
                      <th>Audience</th>
                      <th>Time</th>
                      <th>State</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {queue.map((row) => (
                      <tr key={row.id}>
                        <td style={{ maxWidth: 260 }}>
                          <div className="table__name">{row.name}</div>
                        </td>
                        <td className="table__sub">{row.audience}</td>
                        <td className="table__sub">{row.at}</td>
                        <td>
                          <Badge
                            tone={
                              row.state === 'Sent'
                                ? 'jade'
                                : row.state === 'Failed'
                                  ? 'live'
                                  : row.state === 'Unsent'
                                    ? 'quiet'
                                    : 'none'
                            }
                          >
                            {row.state}
                          </Badge>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {row.state === 'Scheduled' && (
                            <Btn size="sm" variant="ghost" onClick={() => setRowState(row.id, 'Unsent')}>
                              Cancel
                            </Btn>
                          )}
                          {row.state === 'Sent' && (
                            <Btn size="sm" variant="ghost" onClick={() => setRowState(row.id, 'Unsent')}>
                              Unsend
                            </Btn>
                          )}
                          {row.state === 'Failed' && (
                            <Btn size="sm" variant="ghost" onClick={() => setRowState(row.id, 'Scheduled')}>
                              Retry
                            </Btn>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="panel__foot">
                  <Clock size={13} />
                  Slot rule: {slots}, random minutes, 09:00 to 23:00 Lisbon.
                </div>
              </Panel>
            </div>

            <div className="stack">
              <Panel title="Send time slots" hint="Random minutes stop the sends looking scripted.">
                <div className="stack">
                  <Seg
                    value={slots}
                    onChange={setSlots}
                    options={[
                      { value: '1 a day', label: '1 a day' },
                      { value: '2 a day', label: '2 a day' },
                      { value: '3 a day', label: '3 a day' },
                    ]}
                  />
                  <div className="stack stack--sm">
                    <KV k="First slot" v="09:00 to 11:30" />
                    <KV k="Second slot" v="19:30 to 21:00" />
                    <KV k="Third slot" v="22:30 to 23:00" />
                    <KV k="Timezone" v="Lisbon (WET)" />
                  </div>
                  <p className="hint">
                    Queued campaigns take the next free slot. Nothing sends twice in one slot or while a fan has an
                    unread message from you.
                  </p>
                </div>
              </Panel>

              <Panel title="Delivery checks">
                <div className="stack stack--sm">
                  <div className="row row--between">
                    <span className="meta">Daily send limit</span>
                    <span className="num">380 / 500</span>
                  </div>
                  <Meter value={76} />
                  <div className="row row--between" style={{ fontSize: 13 }}>
                    <Badge tone="jade">Sends through Fanvue chat</Badge>
                    <Badge tone="quiet">12 unsent</Badge>
                  </div>
                  <p className="hint">
                    The queue pauses itself at the daily limit. One failed send retries once, then stops the campaign.
                  </p>
                </div>
              </Panel>

              <div className="alert">
                <Info size={14} />
                <span>
                  Unsend only removes the message from Fanvue. If a fan already opened it, the count stays in the
                  results below.
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'quiet' && (
        <div className="split">
          <div className="stack">
            <div className="alert">
              <Info size={14} />
              <span>
                Quiet fan sequences are off. Four fans are already eligible for step 1. Nothing sends until you turn
                this on.
              </span>
            </div>

            <Panel
              title="Quiet fan sequence"
              hint="Four steps. Stops the moment a fan replies."
              actions={<Switch checked={sequenceOn} onChange={setSequenceOn} label={sequenceOn ? 'On' : 'Off'} />}
              flush
            >
              <table className="table">
                <thead>
                  <tr>
                    <th>Step</th>
                    <th>Messages</th>
                    <th>Fans reached</th>
                    <th>Opened</th>
                    <th className="num">Open rate</th>
                  </tr>
                </thead>
                <tbody>
                  {quietSequence.map((s) => (
                    <tr key={s.step}>
                      <td className="table__name">{s.step}</td>
                      <td>{s.messages}</td>
                      <td className="num">{s.fans}</td>
                      <td className="num">{s.open}</td>
                      <td style={{ width: 140 }}>
                        <div className="row" style={{ gap: 8 }}>
                          <span className="num" style={{ fontSize: 12.5, width: 32 }}>
                            {Math.round((s.open / s.fans) * 100)}%
                          </span>
                          <div style={{ flex: 1 }}>
                            <Meter value={(s.open / s.fans) * 100} tone="gilt" />
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="panel__foot">
                <RotateCcw size={13} />
                Step 2 is where most fans answer. Step 4 usually brings back buyers, not browsers.
              </div>
            </Panel>

            <Panel title="Limits" hint="These protect the account, not the revenue.">
              <div className="grid grid--2">
                <Field label="Repeat cycle">
                  <select className="select select--sm" defaultValue="Every 21 days">
                    <option>Never</option>
                    <option>Every 7 days</option>
                    <option>Every 21 days</option>
                    <option>Every 60 days</option>
                  </select>
                </Field>
                <Field label="Daily reach">
                  <select className="select select--sm" defaultValue="120 fans">
                    <option>40 fans</option>
                    <option>120 fans</option>
                    <option>240 fans</option>
                  </select>
                </Field>
                <Field label="Gap between messages">
                  <select className="select select--sm" defaultValue="2 minutes">
                    <option>30 seconds</option>
                    <option>2 minutes</option>
                    <option>6 minutes</option>
                  </select>
                </Field>
                <Field label="Sending hours">
                  <select className="select select--sm" defaultValue="10:00 to 22:00">
                    <option>10:00 to 22:00</option>
                    <option>18:00 to 23:30</option>
                    <option>Always on</option>
                  </select>
                </Field>
              </div>
              <div className="row row--between" style={{ marginTop: 14 }}>
                <Switch checked={includeEmpty} onChange={setIncludeEmpty} label="Include fans with no chat history" />
                <span className="hint">18 fans have never written to you.</span>
              </div>
            </Panel>
          </div>

          <div className="stack">
            <Panel title="Opener strategy" hint="What the first message is trying to do.">
              <div className="stack">
                <Pills
                  value={opener}
                  onChange={setOpener}
                  options={[
                    { value: 'Natural reconnect' as const, label: 'Natural reconnect' },
                    { value: 'Curiosity hook' as const, label: 'Curiosity hook' },
                    { value: 'Warm tease' as const, label: 'Warm tease' },
                    { value: 'Direct' as const, label: 'Direct' },
                    { value: 'Custom' as const, label: 'Custom' },
                  ]}
                />
                <div
                  className="panel panel--plain"
                  style={{ padding: 12, background: 'var(--ink-750)', fontSize: 13.5, lineHeight: 1.6 }}
                >
                  {OPENER_PREVIEW[opener]}
                  <div className="meta" style={{ marginTop: 8 }}>
                    Preview · will add the fan's name and the last thing you bought together.
                  </div>
                </div>
                {opener === 'Custom' && (
                  <textarea className="textarea" placeholder="Write your opener. 500 characters." />
                )}
                <div className="row row--between">
                  <span className="meta">Free teaser library</span>
                  <Badge tone="jade">6 ready</Badge>
                </div>
                <p className="hint">
                  Each step can attach one free teaser. The AI will not use the same teaser twice for the same fan.
                </p>
              </div>
            </Panel>

            <Panel title="Online fan nudges" hint="Sent the moment a fan opens the app.">
              <div className="stack">
                <Seg
                  value={nudge}
                  onChange={setNudge}
                  options={[
                    { value: 'Soft' as const, label: 'Soft' },
                    { value: 'Flirty' as const, label: 'Flirty' },
                    { value: 'Direct' as const, label: 'Direct' },
                  ]}
                />
                <Field label="Delay after they come online">
                  <select className="select select--sm" defaultValue="6 minutes">
                    <option>No delay</option>
                    <option>6 minutes</option>
                    <option>30 minutes</option>
                  </select>
                </Field>
                <Field label="Nudges a day, per fan">
                  <select className="select select--sm" defaultValue="2">
                    <option>1</option>
                    <option>2</option>
                    <option>5</option>
                  </select>
                </Field>
                <Field label="Cooldown">
                  <select className="select select--sm" defaultValue="12 hours">
                    <option>1 hour</option>
                    <option>12 hours</option>
                    <option>24 hours</option>
                  </select>
                </Field>
                <Switch checked={skipRecent} onChange={setSkipRecent} label="Skip fans with a chat in the last 3 h" />
                <div className="alert">
                  <Info size={14} />
                  <span>
                    Priority sending is not confirmed in the Fanvue API. If it is refused, the nudge waits for the
                    normal send slot.
                  </span>
                </div>
              </div>
            </Panel>

            <Panel title="Preview sends" hint="Next 6 fans in the sequence.">
              <div className="stack stack--sm">
                {[
                  ['Jonas B.', 'step 2, 2 days'],
                  ['Owen D.', 'step 1, 12 hours'],
                  ['Leo V.', 'step 1, 12 hours'],
                  ['Ravi S.', 'not eligible, never subscribed'],
                ].map(([name, when]) => (
                  <div key={name} className="row row--between" style={{ fontSize: 13 }}>
                    <span>{name}</span>
                    <span className="meta num">{when}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'scripts' && (
        <div className="split">
          <div className="stack">
            <Panel
              title="Scripts"
              hint="The AI matches a script from its description, the last messages and fan memory."
              flush
            >
              <table className="table">
                <thead>
                  <tr>
                    <th>Script</th>
                    <th>Steps</th>
                    <th className="num">Started</th>
                    <th className="num">Finished</th>
                    <th className="num">Paid</th>
                    <th className="num">Revenue</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {scripts.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => setActiveScript(s.id)}
                      style={{
                        cursor: 'pointer',
                        background: activeScript === s.id ? 'var(--ink-750)' : undefined,
                      }}
                    >
                      <td>
                        <div className="table__name">{s.name}</div>
                        <div className="table__sub">
                          {Math.round((s.paid / s.started) * 100)}% of starts end in a sale
                        </div>
                      </td>
                      <td className="num">{s.steps}</td>
                      <td className="num">{num(s.started)}</td>
                      <td className="num">{num(s.completed)}</td>
                      <td className="num">{s.paid}</td>
                      <td className="num">{money(s.revenue, true)}</td>
                      <td>
                        <Badge tone={s.state === 'Live' ? 'live' : 'quiet'}>{s.state}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="panel__foot">
                <MessageSquare size={13} />
                Live runs show every chat inside a script. Nothing sends twice after a purchase.
              </div>
            </Panel>

            <Panel title="Script timing" hint="Waits keep the flow from arriving in one block.">
              <div className="grid grid--3">
                <Field label="Wait per step">
                  <select className="select select--sm" defaultValue="1 message">
                    <option>No wait</option>
                    <option>1 message</option>
                    <option>3 messages</option>
                  </select>
                </Field>
                <Field label="Timeout">
                  <select className="select select--sm" defaultValue="48 hours">
                    <option>12 hours</option>
                    <option>48 hours</option>
                    <option>7 days</option>
                  </select>
                </Field>
                <Field label="Follow up after purchase">
                  <select className="select select--sm" defaultValue="1 day">
                    <option>No follow up</option>
                    <option>1 day</option>
                    <option>3 days</option>
                  </select>
                </Field>
              </div>
              <div className="row row--wrap" style={{ marginTop: 14 }}>
                <Switch checked onChange={() => {}} label="Lock the script after a purchase" />
                <span className="spacer" />
                <Switch checked onChange={() => {}} label="Block re-match for 7 days" />
              </div>
            </Panel>
          </div>

          <div className="stack">
            <Panel
              title={selectedScript.name}
              hint={`${selectedScript.steps} steps · ${money(selectedScript.revenue, true)} from ${selectedScript.paid} sales`}
            >
              <div className="stack">
                {scriptSteps.map((step) => (
                  <div key={step.n} className="row row--top" style={{ gap: 11 }}>
                    <span className="kbd" style={{ marginTop: 2 }}>
                      {step.n}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 7 }}>
                        <span className="section-title" style={{ fontSize: 13 }}>
                          {step.kind}
                        </span>
                        {step.kind === 'PPV offer' && <Badge tone="gilt">$34</Badge>}
                      </div>
                      <p style={{ margin: '3px 0 0', fontSize: 13, lineHeight: 1.5 }}>{step.body}</p>
                      <p className="hint">{step.note}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="panel__foot" style={{ margin: '4px -16px -16px', paddingLeft: 16 }}>
                <Sparkles size={13} />
                Matched to “I like the quiet ones” in chat · confidence 0.82
              </div>
            </Panel>

            <Panel title="Attached media" hint="From the vault, at the offer step.">
              <div className="stack stack--sm">
                {vaultItems.slice(9, 11).map((item) => (
                  <div key={item.id} className="row row--between" style={{ fontSize: 13 }}>
                    <span>{item.title}</span>
                    <span className="meta">
                      {item.id} · {item.type}
                    </span>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Not in this version">
              <p className="hint" style={{ margin: 0 }}>
                Scripts can start from a mass DM, a quiet fan step or a buying signal. Starting one by hand from the
                inbox is on the next list.
              </p>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'mass' && (
        <div className="split">
          <div className="stack">
            <Panel
              title="Mass message"
              hint="One send to many fans, at one price. The reach counts the chats Fanvue returned."
              actions={<Badge tone="quiet">{reachRows.length} in reach</Badge>}
            >
              <ApiNotice loading={chats.loading} error={chats.error} reload={chats.reload} what="chats" />

              <div className="stack" style={{ marginTop: 12 }}>
                <div>
                  <div className="label" style={{ marginBottom: 6 }}>
                    Audience
                  </div>
                  <div className="row row--wrap">
                    {MASS_FILTERS.map((filter) => (
                      <button
                        key={filter.id}
                        className={`pill${massFilter === filter.id ? ' is-active' : ''}`}
                        onClick={() => setMassFilter(filter.id)}
                      >
                        {filter.label}
                      </button>
                    ))}
                  </div>
                  <p className="hint">
                    Fanvue returned {chatRows.length} chats, so the reach counts those only. The list holds 50
                    at most. A true audience count needs the fan list scope.
                  </p>
                </div>

                <div className="grid grid--2">
                  <Field label="Media" hint="One item from the vault. Leave it empty for text only.">
                    <select
                      className="select select--sm"
                      value={massMedia}
                      onChange={(e) => setMassMedia(e.target.value)}
                    >
                      <option value="">No media</option>
                      {(media.data?.data ?? []).map((item) => (
                        <option key={item.uuid} value={item.uuid}>
                          {mediaTitle(item)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Price" hint="Free, or a price you type. One price for the whole send.">
                    <div className="row" style={{ gap: 6 }}>
                      <Pills
                        value={massFree ? 'free' : 'paid'}
                        onChange={(value) => setMassFree(value === 'free')}
                        options={[
                          { value: 'free', label: 'Free' },
                          { value: 'paid', label: 'Paid' },
                        ]}
                      />
                      {!massFree ? (
                        <input
                          className="input input--sm"
                          type="number"
                          min="1"
                          step="1"
                          style={{ width: 84 }}
                          value={massPrice}
                          onChange={(e) => setMassPrice(e.target.value)}
                          aria-label="Price in dollars"
                        />
                      ) : null}
                    </div>
                  </Field>
                  <Field label="Send at" hint="Optional. The time is a plan, not a promise.">
                    <input
                      className="input input--sm"
                      type="datetime-local"
                      value={massAt}
                      onChange={(e) => setMassAt(e.target.value)}
                      aria-label="Send time"
                    />
                  </Field>
                  <Field label="Media loaded" hint="From the connected Fanvue vault.">
                    <span className="meta">
                      {media.error
                        ? 'The media call failed.'
                        : `${media.data?.data?.length ?? 0} ready items`}
                    </span>
                  </Field>
                </div>

                <Field label="Message" hint="One idea. Links and handles are not allowed.">
                  <textarea
                    className="textarea"
                    value={massText}
                    maxLength={500}
                    onChange={(e) => setMassText(e.target.value)}
                    placeholder="Write the message to this audience."
                  />
                </Field>

                <div className="row row--between">
                  <span className="meta">{massText.length} / 500 characters</span>
                  <div className="row">
                    <Btn size="sm" variant="ghost" onClick={() => setMassText('')} disabled={!massText.trim()}>
                      Clear
                    </Btn>
                    <Btn size="sm" variant="line" disabled={!massText.trim()} onClick={saveMassDraft}>
                      Save draft
                    </Btn>
                    <Btn
                      size="sm"
                      variant="primary"
                      icon={<Megaphone size={13} />}
                      disabled
                      title="Sending is not wired to Fanvue in this build."
                    >
                      Send to {reachRows.length}
                    </Btn>
                  </div>
                </div>
                <p className="hint" style={{ margin: 0 }}>
                  The send button is off. This build reads Fanvue and does not write to a chat.
                </p>
              </div>
            </Panel>

            <Panel
              title="Drafts"
              hint="Kept in this browser. Nothing leaves the machine."
              actions={<Badge tone="quiet">{drafts.length}</Badge>}
              flush
            >
              {drafts.length === 0 ? (
                <div style={{ padding: 16 }}>
                  <p className="hint" style={{ margin: 0 }}>
                    No drafts yet. Write a message and press Save draft.
                  </p>
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Message</th>
                      <th>Audience</th>
                      <th className="num">Reach</th>
                      <th>Price</th>
                      <th>Send at</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {drafts.map((draft) => (
                      <tr key={draft.id}>
                        <td style={{ maxWidth: 280 }}>
                          <div className="table__name">{draft.text}</div>
                        </td>
                        <td className="table__sub">{draft.audience}</td>
                        <td className="num">{draft.reach}</td>
                        <td className="table__sub">{draft.price}</td>
                        <td className="table__sub">{draft.at}</td>
                        <td style={{ textAlign: 'right' }}>
                          <Btn
                            size="sm"
                            variant="ghost"
                            onClick={() => writeDrafts(drafts.filter((d) => d.id !== draft.id))}
                          >
                            <Trash2 size={13} />
                          </Btn>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          </div>

          <div className="stack">
            <Panel title="Before you send" hint="Three checks, against this plan.">
              <div className="stack" style={{ gap: 10 }}>
                {[
                  {
                    ok: reachRows.length > 0,
                    label: `${reachRows.length} fans in the audience`,
                  },
                  {
                    ok: massFree || Number(massPrice) > 0,
                    label: massFree ? 'Free send' : `Price set at ${money(Number(massPrice))}`
                  },
                  {
                    ok: Boolean(massText.trim()),
                    label: massText.trim() ? 'Message written' : 'Message is empty',
                  },
                ].map((check) => (
                  <div key={check.label} className="row row--between">
                    <span style={{ fontSize: 13 }}>{check.label}</span>
                    <Badge tone={check.ok ? 'jade' : 'quiet'}>{check.ok ? 'Ready' : 'Open'}</Badge>
                  </div>
                ))}
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                A mass message charges the price you type, across the whole audience. It is not the same as a
                PPV offer inside a chat.
              </p>
            </Panel>

            <Panel title="Reach by filter" hint="Counted from the returned chats.">
              <div className="stack stack--sm">
                {MASS_FILTERS.map((filter) => {
                  const count = chatRows.filter((chat) => {
                    if (filter.id === 'all') return true
                    if (filter.id === 'unread') return chat.unreadMessagesCount > 0
                    if (filter.id === 'online') return chat.online
                    if (filter.id === 'top') return chat.user.isTopSpender
                    if (filter.id === 'listed') return (chat.customLists?.length ?? 0) > 0
                    return chat.isCreator
                  }).length
                  return (
                    <div key={filter.id} className="row row--between" style={{ fontSize: 13 }}>
                      <span>{filter.label}</span>
                      <span className="num" style={{ color: 'var(--text-dim)' }}>
                        {count}
                      </span>
                    </div>
                  )
                })}
              </div>
            </Panel>

            <div className="alert">
              <Info size={14} />
              <span>
                Creator accounts are other creators, not fans. They are in the list so you can leave them out.
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'drops' && (
        <div className="split">
          <div className="stack">
            <Panel
              title="Content drops"
              hint="A set that goes to a chosen audience at a time you pick."
              actions={<Badge tone="quiet">{drops.length} planned</Badge>}
              flush
            >
              <table className="table">
                <thead>
                  <tr>
                    <th>Drop</th>
                    <th>Audience</th>
                    <th>Send at</th>
                    <th>State</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {drops.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <p className="hint" style={{ margin: 0 }}>
                          No drops planned. Build one under the table.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    drops.map((drop) => (
                      <tr key={drop.id}>
                        <td className="table__name">{drop.name}</td>
                        <td className="table__sub">{drop.audience}</td>
                        <td className="table__sub">{drop.at}</td>
                        <td>
                          <Badge tone={drop.state === 'Example' ? 'quiet' : 'gilt'}>{drop.state}</Badge>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Btn
                            size="sm"
                            variant="ghost"
                            onClick={() => writeDrops(drops.filter((d) => d.id !== drop.id))}
                          >
                            <Trash2 size={13} />
                          </Btn>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div className="panel__foot">
                <Layers size={13} />
                Two example rows are shown until you add your own drop.
              </div>
            </Panel>

            <Panel title="Plan a drop" hint="Name it, pick a set, choose who gets it and when.">
              <div className="grid grid--2">
                <Field label="Name">
                  <input
                    className="input input--sm"
                    value={dropName}
                    onChange={(e) => setDropName(e.target.value)}
                    placeholder="For example: Balcony set"
                    maxLength={60}
                  />
                </Field>
                <Field label="Set" hint={vaultSets.length ? undefined : 'No set booked in the Vault yet.'}>
                  <select
                    className="select select--sm"
                    value={dropSet}
                    onChange={(e) => setDropSet(e.target.value)}
                  >
                    <option value="">No set</option>
                    {vaultSets.map((set) => (
                      <option key={set.id} value={set.name}>
                        {set.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Audience">
                  <select
                    className="select select--sm"
                    value={dropAudience}
                    onChange={(e) => setDropAudience(e.target.value)}
                  >
                    <option>Subscribers</option>
                    <option>Top spenders</option>
                    <option>Unread</option>
                    <option>Online</option>
                    <option>Everyone</option>
                  </select>
                </Field>
                <Field label="Send at">
                  <input
                    className="input input--sm"
                    type="datetime-local"
                    value={dropAt}
                    onChange={(e) => setDropAt(e.target.value)}
                  />
                </Field>
              </div>
              <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
                <Btn variant="primary" size="sm" icon={<Plus size={13} />} disabled={!dropName.trim()} onClick={addDrop}>
                  Add drop
                </Btn>
              </div>
            </Panel>
          </div>

          <div className="stack">
            <Panel title="How a drop works" hint="Three rules that keep it clean.">
              <div className="stack stack--sm">
                <KV k="Price" v="The set price, plus the fan's tier share" />
                <KV k="Audience" v="One filter for the whole send" />
                <KV k="Repeat" v="No send twice in one day" />
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                A drop is not a mass message. A mass message sends media at a price you type. A drop sends an
                ordered set, so each part unlocks the next.
              </p>
            </Panel>

            <div className="alert">
              <Info size={14} />
              <span>
                Nothing sends from this console yet. A planned drop waits here until sending is wired to
                Fanvue.
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'funnels' && (
        <div className="split">
          <div className="stack">
            <Panel
              title="Funnels"
              hint="A sequence of steps over hours or days. A reply stops the funnel."
              actions={
                <Btn size="sm" variant="line" icon={<Plus size={13} />} onClick={addFunnel}>
                  New funnel
                </Btn>
              }
            >
              <div className="row row--wrap">
                {funnels.map((funnel) => (
                  <button
                    key={funnel.id}
                    className={`pill${activeFunnel?.id === funnel.id ? ' is-active' : ''}`}
                    onClick={() => setFunnelId(funnel.id)}
                  >
                    {funnel.name}
                  </button>
                ))}
              </div>

              {activeFunnel ? (
                <div className="stack" style={{ marginTop: 14 }}>
                  <div className="row row--between">
                    <span className="section-title" style={{ fontSize: 13 }}>
                      {activeFunnel.name}
                    </span>
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const next = funnels.filter((funnel) => funnel.id !== activeFunnel.id)
                        writeFunnels(next)
                        setFunnelId(next[0]?.id ?? '')
                      }}
                    >
                      Remove funnel
                    </Btn>
                  </div>

                  {activeFunnel.steps.length === 0 ? (
                    <p className="hint" style={{ margin: 0 }}>
                      No steps yet. Add the first step below.
                    </p>
                  ) : (
                    activeFunnel.steps.map((step, i) => (
                      <div key={`${step.kind}-${i}`} className="row row--top" style={{ gap: 11 }}>
                        <span className="kbd" style={{ marginTop: 2 }}>
                          {i + 1}
                        </span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="row" style={{ gap: 7 }}>
                            <span className="section-title" style={{ fontSize: 13 }}>
                              {step.kind}
                            </span>
                            {step.wait > 0 ? <Badge tone="quiet">Wait {step.wait} h</Badge> : null}
                          </div>
                          <p style={{ margin: '3px 0 0', fontSize: 13, lineHeight: 1.5 }}>{step.text}</p>
                        </div>
                        <Btn
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove step ${i + 1}`}
                          onClick={() =>
                            writeFunnels(
                              funnels.map((funnel) =>
                                funnel.id === activeFunnel.id
                                  ? { ...funnel, steps: funnel.steps.filter((_, index) => index !== i) }
                                  : funnel,
                              ),
                            )
                          }
                        >
                          <Trash2 size={13} />
                        </Btn>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </Panel>

            <Panel title="Add a step" hint="A step is one message, one image or one offer.">
              <div className="grid grid--2">
                <Field label="Kind">
                  <select
                    className="select select--sm"
                    value={stepKind}
                    onChange={(e) => setStepKind(e.target.value as FunnelStep['kind'])}
                  >
                    <option>Free message</option>
                    <option>Free image</option>
                    <option>PPV offer</option>
                  </select>
                </Field>
                <Field label="Wait before this step, hours">
                  <input
                    className="input input--sm"
                    type="number"
                    min="0"
                    step="1"
                    value={stepWait}
                    onChange={(e) => setStepWait(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Text">
                <textarea
                  className="textarea"
                  value={stepText}
                  maxLength={300}
                  onChange={(e) => setStepText(e.target.value)}
                  placeholder="What the AI says at this step."
                />
              </Field>
              <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                <Btn size="sm" variant="primary" disabled={!stepText.trim() || !activeFunnel} onClick={addStep}>
                  Add step
                </Btn>
              </div>
            </Panel>
          </div>

          <div className="stack">
            <Panel title="How a funnel works" hint="A reply is the stop signal.">
              <div className="stack stack--sm">
                <KV k="Start" v="A buying signal, a quiet fan or a mass reply" />
                <KV k="Steps" v="Free words first, then media, then an offer" />
                <KV k="Stop" v="A fan reply, a purchase or the timeout" />
                <KV k="Stored" v="This browser" />
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                A funnel is not a script. A script matches one chat and runs step by step inside it. A funnel
                moves a fan through steps on a clock.
              </p>
            </Panel>

            <div className="alert">
              <GitBranch size={14} />
              <span>
                Steps are saved here and never sent. Sending from a funnel needs the write scope, which this
                build does not use.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
