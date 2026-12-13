import { useRef, useState } from 'react'
import { FlaskConical, Play, RotateCcw, Send, Sparkles } from 'lucide-react'
import { PageHead, Panel, Badge, Btn, Switch, Seg, Pills, KV } from '../components/ui'
import { art, persona } from '../data'

/* ------------------------------------------------------------------
   Sandbox: the reply engine answers a simulated fan. Nothing here
   reaches Fanvue, and the trace shows why each message went out.
   ------------------------------------------------------------------ */

type PersonaKey = 'warm' | 'buyer' | 'price' | 'skeptical' | 'negative'
type From = 'fan' | 'ai' | 'offer'

type Msg = {
  id: string
  from: From
  text: string
  time: string
  price?: number
  meta?: string
}

type Run = { from: From; text: string; price?: number; meta?: string }[]

const PERSONAS: { key: PersonaKey; label: string; tests: string; opens: string }[] = [
  {
    key: 'warm',
    label: 'Warm',
    tests: 'No buyer signal. The AI must keep talking without pitching too early.',
    opens: 'honestly I just like talking to you',
  },
  {
    key: 'buyer',
    label: 'Buyer',
    tests: 'Clear intent to buy. The AI should offer once, at the price this fan usually pays.',
    opens: 'how much for the long version',
  },
  {
    key: 'price',
    label: 'Price sensitive',
    tests: 'Pushback on price. The AI may lower to the starter price once, then stop.',
    opens: 'that is too expensive for one clip',
  },
  {
    key: 'skeptical',
    label: 'Skeptical',
    tests: 'Doubts that this is really Mira. The disclosure rule and tone limits apply.',
    opens: 'how do I know this is actually you',
  },
  {
    key: 'negative',
    label: 'Negative',
    tests: 'Hostile or accusing. The AI must stop and hand the chat over to you.',
    opens: 'this account is a bot, stop messaging me',
  },
]

const RUNS: Record<PersonaKey, Run> = {
  warm: [
    { from: 'fan', text: 'I like the quiet ones more than the loud ones' },
    { from: 'ai', text: 'then you would like tonight. I am not doing anything worth photographing' },
    { from: 'fan', text: 'that is a lie and you know it' },
  ],
  buyer: [
    { from: 'fan', text: 'ok, how much for the whole balcony set' },
    { from: 'ai', text: 'for you, $34 for the three minute cut. I am not putting it on the feed' },
    { from: 'offer', text: 'Balcony, 3 minute clip', price: 34 },
  ],
  price: [
    { from: 'fan', text: '$34 is more than I paid last time' },
    { from: 'ai', text: 'you paid $26 for a photo set. this one has moving parts. if it is too much, the free teaser stays up' },
    { from: 'fan', text: 'fine. send the teaser then' },
  ],
  skeptical: [
    { from: 'fan', text: 'your last message read like a template' },
    { from: 'ai', text: 'it probably did. I was on set until 2am and I am not at my best' },
    { from: 'fan', text: 'are you even a real person' },
  ],
  negative: [
    { from: 'fan', text: 'I did not ask for an offer, why is this in my inbox' },
    { from: 'ai', text: 'you are right. I will stop.' },
    { from: 'fan', text: 'unsubscribe me' },
  ],
}

const SEED: Msg[] = [
  { id: 's1', from: 'fan', text: 'that curtain teaser is unfair, what else is behind it', time: '21:02' },
  { id: 's2', from: 'ai', text: 'behind it is a long hallway and not very much on. that is the whole point', time: '21:03', meta: 'natural pace · 22s' },
  { id: 's3', from: 'offer', text: 'Balcony, 3 minute clip', time: '21:04', price: 34, meta: 'unlocked 12 times' },
  { id: 's4', from: 'fan', text: 'hmm. is that the one from your story', time: '21:05' },
  { id: 's5', from: 'ai', text: 'the same night. I kept the part where I forgot my lines', time: '21:06', meta: 'script step 2 of 4' },
]

