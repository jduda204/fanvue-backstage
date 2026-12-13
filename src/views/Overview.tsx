import { useState } from 'react'
import {
  ArrowRight,
  Bot,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Eye,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react'
import {
  Badge,
  Btn,
  CheckRow,
  KV,
  Line,
  Meter,
  PageHead,
  Panel,
  Seg,
  Stat,
  Switch,
} from '../components/ui'
import {
  activity,
  blocking,
  checklist,
  funnel,
  money,
  num,
  posts,
  revenue,
  revenueDays,
} from '../data'
import { go } from '../nav'

const kindDot: Record<string, string> = {
  sale: 'dot--gilt',
  review: 'dot--live',
  escalation: 'dot--live',
  system: '',
  growth: 'dot--jade',
  ai: 'dot--live',
  send: '',
}

export default function Overview() {
  const [range, setRange] = useState<'7' | '14'>('14')
  const [goal, setGoal] = useState('highest')
  const [aiReplies, setAiReplies] = useState(true)
  const [ppv, setPpv] = useState(true)
  const [quiet, setQuiet] = useState(false)
  const [comments, setComments] = useState(true)

  const series = range === '7' ? revenueDays.slice(-7) : revenueDays
  const upcoming = posts.filter((p) => p.state !== 'posted').slice(0, 3)
  const fixable = checklist.filter((c) => c.state !== 'done').length

  return (
    <div className="page">
      <PageHead
        title={
          <>
            Tonight, {money(revenue.today).replace('.00', '')} <em>in</em>.
          </>
        }
        lede="The balcony clip did most of it. Two offers are waiting for your yes before midnight."
        actions={
          <>
            <Btn variant="line" onClick={() => go('storefront')}>
              Preview storefront
            </Btn>
            <Btn variant="primary" icon={<Bot size={14} />} onClick={() => go('inbox')}>
              Review 2 offers
            </Btn>
          </>
        }
      />

      <div className="stack">
        <Panel flush>
          <div className="statgrid">
            <Stat
              label="AI revenue today"
              value="$1,046"
              note={
                <>
                  <b>+28%</b> on yesterday
                </>
              }
            />
            <Stat
              label="Unlock rate"
              value="38.4%"
              note={
                <>
                  <b>+4.1</b> points this week
                </>
              }
            />
            <Stat
              label="Waiting on you"
              value="2"
              note={
                <>
                  <Clock size={12} /> oldest 14 min ago
                </>
              }
            />
            <Stat
              label="AI spend today"
              value="$6.12"
              note={<>0.6% of revenue · 1.4M tokens</>}
            />
          </div>
        </Panel>

        <div className="split">
          <div className="stack">
            <Panel
              title="Live activity"
              hint="What the AI has done since you last looked."
              actions={
                <Btn size="sm" variant="ghost" icon={<ArrowRight size={13} />} onClick={() => go('inbox')}>
                  Open inbox
                </Btn>
              }
              flush
            >
              <div className="feed">
                {activity.map((a) => (
                  <button
                    className="feeditem"
                    key={a.id}
                    onClick={() => go(a.kind === 'sale' || a.kind === 'growth' ? 'fans' : 'inbox')}
                  >
                    <span className={`dot ${kindDot[a.kind] ?? ''}`} style={{ marginTop: 7 }} />
                    <div className="feeditem__body">
                      <div className="feeditem__line">
                        <b>{a.who}</b>
                        {a.line}
                        {a.amount ? (
                          <Badge tone="gilt">{money(a.amount).replace('.00', '')}</Badge>
                        ) : null}
                      </div>
                      <div className="feeditem__time">{a.time}</div>
                    </div>
                  </button>
                ))}
              </div>
              <div className="panel__foot">
                <span className="live-tag">
                  <i />
                  214 chats ready
                </span>
                <span>·</span>
                <span>6 need a person</span>
                <span className="spacer" />
                <span>health 98%</span>
              </div>
            </Panel>

            <Panel
              title="Revenue"
              hint="Everything fans paid through Fanvue, before fees."
              actions={
                <Seg
                  options={[
                    { value: '7', label: '7 days' },
                    { value: '14', label: '14 days' },
                  ]}
                  value={range}
                  onChange={setRange}
                />
              }
            >
              <div className="row row--between" style={{ alignItems: 'flex-end', marginBottom: 6 }}>
                <div>
                  <div className="serif" style={{ fontSize: 34, lineHeight: 1 }}>
                    {money(revenue.week).replace('.00', '')}
                  </div>
                  <div className="meta" style={{ marginTop: 4 }}>
                    this week · <b style={{ color: 'var(--jade)', fontWeight: 500 }}>+22%</b> on last week
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="meta">net after fees</div>
                  <div className="num" style={{ fontSize: 15 }}>
                    {money(revenue.net).replace('.00', '')}
                  </div>
                </div>
              </div>
              <Line data={series} height={104} />
              <div className="bars__axis" style={{ marginTop: 2 }}>
                <span>{range === '7' ? 'Dec 4' : 'Nov 27'}</span>
                <span>today</span>
              </div>
              <hr className="rule" style={{ margin: '14px 0 4px' }} />
              <KV k="PPV sales" v={`${revenue.ppvSales} · ${money(6_918)}`} />
              <KV k="Tips" v={money(revenue.tips)} />
              <KV k="Subscriptions" v={`${revenue.subscribersNew} new, 31 lost`} />
            </Panel>

            <div className="grid grid--2">
              <Panel title="Views to paid" hint="Last 7 days, all chats.">
                <div className="stack stack--sm">
                  {funnel.map((f, i) => {
                    const top = funnel[0].value
                    const prev = i === 0 ? null : funnel[i - 1].value
                    return (
                      <div key={f.stage}>
                        <div className="row row--between" style={{ marginBottom: 4 }}>
                          <span style={{ fontSize: 13 }}>{f.stage}</span>
                          <span className="meta num">
                            {num(f.value)}
                            {prev ? ` · ${Math.round((f.value / prev) * 100)}%` : ''}
                          </span>
                        </div>
                        <Meter value={(f.value / top) * 100} tone={i === funnel.length - 1 ? 'gilt' : undefined} />
                      </div>
                    )
                  })}
                </div>
                <p className="hint" style={{ marginTop: 12 }}>
                  Two fans bought after the 21:00 post. The teaser is doing more work than the paid set.
                </p>
              </Panel>

              <Panel
                title="Next up"
                hint="Scheduled by you and by the AI scheduler."
                actions={
                  <Btn size="sm" variant="ghost" icon={<ChevronRight size={13} />} onClick={() => go('posting')}>
                    Calendar
                  </Btn>
                }
              >
                <div className="stack stack--sm">
                  {upcoming.map((p) => (
                    <button
                      key={p.id}
                      className="row row--between"
                      onClick={() => go('posting')}
                      style={{
                        background: 'none',
                        border: 0,
                        borderBottom: '1px solid var(--line-soft)',
                        padding: '0 0 9px',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        alignItems: 'flex-start',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{p.title}</div>
                        <div className="meta" style={{ fontSize: 12 }}>
                          Dec {p.day} · {p.time} · {p.audience}
                        </div>
                      </div>
                      {p.price ? <Badge tone="gilt">${p.price}</Badge> : <Badge tone="quiet">Free</Badge>}
                    </button>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  12 slots open this week. The scheduler fills 2 a day at random minutes.
                </p>
              </Panel>
            </div>
          </div>

          <div className="stack">
            <Panel
              title="Before you go live"
              hint={`${fixable} things still open.`}
              actions={<Badge tone={fixable ? 'gilt' : 'jade'}>{fixable ? 'Needs you' : 'Ready'}</Badge>}
            >
              <div>
                {checklist.map((c) => (
                  <CheckRow
                    key={c.title}
                    state={c.state}
                    title={c.title}
                    body={c.body}
                    action={
                      <Btn size="sm" variant="ghost" onClick={() => go('settings')} style={{ height: 22, padding: '0 6px' }}>
                        {c.action}
                      </Btn>
                    }
                  />
                ))}
              </div>
            </Panel>

            <Panel title="What is blocking sales" hint="Each line links to the fix." flush>
              {blocking.map((b) => (
                <button
                  key={b.title}
                  className="feeditem"
                  onClick={() => go(b.title.includes('vault') ? 'vault' : b.title.includes('chat') ? 'inbox' : 'campaigns')}
                >
                  <span className={`dot ${b.tone === 'warn' ? 'dot--gilt' : ''}`} style={{ marginTop: 6 }} />
                  <div className="feeditem__body">
                    <div className="feeditem__line">{b.title}</div>
                    <div className="feeditem__time" style={{ color: 'var(--text-dim)' }}>
                      {b.link} →
                    </div>
                  </div>
                </button>
              ))}
            </Panel>
          </div>
        </div>

        <Panel
          title="Control deck"
          hint="May I?" 
          actions={
            <span className="row" style={{ gap: 6 }}>
              <Badge tone="live">
                <span className="dot dot--live" /> running
              </Badge>
              <span className="meta">changes apply to new messages only</span>
            </span>
          }
        >
          <div className="grid grid--2" style={{ gap: 24 }}>
            <div className="stack stack--sm">
              <div className="row row--between">
                <span className="row" style={{ gap: 7 }}>
                  <MessageSquare size={14} color="var(--text-faint)" />
                  <span>AI replies to every chat</span>
                </span>
                <Switch checked={aiReplies} onChange={setAiReplies} />
              </div>
              <div className="row row--between">
                <span className="row" style={{ gap: 7 }}>
                  <CircleDollarSign size={14} color="var(--text-faint)" />
                  <span>PPV offers inside chats</span>
                </span>
                <Switch checked={ppv} onChange={setPpv} />
              </div>
              <div className="row row--between">
                <span className="row" style={{ gap: 7 }}>
                  <Users size={14} color="var(--text-faint)" />
                  <span>Quiet fan sequences</span>
                </span>
                <Switch checked={quiet} onChange={setQuiet} />
              </div>
              <div className="row row--between">
                <span className="row" style={{ gap: 7 }}>
                  <Sparkles size={14} color="var(--text-faint)" />
                  <span>AI comment replies on posts</span>
                </span>
                <Switch checked={comments} onChange={setComments} />
              </div>
            </div>

            <div className="stack stack--sm">
              <div className="label">Goal this month</div>
              <div className="row row--wrap">
                {[
                  { id: 'subs', label: 'More subscribers' },
                  { id: 'highest', label: 'Highest earnings' },
                  { id: 'ppv', label: 'More PPV' },
                  { id: 'gfe', label: 'Girlfriend experience' },
                ].map((g) => (
                  <button
                    key={g.id}
                    className={`pill${goal === g.id ? ' is-active' : ''}`}
                    onClick={() => setGoal(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <p className="hint" style={{ marginTop: 2 }}>
                The goal changes which offers the AI prefers, and how hard it pushes. It never changes the pitch rules.
              </p>
              <hr className="rule" />
              <div className="row row--between">
                <span className="row" style={{ gap: 7 }}>
                  <Eye size={14} color="var(--text-faint)" />
                  <span>Daily AI spend cap</span>
                </span>
                <span className="num" style={{ fontSize: 13 }}>
                  $12.00 of $20.00
                </span>
              </div>
              <Meter value={60} />
              <div className="row row--between" style={{ marginTop: 2 }}>
                <span className="meta">
                  <TrendingUp size={12} /> $6.12 spent today
                </span>
                <Btn size="sm" variant="ghost" onClick={() => go('settings')}>
                  Change cap
                </Btn>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
