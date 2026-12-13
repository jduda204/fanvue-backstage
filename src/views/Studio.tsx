/* Studio: Content Studio shoots, voice notes and the reusable line library.
   The sets and the lines on this page are examples. This install has no image
   generator and no cloned voice, and the page says so in each part. */

import { useMemo, useState } from 'react'
import { Camera, Mic, Search, Sparkles, Upload, Wand2 } from 'lucide-react'
import { Badge, Btn, Field, KV, PageHead, Panel, Switch, Tabs } from '../components/ui'
import { useAiSettings } from '../autopilot'

type Tab = 'shoots' | 'voice' | 'library'

const SHOOTS = [
  {
    id: 's1',
    name: 'Morning light, bedroom',
    look: 'Soft window light. Linen. No makeup.',
    frames: 9,
    ready: true,
  },
  {
    id: 's2',
    name: 'Studio, black set',
    look: 'Low key. Hard shadow. One lamp.',
    frames: 12,
    ready: false,
  },
  {
    id: 's3',
    name: 'Balcony, night',
    look: 'City bokeh. Film grain. Warm skin.',
    frames: 6,
    ready: true,
  },
  {
    id: 's4',
    name: 'Bathroom mirror',
    look: 'Steam. Warm white. Hand held.',
    frames: 8,
    ready: false,
  },
]

const VOICE_LINES = [
  { id: 'v1', line: 'You caught me at a bad time. Call it a good time.', language: 'English', seconds: 7, used: 34 },
  { id: 'v2', line: 'I am not going to say it twice.', language: 'English', seconds: 4, used: 21 },
  { id: 'v3', line: 'Guten Abend. Du fehlst mir ein bisschen.', language: 'German', seconds: 6, used: 9 },
  { id: 'v4', line: 'Todavia estoy en la cama.', language: 'Spanish', seconds: 5, used: 12 },
]

const LIBRARY = [
  { id: 'l1', line: 'You went quiet on me.', tags: 're-engage, quiet fan', used: 88 },
  { id: 'l2', line: 'I set this one aside for you.', tags: 'ppv, set', used: 64 },
  { id: 'l3', line: 'Ask me again when you are sure.', tags: 'custom, boundary', used: 31 },
  { id: 'l4', line: 'Not here. You know where.', tags: 'safety, off-platform', used: 4 },
  { id: 'l5', line: 'Good night. Sleep with the light off.', tags: 'sleep, cycle', used: 47 },
]