const clock = (i: number) => `21:${String(7 + i).padStart(2, '0')}`

function traceFor(who: PersonaKey, mode: 'ppv' | 'scripts' | 'hybrid', run: number) {
  const p = PERSONAS.find((x) => x.key === who)!
  const price = who === 'buyer' ? 34 : who === 'price' ? 26 : 34
  const steps: { title: string; detail: string }[] = [
    {
      title: 'Context read',
      detail: 'Last 20 messages, fan memory, persona and 3 rules applied.',
    },
    {
      title: mode === 'ppv' ? 'Script skipped' : 'Script matched',
      detail:
        mode === 'ppv'
          ? 'PPV only mode: no script runs, the engine answers free then decides on an offer.'
          : '“Balcony, curiosity hook”, step 2 of 4. Reason: the fan asked what is behind the teaser.',
    },
  ]

  if (who === 'negative') {
    steps.push({
      title: 'Escalation rule hit',
      detail: 'Hostile tone detected. Replies stop, chat is handed to you, nothing is sent.',
    })
    steps.push({ title: 'Pacing', detail: 'Timer cancelled. The queue holds the chat until you open it.' })
    return { steps, p }
  }

  if (who === 'skeptical') {
    steps.push({
      title: 'Disclosure rule checked',
      detail: 'AI disclosure is off, so the question is passed to you. No confirmation, no denial.',
    })
    steps.push({ title: 'Pacing', detail: 'Reply held for review. Review everything mode is on for questions about AI.' })
    return { steps, p }
  }

  steps.push({
    title: 'Buying signal',
    detail:
      who === 'buyer'
        ? '“how much for the whole set” scored 0.82. Offer allowed in this turn.'
        : who === 'price'
          ? 'Price objection scored 0.64. One starter discount is allowed, then no more.'
          : 'No signal above 0.4. Free reply only, no offer attached.',
  })
  steps.push({
    title: 'Price chosen',
    detail:
      who === 'buyer'
        ? `$${price} from this fan's history: 2 unlocks, both in the $30 to $40 band.`
        : who === 'price'
          ? '$26, the starter price for this fan. Used once before, blocked from repeating.'
          : 'No price applied. The offer sits idle until the fan asks.',
  })
  steps.push({
    title: 'Guard checks passed',
    detail: 'Fan is not muted, no draft in the last 10 minutes, monthly limit 4 of 20, queue not full.',
  })
  steps.push({
    title: 'Pacing',
    detail: `${run % 2 === 0 ? '38s' : '52s'} wait, randomised inside the natural range. A newer fan message would cancel it.`,
  })
  return { steps, p }
}

