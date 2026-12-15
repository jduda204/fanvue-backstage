import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  Clock,
  Eye,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react'
import {
  Badge,
  Btn,
  Drawer,
  Field,
  KV,
  Modal,
  PageHead,
  Panel,
  Seg,
  Switch,
  Tabs,
} from '../components/ui'
import { PostComposer } from '../components/PostComposer'
import { money, posts as allPosts, timeSlots, type Post } from '../data'

type Tab = 'calendar' | 'list' | 'archive'
type Audience = Post['audience']

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const TODAY = 10

const captions: Record<string, string> = {
  'P-9': 'You can hear rain on the window. I recorded this at 1am, in bed, still half asleep. Headphones.',
  'P-10': 'The mirror in the hallway is too honest. So is the fabric. Subscribers only, sorry.',
  'P-11': 'Legs day, and the coffee after. No caption worth reading, just this.',
  'P-13': 'The full three minutes. Still my favourite thing I shot this month.',
  'P-14': 'Sunday, nothing on the plan, everything off the hook.',
  'P-15': 'Nine frames to close the year. I kept the best one for the last slide.',
  'P-12': 'Your trial ends in a day. This one is a thank you, not a sales pitch.',
}

const archiveExtras = [
  { id: 'N-3', date: 'Nov 29', time: '21:10', title: 'Chaise, film test', likes: 512, comments: 44, revenue: 612 },
  { id: 'N-2', date: 'Nov 22', time: '20:40', title: 'Late call, audio', likes: 388, comments: 31, revenue: 198 },
  { id: 'N-1', date: 'Nov 15', time: '21:00', title: 'Balcony, first cut', likes: 744, comments: 66, revenue: 1_104 },
]

type Cell = { label: string; out: boolean; day: number | null }

function monthCells(): Cell[] {
  const cells: Cell[] = [{ label: '30', out: true, day: null }]
  for (let d = 1; d <= 31; d += 1) cells.push({ label: String(d), out: false, day: d })
  for (let d = 1; d <= 3; d += 1) cells.push({ label: String(d), out: true, day: null })
  return cells
}

/* The weekly feed plan and the story slots. Posting from this console is not
   wired, so every entry here is a plan. It is saved in this browser. */
type FeedSlot = { id: string; day: string; time: string; kind: 'Photo set' | 'Clip' | 'Story' }
type StorySlot = { id: string; caption: string; audience: string }
type FeedPlan = { auto: boolean; slots: FeedSlot[]; stories: StorySlot[] }

const FEED_KEY = 'backstage.feed'
const FEED_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const FEED_KINDS: FeedSlot['kind'][] = ['Photo set', 'Clip', 'Story']

const DEFAULT_FEED: FeedPlan = {
  auto: false,
  slots: [
    { id: 'f1', day: 'Mon', time: '20:45', kind: 'Photo set' },
    { id: 'f2', day: 'Wed', time: '21:10', kind: 'Clip' },
    { id: 'f3', day: 'Fri', time: '21:30', kind: 'Photo set' },
    { id: 'f4', day: 'Sun', time: '20:30', kind: 'Clip' },
  ],
  stories: [
    { id: 's1', caption: 'Morning light, no filter.', audience: 'Subscribers' },
    { id: 's2', caption: 'Two frames from the new set.', audience: 'Subscribers' },
    { id: 's3', caption: 'Answering three messages tonight.', audience: 'Followers' },
  ],
}

function readFeed(): FeedPlan {
  try {
    const text = localStorage.getItem(FEED_KEY)
    if (!text) return DEFAULT_FEED
    const saved = JSON.parse(text) as Partial<FeedPlan>
    return {
      auto: Boolean(saved.auto),
      slots: Array.isArray(saved.slots) ? saved.slots : DEFAULT_FEED.slots,
      stories: Array.isArray(saved.stories) ? saved.stories : DEFAULT_FEED.stories,
    }
  } catch {
    return DEFAULT_FEED
  }
}

