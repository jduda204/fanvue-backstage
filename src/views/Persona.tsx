import { useState } from 'react'
import { Check, FlaskConical, Lock, Plus, Sparkles, X } from 'lucide-react'
import {
  Badge,
  Btn,
  Field,
  KV,
  Meter,
  PageHead,
  Panel,
  Seg,
  Switch,
} from '../components/ui'
import { money, persona } from '../data'
import { go } from '../nav'

const templates = [
  {
    key: 'muse',
    name: 'Seductive Muse',
    line: 'Slow, low, keeps the fan working for it. Dry humour, never eager.',
  },
  {
    key: 'companion',
    name: 'Playful Companion',
    line: 'Quick, warm, teasing. Short replies with the odd emoji.',
  },
  {
    key: 'goddess',
    name: 'Luxury Goddess',
    line: 'Unbothered, expensive, direct about price. No discounts, no rush.',
  },
  {
    key: 'custom',
    name: 'Custom',
    line: 'Your own prompt and examples. Nothing is inherited.',
  },
]

const audiences = [
  { key: 'followers', name: 'Followers', persona: 'Seductive Muse', level: 'Teasing (L1 to L2)', push: 'Low' },
  { key: 'trial', name: 'Free trial', persona: 'Playful Companion', level: 'Teasing (L2)', push: 'Medium' },
  { key: 'subs', name: 'Subscribers', persona: 'Seductive Muse', level: 'Explicit (L3 to L4)', push: 'High' },
]