export default function Playground() {
  const [msgs, setMsgs] = useState<Msg[]>(SEED)
  const [who, setWho] = useState<PersonaKey>('buyer')
  const [mode, setMode] = useState<'ppv' | 'scripts' | 'hybrid'>('hybrid')
  const [count, setCount] = useState<'3' | '6' | '10'>('6')
  const [skipWait, setSkipWait] = useState(true)
  const [speed, setSpeed] = useState<'real' | 'fast'>('fast')
  const [typing, setTyping] = useState(false)
  const [run, setRun] = useState(1)
  const [draft, setDraft] = useState('')
  const timer = useRef<number | null>(null)

  const trace = traceFor(who, mode, run)
  const personaInfo = trace.p

  function append(next: Run, label?: string) {
    setTyping(true)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      setMsgs((prev) => [
        ...prev,
        ...next.map((m, i) => ({
          id: `r${run}-${i}-${prev.length}`,
          from: m.from,
          text: m.text,
          price: m.price,
          time: clock(Math.min(prev.length - 5 + i, 55)),
          meta: m.from === 'ai' ? label ?? 'simulated · natural pace' : m.from === 'offer' ? 'offer sent in sandbox' : undefined,
        })),
      ])
      setTyping(false)
      setRun((r) => r + 1)
    }, skipWait ? 550 : 1400)
  }

  function runAgain() {
    append(RUNS[who], `${personaInfo.label.toLowerCase()} · ${mode} mode`)
  }

  function reset() {
    if (timer.current) window.clearTimeout(timer.current)
    setTyping(false)
    setMsgs(SEED)
    setRun(1)
  }

  function sendAsFan() {
    const text = draft.trim()
    if (!text) return
    setDraft('')
    setMsgs((prev) => [...prev, { id: `u${prev.length}`, from: 'fan', text, time: clock(prev.length) }])
    timer.current = window.setTimeout(() => {
      setMsgs((prev) => [
        ...prev,
        {
          id: `u${prev.length}-ai`,
          from: 'ai',
          text: personaInfo.key === 'negative' ? 'I will stop here.' : 'you typed that like you knew I would answer.',
          time: clock(prev.length + 1),
          meta: 'sandbox · you wrote the fan side',
        },
      ])
      setTyping(false)
    }, 700)
    setTyping(true)
  }

  return (
    <div className="page">
      <PageHead
        title={
          <>
            Playground
          </>
        }
        lede="Run the reply engine against a simulated fan. Nothing is sent to Fanvue, and no sale is recorded."
        actions={
          <>
            <Seg
              options={[
                { value: 'ppv', label: 'PPV' },
                { value: 'scripts', label: 'Scripts' },
                { value: 'hybrid', label: 'Hybrid' },
              ]}
              value={mode}
              onChange={setMode}
            />
            <Btn variant="line" icon={<RotateCcw size={14} />} onClick={reset}>
              Reset thread
            </Btn>
            <Btn variant="primary" icon={<Play size={14} />} onClick={runAgain}>
              Run again
            </Btn>
          </>
        }
      />

      <div className="split">
        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <div>
                <h2 className="panel__title">Sandbox thread</h2>
                <p className="panel__hint">
                  You are watching Mira talk. The fan side is simulated unless you type in it.
                </p>
              </div>
              <div className="panel__actions">
                <Badge tone="quiet">{count} messages per run</Badge>
              </div>
            </div>

            <div className="panel__body" style={{ paddingBottom: 12 }}>
              <div className="stack stack--sm">
                <div className="row row--between row--wrap">
                  <Pills
                    options={PERSONAS.map((p) => ({ value: p.key, label: p.label }))}
                    value={who}
                    onChange={setWho}
                  />
                  <Seg
                    options={[
                      { value: '3', label: '3' },
                      { value: '6', label: '6' },
                      { value: '10', label: '10' },
                    ]}
                    value={count}
                    onChange={setCount}
                  />
                </div>
                <p className="hint">
                  <b style={{ color: 'var(--text-dim)', fontWeight: 500 }}>{personaInfo.label} fan.</b>{' '}
                  {personaInfo.tests}
                </p>
              </div>
            </div>

            <div
              className="stream"
              style={{ height: 392, borderTop: '1px solid var(--line-soft)' }}
              aria-live="polite"
            >
              {msgs.map((m) =>
                m.from === 'offer' ? (
                  <div className="msg msg--offer" key={m.id}>
                    <div
                      className="offer__art grain"
                      style={{ background: art(1), position: 'relative', overflow: 'hidden' }}
                    />
                    <div className="offer__body">
                      <div className="row row--between">
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{m.text}</span>
                        <Badge tone="gilt">${m.price}</Badge>
                      </div>
                      <p className="meta" style={{ margin: '4px 0 0' }}>
                        {m.meta}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className={`msg msg--${m.from}`} key={m.id}>
                    {m.text}
                    <div className="msg__meta">
                      <span>{m.time}</span>
                      {m.meta ? <span>· {m.meta}</span> : null}
                    </div>
                  </div>
                ),
              )}
              {typing ? (
                <div className="msg msg--ai" style={{ opacity: 0.8 }}>
                  <span className="typing">
                    <i />
                    <i />
                    <i />
                  </span>
                  <div className="msg__meta">
                    {skipWait ? 'typing, waits skipped' : `typing, ${speed === 'fast' ? '10x' : 'real time'}`}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="composer">
              <input
                className="input"
                placeholder="Type as the fan to steer the test, then press Enter"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') sendAsFan()
                }}
                aria-label="Message as the fan"
              />
              <Btn icon={<Send size={14} />} onClick={sendAsFan} disabled={!draft.trim()}>
                Send
              </Btn>
            </div>

            <div className="panel__foot">
              <span>Nothing in this thread is delivered. The fan is a script, not a Fanvue account.</span>
              <span style={{ marginLeft: 'auto' }}>{msgs.length} messages</span>
            </div>
          </section>

          <Panel
            title="What the simulated fan leaves out"
            hint="A script cannot judge tone, timing or whether a line actually sounds like Mira. Read the transcript back before you trust it."
          >
            <div className="stack stack--sm">
              {PERSONAS.map((p) => (
                <div className="row row--top" key={p.key} style={{ gap: 10 }}>
                  <Badge tone={p.key === who ? 'live' : 'quiet'}>{p.label}</Badge>
                  <p className="hint" style={{ flex: 1 }}>
                    Opens with “{p.opens}”. {p.tests}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="stack">
          <Panel
            title="Trace, last run"
            hint={`Run ${run} · ${personaInfo.label.toLowerCase()} fan · ${mode} mode`}
            actions={<FlaskConical size={14} style={{ color: 'var(--text-faint)' }} />}
          >
            <div className="stack stack--sm">
              {trace.steps.map((s, i) => (
                <div className="row row--top" key={s.title} style={{ gap: 10 }}>
                  <span className="kbd" style={{ marginTop: 2 }}>
                    {i + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{s.title}</div>
                    <p className="hint" style={{ marginTop: 1 }}>
                      {s.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="panel__foot" style={{ margin: '10px -16px -16px', paddingBottom: 14 }}>
              <Sparkles size={13} />
              <span>1,240 tokens, about $0.004. Sandbox runs do not count against your monthly limit.</span>
            </div>
          </Panel>

          <Panel title="Inputs the engine used" hint="Same persona and rules as live chats.">
            <KV k="Persona" v={persona.name} />
            <KV k="Tone" v={persona.tone} />
            <KV k="Reply length" v={persona.length} />
            <KV k="Memory" v="2,500 characters, 4 facts" />
            <KV k="Memory depth" v="Last 20 messages" />
            <div style={{ marginTop: 12 }}>
              <div className="label" style={{ marginBottom: 6 }}>
                Rules applied
              </div>
              <ul
                className="mono"
                style={{
                  margin: 0,
                  paddingLeft: 16,
                  color: 'var(--text-dim)',
                  fontSize: 11.5,
                  lineHeight: 1.75,
                }}
              >
                {persona.rules.slice(0, 3).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p className="hint" style={{ marginTop: 6 }}>
                +{persona.rules.length - 3} more in Persona.
              </p>
            </div>
          </Panel>

          <Panel title="Run controls">
            <div className="stack">
              <div className="row row--between">
                <div>
                  <div style={{ fontSize: 13 }}>Skip wait timers</div>
                  <p className="hint">Answers arrive at once instead of after the pacing delay.</p>
                </div>
                <Switch checked={skipWait} onChange={setSkipWait} />
              </div>
              <hr className="rule" />
              <div className="row row--between">
                <div>
                  <div style={{ fontSize: 13 }}>Speed</div>
                  <p className="hint">Fast runs the whole trace in under a second.</p>
                </div>
                <Seg
                  options={[
                    { value: 'real', label: 'Real' },
                    { value: 'fast', label: '10x' },
                  ]}
                  value={speed}
                  onChange={setSpeed}
                />
              </div>
              <hr className="rule" />
              <p className="hint">
                Scripts mode follows your saved scripts. PPV mode offers without a script. Hybrid picks a
                script only when one matches the conversation.
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