export default function Posting() {
  const [tab, setTab] = useState<Tab>('calendar')
  const [posts, setPosts] = useState<Post[]>(allPosts)
  const [editId, setEditId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [pinned, setPinned] = useState<string[]>([])
  const [notice, setNotice] = useState<string | null>(null)

  const [wizard, setWizard] = useState(false)
  const [step, setStep] = useState(0)
  const [proposal, setProposal] = useState<Record<string, 'free' | 'paid'>>({
    'P-1': 'free',
    'P-2': 'paid',
    'P-3': 'paid',
    'P-4': 'free',
  })

  const [slots, setSlots] = useState<Record<string, string[]>>(
    Object.fromEntries(timeSlots.map((d) => [d.day, d.slots])),
  )
  const [defaultAudience, setDefaultAudience] = useState<Audience>('Subscribers')
  const [defaultPrice, setDefaultPrice] = useState('12')
  const [autonomous, setAutonomous] = useState(true)
  const [keepBy, setKeepBy] = useState<'count' | 'days'>('count')
  const [keepValue, setKeepValue] = useState('12')
  const [skipPaid, setSkipPaid] = useState(true)
  const [skipPinned, setSkipPinned] = useState(true)

  const [feed, setFeed] = useState<FeedPlan>(readFeed)

  useEffect(() => {
    try {
      localStorage.setItem(FEED_KEY, JSON.stringify(feed))
    } catch {
      /* the plan still holds for this window */
    }
  }, [feed])

  const posted = posts.filter((p) => p.state === 'posted')
  const scheduled = posts.filter((p) => p.state === 'scheduled')
  const editing = posts.find((p) => p.id === editId) ?? null
  const cells = useMemo(monthCells, [])

  const counts = { scheduled: scheduled.length, posted: posted.length, draft: posts.filter((p) => p.state === 'draft').length }

  const caption = (p: Post) =>
    captions[p.id] ??
    (p.price
      ? `New set. ${p.price} dollars, and it stays between us.`
      : 'New one. No price on this, just for showing up.')

  const addSlot = (day: string) =>
    setSlots((s) => ({ ...s, [day]: [...s[day], s[day].length >= 4 ? '22:45' : ['20:45', '21:30', '22:45'][s[day].length % 3]] }))
  const removeSlot = (day: string, i: number) =>
    setSlots((s) => ({ ...s, [day]: s[day].filter((_, idx) => idx !== i) }))

  const saveEdge = () => {
    const n = Number(defaultPrice)
    if (!Number.isFinite(n) || n < 3) {
      setNotice('The minimum paid price is $3.00. The value was raised to $3.00.')
      setDefaultPrice('3')
      return
    }
    setNotice(`Defaults saved. New posts go to ${defaultAudience} at ${money(n)} unless you change it.`)
  }

  return (
    <div className="page">
      <PageHead
        title="Posting"
        lede={`15 posts planned for December: ${counts.posted} sent, ${counts.scheduled} scheduled, ${counts.draft} draft. The next one goes out tonight at 21:40.`}
        actions={
          <>
            <Btn variant="line" icon={<Upload size={14} />} disabled>
              Bulk schedule
            </Btn>
            <Btn
              variant="primary"
              icon={<Wand2 size={14} />}
              onClick={() => {
                setWizard(true)
                setStep(0)
              }}
            >
              AI scheduler
            </Btn>
          </>
        }
      />

      <div className="stack stack--lg">
        <PostComposer />
        {notice ? (
          <div className="alert">
            <Check size={14} />
            <span>{notice}</span>
            <button className="btn btn--ghost btn--sm" style={{ marginLeft: 'auto' }} onClick={() => setNotice(null)}>
              Dismiss
            </button>
          </div>
        ) : null}

        <div className="split">
          <div className="stack">
            <div className="row row--between row--wrap" style={{ gap: 10 }}>
              <Tabs
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'calendar', label: 'Calendar' },
                  { value: 'list', label: 'List', count: posts.length },
                  { value: 'archive', label: 'Sent archive', count: posts.filter((p) => p.state === 'posted').length },
                ]}
              />
              <div className="row" style={{ gap: 8 }}>
                <span className="meta">December 2026</span>
                <Badge tone="quiet">Europe/Lisbon</Badge>
              </div>
            </div>

            {tab === 'calendar' ? (
              <Panel flush>
                <div className="cal__grid">
                  {DOW.map((d) => (
                    <div className="cal__dow" key={d}>
                      {d}
                    </div>
                  ))}
                </div>
                <div className="cal__grid">
                  {cells.map((cell, idx) => {
                    const dayPosts = cell.day ? posts.filter((p) => p.day === cell.day) : []
                    const isToday = cell.day === TODAY
                    return (
                      <div
                        key={`${cell.label}-${idx}`}
                        className={`cal__cell${cell.out ? ' is-out' : ''}${isToday ? ' is-today' : ''}`}
                      >
                        <div className="cal__date">
                          <span>{cell.label}</span>
                          {isToday ? <span style={{ color: 'var(--rouge)' }}>today</span> : null}
                          {cell.day && dayPosts.length > 1 ? <span>{dayPosts.length}</span> : null}
                        </div>
                        {dayPosts.map((p) => (
                          <button
                            key={p.id}
                            className={`cal__post${p.price ? ' cal__post--paid' : ''}${
                              p.state === 'draft' ? ' cal__post--draft' : ''
                            }${p.byAI ? ' cal__post--ai' : ''}`}
                            onClick={() => {
                              setEditId(p.id)
                              setConfirm(false)
                            }}
                            title={`${p.title} · ${p.audience}${p.price ? ` · ${money(p.price)}` : ''}`}
                          >
                            <b>{p.time}</b>
                            <span>{p.title}</span>
                          </button>
                        ))}
                        {cell.day && dayPosts.length === 0 ? (
                          <button
                            className="btn btn--ghost btn--sm"
                            style={{ height: 20, fontSize: 11, padding: '0 4px', color: 'var(--text-faint)' }}
                            onClick={() => setNotice(`An empty slot on Dec ${cell.day}. Use AI scheduler to fill it.`)}
                          >
                            <Plus size={11} />
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
                <div className="panel__foot">
                  <span className="row" style={{ gap: 10 }}>
                    <Legend className="cal__post--paid" label="Paid" />
                    <Legend className="cal__post--ai" label="Filled by AI" />
                    <Legend className="cal__post--draft" label="Draft" />
                  </span>
                  <span style={{ marginLeft: 'auto' }}>{posts.length} posts in view</span>
                </div>
              </Panel>
            ) : null}

            {tab === 'list' ? (
              <Panel flush>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Post</th>
                      <th>Audience</th>
                      <th className="num">Price</th>
                      <th>State</th>
                      <th className="num">Likes</th>
                      <th className="num">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posts.map((p) => (
                      <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setEditId(p.id)}>
                        <td className="num" style={{ whiteSpace: 'nowrap' }}>
                          Dec {p.day} · {p.time}
                        </td>
                        <td>
                          <div className="table__name">{p.title}</div>
                          <div className="table__sub">
                            {p.byAI ? 'Caption written by AI' : 'Caption written by you'}
                          </div>
                        </td>
                        <td>
                          <Badge tone={p.audience === 'Public' ? 'quiet' : 'none'}>{p.audience}</Badge>
                        </td>
                        <td className="num" style={{ color: p.price ? 'var(--gilt)' : undefined }}>
                          {p.price ? money(p.price) : 'Free'}
                        </td>
                        <td>
                          {p.state === 'posted' ? (
                            <Badge tone="jade">Sent</Badge>
                          ) : p.state === 'scheduled' ? (
                            <Badge>Scheduled</Badge>
                          ) : (
                            <Badge tone="quiet">Draft</Badge>
                          )}
                        </td>
                        <td className="num">{p.likes ?? '–'}</td>
                        <td className="num">{p.revenue ? money(p.revenue) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            ) : null}

            {tab === 'archive' ? (
              <div className="stack">
                <Panel title="December 2026" hint={`${posted.length} posts sent. ${money(1_788)} in post revenue.`} flush>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Post</th>
                        <th className="num">Likes</th>
                        <th className="num">Comments</th>
                        <th className="num">Revenue</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {posted.map((p) => (
                        <tr key={p.id}>
                          <td className="num" style={{ whiteSpace: 'nowrap' }}>
                            Dec {p.day}
                          </td>
                          <td>
                            <div className="table__name">{p.title}</div>
                            <div className="table__sub">
                              {p.time} · {p.audience}
                            </div>
                          </td>
                          <td className="num">{p.likes}</td>
                          <td className="num">{p.comments}</td>
                          <td className="num">{p.revenue ? money(p.revenue) : '–'}</td>
                          <td>
                            <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                              <Btn
                                size="sm"
                                variant="ghost"
                                icon={<RotateCcw size={12} />}
                                onClick={() => setNotice(`"${p.title}" copied to an open slot on Dec 20 at 21:00 as a draft.`)}
                              >
                                Repost
                              </Btn>
                              <Btn
                                size="sm"
                                variant={pinned.includes(p.id) ? 'line' : 'ghost'}
                                onClick={() =>
                                  setPinned((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))
                                }
                              >
                                {pinned.includes(p.id) ? 'Pinned' : 'Pin'}
                              </Btn>
                                            <Btn
                size="sm"
                variant="danger"
                icon={<Trash2 size={12} />}
                aria-label={`Delete ${p.title}`}
                onClick={() => {
                  setPosts((all) => all.filter((x) => x.id !== p.id))
                  setNotice(`Deleted "${p.title}" from the archive.`)
                }}
              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="panel__foot">
                    <span>Mass delete is available from the header. Pinned posts are skipped by the follower rule.</span>
                  </div>
                </Panel>

                <Panel title="November 2026" hint="3 posts, kept for reference" flush>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Post</th>
                        <th className="num">Likes</th>
                        <th className="num">Comments</th>
                        <th className="num">Revenue</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {archiveExtras.map((p) => (
                        <tr key={p.id}>
                          <td className="num">{p.date}</td>
                          <td>
                            <div className="table__name">{p.title}</div>
                            <div className="table__sub">{p.time}</div>
                          </td>
                          <td className="num">{p.likes}</td>
                          <td className="num">{p.comments}</td>
                          <td className="num">{money(p.revenue)}</td>
                          <td>
                            <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                              <Btn
                                size="sm"
                                variant="ghost"
                                icon={<RotateCcw size={12} />}
                                onClick={() => setNotice(`"${p.title}" queued again for Dec 21, 20:45.`)}
                              >
                                Repost
                              </Btn>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Panel>
              </div>
            ) : null}
          </div>

          <div className="stack">
            <Panel
              title="Posting time slots"
              hint="1 to 4 a day. Minutes are randomised inside a 20 minute window."
              actions={<Badge tone="quiet">8 a week</Badge>}
            >
              {Object.entries(slots).map(([day, times]) => (
                <div className="row row--between" key={day} style={{ padding: '5px 0' }}>
                  <span className="meta" style={{ width: 34 }}>
                    {day}
                  </span>
                  <div className="row row--wrap" style={{ gap: 4, flex: 1 }}>
                    {times.map((t, i) => (
                      <button
                        key={`${t}-${i}`}
                        className="badge"
                        title="Remove this slot"
                        onClick={() => removeSlot(day, i)}
                        style={{ cursor: 'pointer', fontVariantNumeric: 'tabular-nums' }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <button
                    className="btn btn--ghost btn--icon"
                    style={{ width: 22, height: 22 }}
                    onClick={() => addSlot(day)}
                    aria-label={`Add a ${day} slot`}
                  >
                    <Plus size={12} />
                  </button>
                </div>
              ))}
              <p className="hint" style={{ marginTop: 10, borderTop: '1px solid var(--line-soft)', paddingTop: 10 }}>
                Europe/Lisbon. Most fans are online between 20:00 and 23:00 local.
              </p>
            </Panel>

            <Panel title="Defaults" hint="Used when you do not set these per post">
              <div className="stack stack--sm">
                <Field label="Audience">
                  <select
                    className="select select--sm"
                    value={defaultAudience}
                    onChange={(e) => setDefaultAudience(e.target.value as Audience)}
                  >
                    <option>Public</option>
                    <option>Subscribers</option>
                    <option>Followers</option>
                    <option>Trial</option>
                  </select>
                </Field>
                <Field label="Paid price" hint="Minimum $3.00. Free posts ignore this.">
                  <div className="row" style={{ gap: 6 }}>
                    <input
                      className="input input--sm"
                      value={defaultPrice}
                      onChange={(e) => setDefaultPrice(e.target.value)}
                      inputMode="decimal"
                      aria-label="Default paid price"
                    />
                    <Btn size="sm" onClick={saveEdge}>
                      Save
                    </Btn>
                  </div>
                </Field>
              </div>
            </Panel>

            <Panel title="Autonomy" hint={autonomous ? 'AI fills the next open slot without asking' : 'Every post waits for your review'}>
              <div className="row row--between">
                <span style={{ fontSize: 13 }}>Autonomous scheduling</span>
                <Switch checked={autonomous} onChange={setAutonomous} />
              </div>
              <p className="hint" style={{ marginTop: 8 }}>
                {autonomous
                  ? 'Carousels are grouped up to 5 frames. Nothing explicit goes to the public feed.'
                  : 'You get a review list each morning. Nothing goes out until you approve it.'}
              </p>
            </Panel>

            <Panel
              title="Follower visibility rule"
              hint="Move older posts to subscribers only"
              actions={<Eye size={14} style={{ color: 'var(--text-faint)' }} />}
            >
              <div className="stack stack--sm">
                <Seg
                  value={keepBy}
                  onChange={setKeepBy}
                  options={[
                    { value: 'count', label: 'Latest N' },
                    { value: 'days', label: 'Last X days' },
                  ]}
                />
                <div className="row" style={{ gap: 8 }}>
                  <input
                    className="input input--sm"
                    value={keepValue}
                    onChange={(e) => setKeepValue(e.target.value.replace(/[^0-9]/g, ''))}
                    style={{ width: 74 }}
                    aria-label={keepBy === 'count' ? 'Number of posts to keep public' : 'Number of days to keep public'}
                  />
                  <span className="meta">{keepBy === 'count' ? 'posts stay public' : 'days stay public'}</span>
                </div>
                <div className="row row--between">
                  <span className="meta">Skip paid posts</span>
                  <Switch checked={skipPaid} onChange={setSkipPaid} />
                </div>
                <div className="row row--between">
                  <span className="meta">Skip pinned posts</span>
                  <Switch checked={skipPinned} onChange={setSkipPinned} />
                </div>
                <div className="panel panel--plain" style={{ padding: '2px 12px' }}>
                  <KV k="Would move" v="38 posts" />
                  <KV k="Stay public" v="12 posts" />
                  <KV k="Skipped" v={`${skipPaid ? 8 : 0} paid, ${skipPinned ? 3 : 0} pinned`} />
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Btn size="sm" variant="line" icon={<Eye size={12} />} onClick={() => setTab('list')}>
                    Preview
                  </Btn>
                  <Btn
                    size="sm"
                    variant="primary"
                    onClick={() => setNotice('Rule saved. "Run now" would move 38 posts to subscribers only.')}
                  >
                    Save
                  </Btn>
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => setNotice('Run now is off in this prototype. On the live app it moves 38 posts once.')}
                  >
                    Run now
                  </Btn>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </div>

      <div className="split" style={{ marginTop: 16 }}>
        <Panel
          title="Feed planner"
          hint="The weekly plan the AI fills. A slot is a plan, not a sent post."
          actions={<Badge tone="quiet">Plan only</Badge>}
        >
          <div className="row row--between" style={{ marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 13 }}>Auto-fill the next open slot</div>
              <p className="hint">
                On means the AI picks the post for each slot. Off means you pick it.
              </p>
            </div>
            <Switch checked={feed.auto} onChange={(v) => setFeed((f) => ({ ...f, auto: v }))} />
          </div>

          {feed.slots.map((slot) => (
            <div
              key={slot.id}
              className="row"
              style={{ padding: '6px 0', borderBottom: '1px solid var(--line-soft)', gap: 6 }}
            >
              <select
                className="select select--sm"
                style={{ width: 78 }}
                value={slot.day}
                aria-label="Slot day"
                onChange={(e) =>
                  setFeed((f) => ({
                    ...f,
                    slots: f.slots.map((s) => (s.id === slot.id ? { ...s, day: e.target.value } : s)),
                  }))
                }
              >
                {FEED_DAYS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <input
                className="input input--sm"
                style={{ width: 92 }}
                type="time"
                value={slot.time}
                aria-label="Slot time"
                onChange={(e) =>
                  setFeed((f) => ({
                    ...f,
                    slots: f.slots.map((s) => (s.id === slot.id ? { ...s, time: e.target.value } : s)),
                  }))
                }
              />
              <select
                className="select select--sm"
                style={{ flex: 1, minWidth: 0 }}
                value={slot.kind}
                aria-label="Slot kind"
                onChange={(e) =>
                  setFeed((f) => ({
                    ...f,
                    slots: f.slots.map((s) =>
                      s.id === slot.id ? { ...s, kind: e.target.value as FeedSlot['kind'] } : s,
                    ),
                  }))
                }
              >
                {FEED_KINDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <Btn
                size="sm"
                variant="ghost"
                icon={<Trash2 size={12} />}
                aria-label={`Remove the ${slot.day} slot`}
                onClick={() => setFeed((f) => ({ ...f, slots: f.slots.filter((s) => s.id !== slot.id) }))}
              />
            </div>
          ))}

          <div className="row" style={{ marginTop: 10, gap: 6 }}>
            <Btn
              size="sm"
              variant="line"
              icon={<Plus size={12} />}
              onClick={() =>
                setFeed((f) => ({
                  ...f,
                  slots: [
                    ...f.slots,
                    { id: `f${Date.now()}`, day: 'Tue', time: '21:00', kind: 'Photo set' },
                  ],
                }))
              }
            >
              Add slot
            </Btn>
            <span className="meta">{feed.slots.length} slots a week</span>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            The plan is saved in this browser. This console does not post, so nothing goes out from here.
          </p>
        </Panel>

        <Panel
          title="Stories"
          hint="Short posts that live 24 hours"
          actions={<Badge tone="gilt">{feed.stories.length} planned</Badge>}
        >
          <div className="stack stack--sm">
            {feed.stories.map((story) => (
              <div key={story.id} className="stack stack--sm">
                <div className="row" style={{ gap: 6 }}>
                  <input
                    className="input input--sm"
                    value={story.caption}
                    placeholder="Caption"
                    aria-label="Story caption"
                    onChange={(e) =>
                      setFeed((f) => ({
                        ...f,
                        stories: f.stories.map((s) =>
                          s.id === story.id ? { ...s, caption: e.target.value } : s,
                        ),
                      }))
                    }
                  />
                  <Btn
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={12} />}
                    aria-label="Remove story"
                    onClick={() =>
                      setFeed((f) => ({ ...f, stories: f.stories.filter((s) => s.id !== story.id) }))
                    }
                  />
                </div>
                <div className="row row--between">
                  <select
                    className="select select--sm"
                    style={{ width: 130 }}
                    value={story.audience}
                    aria-label="Story audience"
                    onChange={(e) =>
                      setFeed((f) => ({
                        ...f,
                        stories: f.stories.map((s) =>
                          s.id === story.id ? { ...s, audience: e.target.value } : s,
                        ),
                      }))
                    }
                  >
                    <option>Subscribers</option>
                    <option>Followers</option>
                    <option>Trial</option>
                  </select>
                  <span className="meta">Lives 24 hours</span>
                </div>
                <hr className="rule" />
              </div>
            ))}
            <Btn
              size="sm"
              variant="line"
              icon={<Plus size={12} />}
              onClick={() =>
                setFeed((f) => ({
                  ...f,
                  stories: [...f.stories, { id: `s${Date.now()}`, caption: '', audience: 'Subscribers' }],
                }))
              }
            >
              Add story
            </Btn>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            A story slot is a plan. Posting to Fanvue from this console is not wired.
          </p>
        </Panel>
      </div>

      {/* post editor */}
      <Drawer
        open={!!editing}
        onClose={() => {
          setEditId(null)
          setConfirm(false)
        }}
        title={editing ? editing.title : 'Post'}
        footer={
          <>
            <Btn
              variant="primary"
              onClick={() => {
                setNotice(`Saved Dec ${editing?.day}, ${editing?.time}.`)
                setEditId(null)
              }}
            >
              Save post
            </Btn>
            <Btn variant="ghost" onClick={() => setEditId(null)}>
              Cancel
            </Btn>
            <span className="spacer" />
            <Btn variant="danger" icon={<Trash2 size={13} />} onClick={() => setConfirm(true)}>
              Delete
            </Btn>
          </>
        }
      >
        {editing ? (
          <div className="stack">
            <div className="row row--wrap" style={{ gap: 6 }}>
              <Badge tone={editing.state === 'posted' ? 'jade' : 'quiet'}>
                {editing.state === 'posted' ? 'Sent' : editing.state === 'scheduled' ? 'Scheduled' : 'Draft'}
              </Badge>
              <Badge>{editing.audience}</Badge>
              {editing.byAI ? <Badge tone="live">Filled by AI</Badge> : null}
              {editing.price ? <Badge tone="gilt">{money(editing.price)}</Badge> : <Badge tone="quiet">Free</Badge>}
            </div>

            <Panel title="Artist's own place" hint="Caption in your voice. 340 characters used of 2,200.">
              <textarea
                className="textarea"
                defaultValue={caption(editing)}
                aria-label="Caption"
                style={{ minHeight: 110 }}
              />
              <div className="row" style={{ marginTop: 8, gap: 6 }}>
                <Btn size="sm" variant="line" icon={<Sparkles size={12} />}>
                  Rewrite in my tone
                </Btn>
                <Btn size="sm" variant="ghost">
                  Suggest 3 openers
                </Btn>
              </div>
            </Panel>

            <div className="grid grid--2">
              <Field label="Date">
                <div className="row" style={{ gap: 6 }}>
                  <CalendarDays size={14} style={{ color: 'var(--text-faint)' }} />
                  <input className="input" value={`December ${editing.day}, 2026`} readOnly aria-label="Date" />
                </div>
              </Field>
              <Field label="Time">
                <div className="row" style={{ gap: 6 }}>
                  <Clock size={14} style={{ color: 'var(--text-faint)' }} />
                  <input className="input" defaultValue={editing.time} aria-label="Time" />
                </div>
              </Field>
              <Field label="Audience">
                <select className="select" defaultValue={editing.audience} aria-label="Audience">
                  <option>Public</option>
                  <option>Subscribers</option>
                  <option>Followers</option>
                  <option>Trial</option>
                </select>
              </Field>
              <Field label="Price" hint="Leave empty for a free post. Minimum $3.00.">
                <input
                  className="input"
                  defaultValue={editing.price ?? ''}
                  placeholder="Free"
                  aria-label="Price"
                  inputMode="decimal"
                />
              </Field>
            </div>

            <Panel title="Media" hint="From the vault. 1 item, no carousel.">
              <div className="row" style={{ gap: 10 }}>
                <span
                  className="media__art grain"
                  style={{
                    width: 74,
                    aspectRatio: '1 / 1',
                    background: 'linear-gradient(145deg, #4a2f52, #241a2c 70%)',
                    borderRadius: 6,
                  }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13 }}>{editing.title}</div>
                  <p className="hint">Carousel grouping: off for this post</p>
                </div>
                <Btn size="sm" variant="line" icon={<Layers size={12} />}>
                  Change
                </Btn>
              </div>
            </Panel>

            {editing.state === 'scheduled' ? (
              <p className="hint">
                Posts go out through the Fanvue API. If the connection drops, the post is retried twice and then
                marked failed.
              </p>
            ) : null}

            {confirm ? (
              <div className="alert alert--rouge" style={{ flexDirection: 'column', gap: 8 }}>
                <span>Delete this post from the plan?</span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setPosts((all) => all.filter((p) => p.id !== editing.id))
                      setNotice('Post deleted from the plan.')
                      setEditId(null)
                      setConfirm(false)
                    }}
                  >
                    Delete post
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setConfirm(false)}>
                    Keep
                  </Btn>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      {/* AI scheduler */}
      <Modal
        open={wizard}
        onClose={() => setWizard(false)}
        title="AI scheduler"
        hint={['Set up', 'Processing', 'Review 12 posts', 'Schedule'][step]}
        footer={
          <>
            {step > 0 ? (
              <Btn variant="ghost" onClick={() => setStep(step - 1)}>
                Back
              </Btn>
            ) : null}
            {step < 3 ? (
              <Btn variant="primary" onClick={() => setStep(step + 1)}>
                {step === 1 ? 'See proposals' : 'Continue'}
              </Btn>
            ) : (
              <Btn
                variant="primary"
                onClick={() => {
                  setWizard(false)
                  setNotice('12 posts scheduled into the next 12 open slots. The first goes out Dec 11 at 20:20.')
                }}
              >
                Schedule 12 posts
              </Btn>
            )}
          </>
        }
      >
        <div className="stack">
          <div className="row" style={{ gap: 6, marginBottom: 4 }}>
            {[0, 1, 2, 3].map((s) => (
              <span
                key={s}
                style={{
                  flex: 1,
                  height: 2,
                  borderRadius: 2,
                  background: s <= step ? 'var(--rouge)' : 'var(--line)',
                }}
              />
            ))}
          </div>

          {step === 0 ? (
            <div className="stack stack--sm">
              <Field label="Media source">
                <select className="select" defaultValue="Vault, untouched items">
                  <option>Vault, untouched items (7)</option>
                  <option>Vault, all items (18)</option>
                  <option>Upload new files</option>
                </select>
              </Field>
              <div className="grid grid--2">
                <Field label="Posts to fill" hint="The scheduler stops when the slots run out.">
                  <input className="input" defaultValue="12" inputMode="numeric" aria-label="Posts to fill" />
                </Field>
                <Field label="Audience">
                  <select className="select" defaultValue={defaultAudience}>
                    <option>Public</option>
                    <option>Subscribers</option>
                    <option>Followers</option>
                    <option>Trial</option>
                  </select>
                </Field>
              </div>
              <div className="row row--between">
                <div>
                  <div style={{ fontSize: 13 }}>Group similar frames into carousels</div>
                  <p className="hint">Maximum 5 frames per carousel. Explicit frames stay single.</p>
                </div>
                <Switch checked onChange={() => {}} />
              </div>
              <div className="row row--between">
                <div>
                  <div style={{ fontSize: 13 }}>Review before scheduling</div>
                  <p className="hint">Off means the posts go straight into the open slots.</p>
                </div>
                <Switch checked={!autonomous} onChange={(v) => setAutonomous(!v)} />
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="stack stack--sm">
              <p className="lede" style={{ fontSize: 13.5 }}>
                Reading 7 vault items and 14 days of sales. This runs on your own model, so nothing leaves your
                account.
              </p>
              {[
                'Read 7 unused items and their AI descriptions',
                'Grouped 12 frames into 3 carousels',
                'Matched captions to your tone examples',
                'Priced 8 posts from past unlock rates',
                'Filled the next 12 open slots from Dec 11',
              ].map((line) => (
                <div className="row" key={line} style={{ gap: 8, fontSize: 13 }}>
                  <span style={{ color: 'var(--jade)', display: 'inline-flex' }}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  {line}
                </div>
              ))}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="stack stack--sm">
              <p className="hint">4 of 12 shown. Free or paid is per post. Paid posts start at $3.00.</p>
              <table className="table">
                <thead>
                  <tr>
                    <th>Slot</th>
                    <th>Post</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { id: 'P-1', slot: 'Dec 11, 20:20', title: 'Hallway mirror, single', price: 12 },
                    { id: 'P-2', slot: 'Dec 12, 19:45', title: 'Kitchen set, 4 frames', price: 22 },
                    { id: 'P-3', slot: 'Dec 13, 21:10', title: 'Balcony, teaser frame', price: 34 },
                    { id: 'P-4', slot: 'Dec 14, 20:00', title: 'Studio contact sheet, 3', price: 0 },
                  ].map((row) => (
                    <tr key={row.id}>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        {row.slot}
                      </td>
                      <td>
                        <div className="table__name">{row.title}</div>
                        <div className="table__sub">{row.price ? money(row.price) : 'Free teaser'}</div>
                      </td>
                      <td>
                        <Seg
                          value={proposal[row.id]}
                          onChange={(v) => setProposal((p) => ({ ...p, [row.id]: v }))}
                          options={[
                            { value: 'free', label: 'Free' },
                            { value: 'paid', label: 'Paid' },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row row--between">
                <span className="meta">8 paid, 4 free</span>
                <span className="meta">Total price if all sell once: {money(742)}</span>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="stack stack--sm">
              <div className="panel panel--plain" style={{ padding: '2px 14px' }}>
                <KV k="Posts" v="12 into 12 open slots" />
                <KV k="First slot" v="Dec 11, 20:20" />
                <KV k="Last slot" v="Dec 31, 21:20" />
                <KV k="Paid" v="8 posts, $3.00 to $34.00" />
                <KV k="Skipped" v="3 L4 items, no interest signal" />
                <KV k="Mode" v={autonomous ? 'Goes live without review' : 'Waits for your review'} />
              </div>
              <p className="hint">
                Nothing is sent to fans from this screen. Only posts are scheduled, and each one can be edited
                from the calendar.
              </p>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="row" style={{ gap: 5 }}>
      <span
        className={`cal__post ${className}`}
        style={{ width: 16, height: 12, padding: 0, cursor: 'default' }}
      />
      <span className="meta">{label}</span>
    </span>
  )
}