export default function Persona() {
  const [name, setName] = useState(persona.name)
  const [age, setAge] = useState(String(persona.age))
  const [location, setLocation] = useState(persona.location)
  const [job, setJob] = useState(persona.job)
  const [bio, setBio] = useState(persona.bio)
  const [traits, setTraits] = useState<string[]>(persona.traits)
  const [newTrait, setNewTrait] = useState('')

  const [tone, setTone] = useState('Teasing')
  const [length, setLength] = useState('Short')
  const [energy, setEnergy] = useState('Calm')
  const [caps, setCaps] = useState('Sentence case')
  const [emoji, setEmoji] = useState('Rare, 1 in 3 messages')

  const [examples, setExamples] = useState(persona.examples)
  const [rules, setRules] = useState(persona.rules.map((r) => `${r}`).join('\n'))
  const [memory, setMemory] = useState(persona.memory)
  const [template, setTemplate] = useState('muse')
  const [disclose, setDisclose] = useState(false)
  const [audienceRows, setAudienceRows] = useState(audiences)

  const addTrait = () => {
    const t = newTrait.trim()
    if (!t || traits.includes(t)) return
    setTraits([...traits, t])
    setNewTrait('')
  }

  const sample = 'I noticed you were gone. That is all you get.'
  const sampleText =
    caps === 'Lower case'
      ? sample.toLowerCase()
      : caps === 'Sentence case'
        ? sample
        : sample.toUpperCase()

  return (
    <div className="page">
      <PageHead
        title="Persona"
        lede="The voice the AI writes in, and the lines it will not cross. Everything here is checked before a reply leaves the app."
        actions={
          <>
            <Btn variant="line" icon={<FlaskConical size={14} />} onClick={() => go('playground')}>
              Test your AI
            </Btn>
            <Btn variant="primary">Save persona</Btn>
          </>
        }
      />

      <div className="split">
        <div className="stack">
          <Panel title="Profile" hint="What the AI knows it is, before it reads a single message.">
            <div className="stack">
              <div className="grid grid--2">
                <Field label="Name">
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Age">
                  <input className="input" value={age} onChange={(e) => setAge(e.target.value)} />
                </Field>
                <Field label="Location" hint="Also sets the timezone she claims.">
                  <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
                </Field>
                <Field label="Job">
                  <input className="input" value={job} onChange={(e) => setJob(e.target.value)} />
                </Field>
              </div>

              <div>
                <div className="row row--between" style={{ marginBottom: 7 }}>
                  <span className="field__label">Traits</span>
                  <span className="meta">{traits.length} of 8</span>
                </div>
                <div className="row row--wrap" style={{ gap: 6 }}>
                  {traits.map((t) => (
                    <button
                      key={t}
                      className="pill"
                      onClick={() => setTraits(traits.filter((x) => x !== t))}
                      aria-label={`Remove ${t}`}
                    >
                      {t}
                      <X size={11} />
                    </button>
                  ))}
                </div>
                <div className="row" style={{ gap: 6, marginTop: 8 }}>
                  <input
                    className="input input--sm"
                    placeholder="Add a trait"
                    value={newTrait}
                    onChange={(e) => setNewTrait(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addTrait()
                    }}
                    style={{ maxWidth: 220 }}
                  />
                  <Btn size="sm" variant="line" onClick={addTrait} icon={<Plus size={13} />}>
                    Add
                  </Btn>
                </div>
              </div>

              <Field label="Bio" hint="Three sentences at most. The AI is told not to invent beyond it.">
                <textarea className="textarea" value={bio} onChange={(e) => setBio(e.target.value)} />
              </Field>
            </div>
          </Panel>

          <Panel title="Writing style" hint="These settings win over the model's own habits.">
            <div className="stack">
              <div className="grid grid--2">
                <Field label="Tone">
                  <Seg
                    value={tone}
                    onChange={setTone}
                    options={[
                      { value: 'Teasing', label: 'Teasing' },
                      { value: 'Warm', label: 'Warm' },
                      { value: 'Direct', label: 'Direct' },
                    ]}
                  />
                </Field>
                <Field label="Reply length">
                  <Seg
                    value={length}
                    onChange={setLength}
                    options={[
                      { value: 'Short', label: 'Short' },
                      { value: 'Balanced', label: 'Balanced' },
                      { value: 'Detailed', label: 'Detailed' },
                    ]}
                  />
                </Field>
                <Field label="Energy">
                  <Seg
                    value={energy}
                    onChange={setEnergy}
                    options={[
                      { value: 'Calm', label: 'Calm' },
                      { value: 'Bright', label: 'Bright' },
                    ]}
                  />
                </Field>
                <Field label="Capitalisation">
                  <Seg
                    value={caps}
                    onChange={setCaps}
                    options={[
                      { value: 'Sentence case', label: 'Sentence' },
                      { value: 'Lower case', label: 'Lower' },
                      { value: 'Upper case', label: 'Upper' },
                    ]}
                  />
                </Field>
              </div>

              <Field label="Emoji" hint="How often, not which ones. The model picks from a small set.">
                <select className="select" value={emoji} onChange={(e) => setEmoji(e.target.value)}>
                  <option>None</option>
                  <option>Rare, 1 in 3 messages</option>
                  <option>Often, most messages</option>
                </select>
              </Field>

              <div>
                <span className="field__label">Sample reply</span>
                <div className="stream" style={{ padding: 12, marginTop: 6, borderRadius: 8, border: '1px solid var(--line-soft)' }}>
                  <div className="msg msg--ai" style={{ maxWidth: '92%' }}>
                    {sampleText}
                    <div className="msg__meta">
                      {tone.toLowerCase()} · {length.toLowerCase()} · {emoji.toLowerCase()}
                    </div>
                  </div>
                </div>
                <p className="hint">
                  The sample shows capitalisation and length only. Real replies use the fan's own
                  messages.
                </p>
              </div>
            </div>
          </Panel>

          <Panel
            title="Training examples"
            hint="Question and answer pairs. The model copies rhythm, not wording."
            actions={<Badge tone="quiet">{examples.length} of 5</Badge>}
          >
            <div className="stack">
              {examples.map((ex, i) => (
                <div key={i} className="stack stack--sm">
                  <div className="row row--between">
                    <span className="meta">Pair {i + 1}</span>
                    <Btn
                      size="sm"
                      variant="ghost"
                      icon={<X size={12} />}
                      onClick={() => setExamples(examples.filter((_, n) => n !== i))}
                      aria-label="Remove pair"
                    />
                  </div>
                  <Field label="Fan asks">
                    <input
                      className="input"
                      value={ex.q}
                      onChange={(e) =>
                        setExamples(examples.map((x, n) => (n === i ? { ...x, q: e.target.value } : x)))
                      }
                    />
                  </Field>
                  <Field label="Mira answers">
                    <input
                      className="input"
                      value={ex.a}
                      onChange={(e) =>
                        setExamples(examples.map((x, n) => (n === i ? { ...x, a: e.target.value } : x)))
                      }
                    />
                  </Field>
                  {i < examples.length - 1 ? <hr className="rule" /> : null}
                </div>
              ))}
              <Btn
                variant="line"
                size="sm"
                icon={<Plus size={13} />}
                disabled={examples.length >= 5}
                onClick={() => setExamples([...examples, { q: '', a: '' }])}
              >
                Add a pair
              </Btn>
              <p className="hint">
                8 example messages are also on file. Pairs above 5 are ignored.
              </p>
            </div>
          </Panel>

          <Panel
            title="Conversation rules"
            hint="Checked before every reply, after the persona and before any sales step."
            actions={<span className="meta num">{rules.length} / 5,000</span>}
          >
            <div className="stack stack--sm">
              <textarea
                className="textarea"
                style={{ minHeight: 168 }}
                value={rules}
                onChange={(e) => setRules(e.target.value.slice(0, 5000))}
              />
              <p className="hint">
                One rule per line. Rules here cannot be overridden by a sales strategy or a per-fan
                setting.
              </p>
            </div>
          </Panel>

          <Panel title="Long-term memory" hint="Facts the fan stated, kept across chats. Editable.">
            <div className="stack stack--sm">
              <textarea
                className="textarea"
                style={{ minHeight: 76 }}
                value={memory}
                onChange={(e) => setMemory(e.target.value.slice(0, 2500))}
              />
              <span className="meta num" style={{ textAlign: 'right' }}>
                {memory.length} / 2,500
              </span>
            </div>
          </Panel>
        </div>

        <div className="stack">
          <Panel title="Readiness" hint="How well the persona is set up for a paid chat.">
            <div className="stack">
              <div className="row" style={{ alignItems: 'baseline', gap: 7 }}>
                <span className="serif" style={{ fontSize: 44, lineHeight: 1 }}>
                  8.4
                </span>
                <span className="meta">of 10</span>
                <Badge tone="gilt">Needs one fix</Badge>
              </div>
              <Meter value={84} tone="gilt" />
              <div className="stack stack--sm" style={{ gap: 7 }}>
                <div className="row row--top" style={{ gap: 8 }}>
                  <Check size={13} style={{ color: 'var(--jade)', marginTop: 2, flex: 'none' }} />
                  <span style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                    The dry tone holds across all 3 pairs.
                  </span>
                </div>
                <div className="row row--top" style={{ gap: 8 }}>
                  <Check size={13} style={{ color: 'var(--jade)', marginTop: 2, flex: 'none' }} />
                  <span style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                    Rules cover contact sharing, re-pitching and arguments.
                  </span>
                </div>
                <div className="row row--top" style={{ gap: 8 }}>
                  <Lock size={12} style={{ color: 'var(--gilt)', marginTop: 3, flex: 'none' }} />
                  <span style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                    No pair covers a fan asking for a discount. The AI is improvising there.
                  </span>
                </div>
              </div>
              <Btn variant="line" icon={<Sparkles size={13} />}>
                Improve with AI
              </Btn>
            </div>
          </Panel>

          <Panel title="Templates" hint="Start from a known voice, then edit.">
            <div className="stack stack--sm">
              {templates.map((t) => {
                const active = template === t.key
                return (
                  <button
                    key={t.key}
                    onClick={() => setTemplate(t.key)}
                    className="panel"
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      cursor: 'pointer',
                      borderColor: active ? 'color-mix(in srgb, var(--rouge) 45%, transparent)' : undefined,
                      background: active ? 'var(--rouge-wash)' : 'transparent',
                    }}
                    aria-pressed={active}
                  >
                    <div className="row row--between">
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{t.name}</span>
                      {active ? <Badge tone="live">In use</Badge> : null}
                    </div>
                    <p className="hint" style={{ marginTop: 3 }}>
                      {t.line}
                    </p>
                  </button>
                )
              })}
              <p className="hint">
                Template prompts are locked. Switching keeps your profile, examples and rules.
              </p>
            </div>
          </Panel>

          <Panel title="Audience voices" hint="Followers, trials and subscribers do not get the same chat.">
            <div className="stack stack--sm">
              {audienceRows.map((row, i) => (
                <div key={row.key} className="stack stack--sm">
                  <div className="row row--between">
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{row.name}</span>
                    <span className="meta">{row.level}</span>
                  </div>
                  <div className="grid grid--2" style={{ gap: 8 }}>
                    <select
                      className="select select--sm"
                      value={row.persona}
                      onChange={(e) =>
                        setAudienceRows(
                          audienceRows.map((r, n) => (n === i ? { ...r, persona: e.target.value } : r)),
                        )
                      }
                      aria-label={`Persona for ${row.name}`}
                    >
                      {templates.map((t) => (
                        <option key={t.key}>{t.name}</option>
                      ))}
                    </select>
                    <select
                      className="select select--sm"
                      value={row.push}
                      onChange={(e) =>
                        setAudienceRows(
                          audienceRows.map((r, n) => (n === i ? { ...r, push: e.target.value } : r)),
                        )
                      }
                      aria-label={`Sales push for ${row.name}`}
                    >
                      <option>Low</option>
                      <option>Medium</option>
                      <option>High</option>
                    </select>
                  </div>
                  {i < audienceRows.length - 1 ? <hr className="rule" /> : null}
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="AI disclosure" hint="What happens when a fan asks a direct question.">
            <div className="stack stack--sm">
              <Switch
                checked={disclose}
                onChange={setDisclose}
                label="Tell fans plainly when they ask about AI"
              />
              {disclose ? (
                <>
                  <div className="msg msg--ai" style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
                    Yes. I use AI to keep up with messages. I read everything myself.
                  </div>
                  <p className="hint">
                    Sent before any sales step. The chat stays open, and the fan can keep going.
                  </p>
                </>
              ) : (
                <>
                  <p className="hint">
                    Off. When a fan asks, the AI stops writing and hands the chat to you. Nothing is
                    confirmed or denied, and the fan sees no reply until you send one.
                  </p>
                  <KV k="Held chats today" v="1" />
                  <KV k="Rule in use" v="Never claim to be a person" />
                </>
              )}
              <p className="hint">
                Store listings and local law may require disclosure. Check both before you turn this
                off.
              </p>
            </div>
          </Panel>

          <Panel title="Sample earnings" hint="Based on 30 days of chat.">
            <div className="stack stack--sm">
              <KV k="Unlock rate" v="38.4%" />
              <KV k="Revenue from chat" v={money(17_690, true)} />
              <KV k="Average per fan" v={money(9.6)} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
