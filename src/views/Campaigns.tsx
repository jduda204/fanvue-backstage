import { useState } from 'react'
import {
  ArrowUpRight,
  Clock,
  Info,
  MessageSquare,
  RotateCcw,
  Sparkles,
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

type Tab = 'dm' | 'quiet' | 'scripts'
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

export default function Campaigns() {
  const [tab, setTab] = useState<Tab>('dm')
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
        lede="One place for mass DMs, quiet fan sequences and scripts. Every send is written in Mira's voice and held to the same limits."
        actions={
          <>
            <Btn variant="line" icon={<ArrowUpRight size={14} />} onClick={() => setTab('scripts')}>
              View live runs
            </Btn>
            <Btn variant="primary" icon={<Zap size={14} />} onClick={() => setTab('dm')}>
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
            { value: 'dm', label: 'Mass DMs' },
            { value: 'quiet', label: 'Re-engagement' },
            { value: 'scripts', label: 'Scripts' },
          ]}
        />
        <span className="meta">
          {tab === 'dm'
            ? 'Sent to a chosen audience, once, from the queue.'
            : tab === 'quiet'
              ? 'Wakes fans who stopped replying. Off until you turn it on.'
              : 'Step by step flows the AI matches to a chat.'}
        </span>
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
                      <span className="label">Options in Mira's voice</span>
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
    </div>
  )
}