export default function Studio() {
  const [tab, setTab] = useState<Tab>('shoots')
  const [query, setQuery] = useState('')
  const { settings, update } = useAiSettings()

  const lines = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return LIBRARY
    return LIBRARY.filter(
      (row) => row.line.toLowerCase().includes(needle) || row.tags.toLowerCase().includes(needle),
    )
  }, [query])

  return (
    <div className="page">
      <PageHead
        title="Studio"
        lede="Sets, voice and the lines the AI may reuse. The sets and lines here are examples."
        actions={
          <Btn variant="primary" icon={<Camera size={14} />} disabled>
            Start a shoot
          </Btn>
        }
      />

      <div className="stack" style={{ marginBottom: 16 }}>
        <div className="alert">
          <Sparkles size={15} />
          <div>
            <strong style={{ fontWeight: 600 }}>Examples only</strong>
            <p className="hint" style={{ color: 'var(--text-dim)' }}>
              This install has no image generator and no cloned voice. A shoot or a voice note cannot
              be made here yet. The examples show the shape of each one.
            </p>
          </div>
        </div>
      </div>

      <div className="stack stack--lg">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'shoots', label: 'Shoots' },
            { value: 'voice', label: 'Voice notes' },
            { value: 'library', label: 'Library' },
          ]}
        />

        {tab === 'shoots' ? (
          <div className="split">
            <div className="stack">
              <Panel
                title="Shoots"
                hint="A shoot is one look, one place and a set of frames."
                actions={<Badge tone="quiet">Examples</Badge>}
              >
                <div className="grid grid--2">
                  {SHOOTS.map((shoot) => (
                    <div key={shoot.id} className="panel panel--plain" style={{ padding: 14 }}>
                      <div className="row row--between">
                        <span className="section-title" style={{ fontSize: 13 }}>
                          {shoot.name}
                        </span>
                        <Badge tone={shoot.ready ? 'jade' : 'quiet'}>
                          {shoot.ready ? 'Ready' : 'Draft'}
                        </Badge>
                      </div>
                      <p className="hint" style={{ marginTop: 4 }}>
                        {shoot.look}
                      </p>
                      <div className="row" style={{ marginTop: 8, gap: 6 }}>
                        <Badge tone="quiet">{shoot.frames} frames</Badge>
                        <Badge tone="quiet">Example set</Badge>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 12 }}>
                  The button above stays off until an image provider is connected. A shoot would write
                  to your vault on Fanvue, and writing is not wired in this app.
                </p>
              </Panel>

              <Panel title="How a shoot works" hint="Four steps. Each one is a place the app checks.">
                <div className="stack stack--sm">
                  <p className="hint" style={{ margin: 0 }}>
                    1. Pick a look. The look fixes light, colour and clothes for every frame.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    2. Pick a place and an hour from the Life Planner. A balcony at night looks different
                    from a kitchen at noon.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    3. The set fills with frames. You keep the ones you like and drop the rest.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    4. Each frame gets a tag before it reaches the vault. The tag is how the AI finds it
                    when a fan asks.
                  </p>
                </div>
              </Panel>
            </div>

            <div className="stack">
              <Panel title="What a shoot needs" hint="None of these are connected in this install.">
                <KV k="Image provider" v={<Badge tone="quiet">Not connected</Badge>} />
                <KV k="Vault write access" v={<Badge tone="quiet">Read only</Badge>} />
                <KV k="Consistent look" v={<Badge tone="gilt">Example set</Badge>} />
                <KV k="Tag list" v={<Badge tone="quiet">From Vault</Badge>} />
                <p className="hint" style={{ marginTop: 10 }}>
                  A shoot also needs a person to approve the frames. Nothing is published on its own.
                </p>
              </Panel>

              <Panel title="Why a set beats one photo" hint="Measured on Fanvue, not guessed here.">
                <p className="hint" style={{ margin: 0 }}>
                  One photo answers one message. A set carries a chat from a tease to an offer. The set
                  also gives the vault a tag with enough frames to sell more than once.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'voice' ? (
          <div className="split">
            <div className="stack">
              <Panel
                title="Answer in my voice"
                hint="A voice note from the same library, sent inside the chat."
                actions={
                  <Badge tone={settings.voiceNotes ? 'gilt' : 'quiet'}>
                    {settings.voiceNotes ? 'Wanted' : 'Off'}
                  </Badge>
                }
              >
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Voice notes</div>
                    <p className="hint">
                      The AI may answer with a short note in your voice. Fanvue is not sent anything
                      until sending is wired.
                    </p>
                  </div>
                  <Switch
                    checked={settings.voiceNotes}
                    onChange={(v) =>
                      update(
                        { voiceNotes: v },
                        v ? 'Voice notes switched on.' : 'Voice notes switched off.',
                      )
                    }
                  />
                </div>
                <hr className="rule" />
                <Field
                  label="Add a voice sample"
                  hint="Twenty seconds of clean speech is enough. Cloning is not connected, so this stays off."
                >
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      className="input"
                      placeholder="Choose an audio file"
                      disabled
                      aria-label="Voice sample"
                    />
                    <Btn size="sm" variant="line" icon={<Upload size={13} />} disabled>
                      Upload
                    </Btn>
                  </div>
                </Field>
                <p className="hint" style={{ marginTop: 10 }}>
                  No voice is cloned in this install. The switch records your wish; it does not create a
                  voice or send one.
                </p>
              </Panel>

              <Panel
                title="Voice library"
                hint="A line is stored once and reused, so you never pay for the same words twice."
                actions={<Badge tone="quiet">Examples</Badge>}
              >
                <table className="table">
                  <thead>
                    <tr>
                      <th>Line</th>
                      <th>Language</th>
                      <th className="num">Length</th>
                      <th className="num">Used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VOICE_LINES.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <div className="table__name">{row.line}</div>
                          <div className="table__sub">Example line</div>
                        </td>
                        <td>
                          <span className="table__sub">{row.language}</span>
                        </td>
                        <td className="num">{row.seconds}s</td>
                        <td className="num">{row.used}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>

            <div className="stack">
              <Panel title="What is missing" hint="The parts a voice note needs.">
                <div className="stack stack--sm">
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Cloned voice</span>
                    <Badge tone="quiet">Not connected</Badge>
                  </div>
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Consent check on the sample</span>
                    <Badge tone="quiet">Not built</Badge>
                  </div>
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Voice file storage</span>
                    <Badge tone="quiet">Not built</Badge>
                  </div>
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Send in chat</span>
                    <Badge tone="quiet">Read only</Badge>
                  </div>
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Voice cloning needs the speaker's clear consent. Do not upload a voice that is not
                  your own.
                </p>
              </Panel>

              <Panel title="When a voice note fits" hint="Three places where words are not enough.">
                <div className="stack stack--sm">
                  <p className="hint" style={{ margin: 0 }}>
                    A name said out loud lands harder than a typed one.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    A short note answers a fan who sends one first.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    A paid note is a product. It needs a price and a tag, like any other set.
                  </p>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <Mic size={13} style={{ color: 'var(--text-faint)' }} />
                  <span className="hint" style={{ margin: 0 }}>
                    A note never replaces a written offer.
                  </span>
                </div>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'library' ? (
          <div className="split">
            <div className="stack">
              <Panel
                title="Reusable lines"
                hint="Short lines the AI may use as they are."
                actions={<Badge tone="quiet">Examples</Badge>}
              >
                <div className="search" style={{ marginBottom: 10 }}>
                  <Search size={13} />
                  <input
                    className="input input--sm"
                    placeholder="Search a line or a tag"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search the library"
                  />
                </div>
                {lines.length === 0 ? (
                  <p className="hint" style={{ margin: 0 }}>
                    No line matches "{query}". Clear the search to see every example.
                  </p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Line</th>
                        <th>Tags</th>
                        <th className="num">Used</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <div className="table__name">{row.line}</div>
                            <div className="table__sub">Example line</div>
                          </td>
                          <td>
                            <span className="table__sub">{row.tags}</span>
                          </td>
                          <td className="num">{row.used}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="hint" style={{ marginTop: 10 }}>
                  Add and remove are off in this build. A line would be saved in the app's own file, not
                  on Fanvue.
                </p>
              </Panel>
            </div>

            <div className="stack">
              <Panel title="How a line is picked" hint="Three checks before the words go out.">
                <div className="stack stack--sm">
                  <p className="hint" style={{ margin: 0 }}>
                    1. The tag must fit what the fan wrote. "Quiet fan" needs a silent fan.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    2. The language must match. A German line never lands in an English chat.
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    3. A line never breaks a rule. The safety rules in Settings run last and win.
                  </p>
                </div>
              </Panel>

              <Panel title="Line or draft?" hint="The AI picks one.">
                <div className="row row--between" style={{ padding: '5px 0' }}>
                  <span style={{ fontSize: 13 }}>Reusable line</span>
                  <Badge tone="quiet">Fast, free</Badge>
                </div>
                <div className="row row--between" style={{ padding: '5px 0' }}>
                  <span style={{ fontSize: 13 }}>Written draft</span>
                  <Badge tone="gilt">Costs a credit</Badge>
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  A short reply to a known moment uses a line. A reply that needs the chat history is
                  written fresh.
                </p>
                <div className="row" style={{ marginTop: 10 }}>
                  <Wand2 size={13} style={{ color: 'var(--text-faint)' }} />
                  <span className="hint" style={{ margin: 0 }}>
                    Nothing here sends anything to Fanvue.
                  </span>
                </div>
              </Panel>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
