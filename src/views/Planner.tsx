/* Life Planner.
   The week the AI can refer to when it writes a reply. It is a background
   detail: nothing here is sent to Fanvue, and nothing here changes a chat.
   The scenes and the day and night cycle are saved in this browser. */

import { Fragment, useEffect, useMemo, useState } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Badge, Btn, PageHead, Panel, Stat } from '../components/ui'
import { inQuietHours, useAiSettings } from '../autopilot'

type Scene = {
  id: string
  day: number /* 0 is Monday */
  time: string
  title: string
  place: string
}

type Saved = { scenes: Scene[]; example: boolean }

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const STORE_KEY = 'backstage.planner'

/* An example week. It is a starting point, not data from the account. */
const EXAMPLE: Scene[] = [
  { id: 'e1', day: 0, time: '07:10', title: 'Coffee, no phone', place: 'Kitchen' },
  { id: 'e2', day: 0, time: '09:30', title: 'Gym, legs', place: 'Gym' },
  { id: 'e3', day: 0, time: '21:00', title: 'Dinner, one candle', place: 'Home' },
  { id: 'e4', day: 1, time: '08:00', title: 'Slow start', place: 'Bed' },
  { id: 'e5', day: 1, time: '14:00', title: 'Editing the new set', place: 'Desk' },
  { id: 'e6', day: 1, time: '22:30', title: 'Night drive', place: 'City' },
  { id: 'e7', day: 2, time: '10:00', title: 'Shoot, balcony', place: 'Balcony' },
  { id: 'e8', day: 2, time: '19:00', title: 'Dinner out', place: 'Restaurant' },
  { id: 'e9', day: 3, time: '07:45', title: 'Run by the river', place: 'River' },
  { id: 'e10', day: 3, time: '16:00', title: 'Admin, invoices', place: 'Desk' },
  { id: 'e11', day: 4, time: '09:00', title: 'Gym, upper body', place: 'Gym' },
  { id: 'e12', day: 4, time: '20:30', title: 'Film night', place: 'Sofa' },
  { id: 'e13', day: 5, time: '11:00', title: 'Market, flowers', place: 'Market' },
  { id: 'e14', day: 5, time: '23:00', title: 'Late shoot', place: 'Studio' },
  { id: 'e15', day: 6, time: '10:00', title: 'Nothing planned', place: 'Home' },
  { id: 'e16', day: 6, time: '18:00', title: 'Cooking for two', place: 'Kitchen' },
]

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Saved
      if (Array.isArray(parsed?.scenes)) {
        return { scenes: parsed.scenes, example: Boolean(parsed.example) }
      }
    }
  } catch {
    /* a broken copy falls back to the example week */
  }
  return { scenes: EXAMPLE, example: true }
}

const newId = () => `s${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`

/* One sentence on how a scene colours a reply. The words are a guide, not a
   rule the app enforces. */
function toneOf(scene: Scene) {
  const text = `${scene.title} ${scene.place}`.toLowerCase()
  if (/gym|run|river|training|workout/.test(text)) return 'Short answers. A little out of breath.'
  if (/shoot|editing|film|studio/.test(text)) return 'A frame from the set is easy to send.'
  if (/bath|bed|sleep|sofa|film night/.test(text)) return 'Slow, warm, no hurry.'
  if (/coffee|kitchen|cooking|breakfast/.test(text)) return 'Light talk. Nothing urgent.'
  if (/drive|night|city/.test(text)) return 'Low voice. Present tense.'
  if (/market|dinner|restaurant|out/.test(text)) return 'Out of the house. Replies come late.'
  return 'Background detail only. No effect on an offer.'
}

export default function Planner() {
  const [saved, setSaved] = useState<Saved>(load)
  const [day, setDay] = useState(() => (new Date().getDay() + 6) % 7)
  /* The week shows first, because seven days at a glance is the point of the
     page. A day opens for editing when you click it. */
  const [view, setView] = useState<'week' | 'day'>('week')
  const { settings, update } = useAiSettings()

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(saved))
    } catch {
      /* the week still holds for this window */
    }
  }, [saved])

  const today = (new Date().getDay() + 6) % 7
  const quiet = inQuietHours(settings)

  const scenes = saved.scenes
  const dayScenes = useMemo(
    () => scenes.filter((s) => s.day === day).sort((a, b) => a.time.localeCompare(b.time)),
    [scenes, day],
  )
  const todayScenes = useMemo(
    () => scenes.filter((s) => s.day === today).sort((a, b) => a.time.localeCompare(b.time)),
    [scenes, today],
  )

  const now = new Date()
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const sceneCount = scenes.length

  const change = (id: string, patch: Partial<Scene>) => {
    setSaved((prev) => ({
      example: false,
      scenes: prev.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }))
  }

  const remove = (id: string) => {
    setSaved((prev) => ({ example: false, scenes: prev.scenes.filter((s) => s.id !== id) }))
  }

  const add = () => {
    setSaved((prev) => ({
      example: false,
      scenes: [
        ...prev.scenes,
        { id: newId(), day, time: '20:00', title: 'New scene', place: '' },
      ],
    }))
    setView('day')
  }

  /* A click in the week grid opens that day, so the scene can be changed. */
  const openDay = (index: number) => {
    setDay(index)
    setView('day')
  }

  const reset = () => {
    setSaved({ scenes: EXAMPLE, example: true })
    setDay(today)
  }

  const untilQuiet = quiet
    ? `Replies start again at ${settings.sleepTo}.`
    : `Quiet hours start at ${settings.sleepFrom}.`

  const markIndex = todayScenes.findIndex((scene) => scene.time > nowTime)
  const markAt = markIndex < 0 ? todayScenes.length : markIndex
  const nowMarker = (
    <div key="now-marker" className="row" style={{ gap: 8 }}>
      <span className="dot dot--live" />
      <span className="meta">Now {nowTime}</span>
      <span style={{ flex: 1, height: 1, background: 'var(--line-soft)' }} />
    </div>
  )

  return (
    <div className="page">
      <PageHead
        title="Life Planner"
        lede="A week the AI can refer to. It colours a reply. It sends nothing."
        actions={
          <Btn variant="line" icon={<RotateCcw size={14} />} onClick={reset}>
            Reset example week
          </Btn>
        }
      />

      <div className="stack" style={{ marginBottom: 16 }}>
        <div className="alert">
          <Badge tone={quiet ? 'gilt' : 'jade'}>{quiet ? 'Quiet hours' : 'Awake'}</Badge>
          <div>
            {quiet
              ? 'The AI holds new replies now, because you set this time as sleep.'
              : 'The AI can answer now, inside the hours below.'}{' '}
            {untilQuiet}{' '}
            <span style={{ color: 'var(--text-dim)' }}>
              Sending is not wired in this install, so nothing leaves the app.
            </span>
          </div>
        </div>
      </div>

      <div className="split">
        <div className="stack">
          <Panel
            title="This week"
            hint="Each scene is a time, a place and a thing you do."
            actions={
              <div className="row" style={{ gap: 8 }}>
                <div className="row row--wrap" style={{ gap: 4 }}>
                  <button
                    className={`pill${view === 'week' ? ' is-active' : ''}`}
                    onClick={() => setView('week')}
                    aria-pressed={view === 'week'}
                  >
                    Week
                  </button>
                  <button
                    className={`pill${view === 'day' ? ' is-active' : ''}`}
                    onClick={() => setView('day')}
                    aria-pressed={view === 'day'}
                  >
                    Day
                  </button>
                </div>
                <Badge tone={saved.example ? 'gilt' : 'jade'}>
                  {saved.example ? 'Example week' : 'Your week'}
                </Badge>
              </div>
            }
          >
            {view === 'week' ? (
              <>
                <div className="week" role="table" aria-label="Scenes for the week">
                  {DAYS.map((label, index) => {
                    const rows = scenes
                      .filter((s) => s.day === index)
                      .sort((a, b) => a.time.localeCompare(b.time))
                    const isToday = index === today
                    return (
                      <div
                        key={label}
                        role="row"
                        className={`week__col${isToday ? ' is-today' : ''}`}
                      >
                        <button
                          className="week__day"
                          onClick={() => openDay(index)}
                          title={`Edit ${label}`}
                        >
                          <span>{label}</span>
                          {isToday ? <span className="week__today">today</span> : null}
                          <span className="week__count">{rows.length}</span>
                        </button>
                        <div className="stack stack--sm">
                          {rows.map((scene) => (
                            <button
                              key={scene.id}
                              className="week__scene"
                              onClick={() => openDay(index)}
                              title={`Edit ${scene.title} on ${label}`}
                            >
                              <span className="week__time mono">{scene.time}</span>
                              <span className="week__title">{scene.title || 'Untitled scene'}</span>
                              {scene.place ? <span className="week__place">{scene.place}</span> : null}
                            </button>
                          ))}
                          {rows.length === 0 ? (
                            <span className="week__none">No scene</span>
                          ) : null}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Click a day or a scene to edit it. The AI reads the whole week, not only today.
                </p>
              </>
            ) : (
              <>
            <div className="row row--wrap" style={{ gap: 6, marginBottom: 14 }}>
              {DAYS.map((label, index) => {
                const count = scenes.filter((s) => s.day === index).length
                const on = day === index
                return (
                  <button
                    key={label}
                    className={`pill${on ? ' is-active' : ''}`}
                    onClick={() => setDay(index)}
                    aria-pressed={on}
                  >
                    {label}
                    {index === today ? ' · today' : ''}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                )
              })}
            </div>

            {dayScenes.length === 0 ? (
              <p className="hint" style={{ margin: 0 }}>
                No scene on {DAYS[day]}. The AI has no background detail for this day.
              </p>
            ) : (
              <div className="stack stack--sm">
                {dayScenes.map((scene) => (
                  <div key={scene.id} className="panel panel--plain" style={{ padding: 12 }}>
                    <div className="row row--wrap" style={{ gap: 8 }}>
                      <input
                        className="input input--sm"
                        type="time"
                        style={{ width: 112 }}
                        value={scene.time}
                        onChange={(e) => change(scene.id, { time: e.target.value })}
                        aria-label="Scene time"
                      />
                      <input
                        className="input input--sm"
                        style={{ flex: 1, minWidth: 150 }}
                        value={scene.title}
                        onChange={(e) => change(scene.id, { title: e.target.value })}
                        placeholder="What you do"
                        aria-label="Scene title"
                      />
                      <input
                        className="input input--sm"
                        style={{ width: 140 }}
                        value={scene.place}
                        onChange={(e) => change(scene.id, { place: e.target.value })}
                        placeholder="Where"
                        aria-label="Scene place"
                      />
                      <Btn
                        size="sm"
                        variant="danger"
                        icon={<Trash2 size={13} />}
                        onClick={() => remove(scene.id)}
                        aria-label={`Remove ${scene.title}`}
                      />
                    </div>
                    <p className="hint" style={{ marginTop: 7 }}>
                      {toneOf(scene)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="row" style={{ marginTop: 12 }}>
              <Btn size="sm" variant="line" icon={<Plus size={13} />} onClick={add}>
                Add a scene on {DAYS[day]}
              </Btn>
            </div>
              </>
            )}
          </Panel>

          <Panel
            title="Today for the AI"
            hint="The scenes for today, in order, and what each one gives a reply."
            actions={<Badge tone="quiet">{DAYS[today]}</Badge>}
          >
            {todayScenes.length === 0 ? (
              <p className="hint" style={{ margin: 0 }}>
                Nothing is planned for today. The AI writes from the persona alone.
              </p>
            ) : (
              <div className="stack stack--sm">
                {todayScenes.map((scene, index) => {
                  const passed = scene.time <= nowTime
                  const mark = markAt === index
                  return (
                    <Fragment key={scene.id}>
                      {mark ? nowMarker : null}
                      <div className="row row--top" style={{ gap: 10 }}>
                        <span
                          className="mono"
                          style={{ width: 44, fontSize: 12, color: passed ? 'var(--text)' : 'var(--text-faint)' }}
                        >
                          {scene.time}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="row" style={{ gap: 7 }}>
                            <span style={{ fontSize: 13 }}>{scene.title}</span>
                            {scene.place ? <span className="meta">{scene.place}</span> : null}
                            {passed ? <Badge tone="quiet">Done</Badge> : null}
                          </div>
                          <p className="hint" style={{ margin: 0 }}>
                            {toneOf(scene)}
                          </p>
                        </div>
                      </div>
                    </Fragment>
                  )
                })}
                {markAt >= todayScenes.length ? nowMarker : null}
                <p className="hint" style={{ margin: 0 }}>
                  Scenes already behind you still colour the day.
                </p>
              </div>
            )}
          </Panel>
        </div>

        <div className="stack">
          <Panel
            title="Day and night cycle"
            hint="The hours when the AI lets a reply wait."
            actions={<Badge tone={quiet ? 'gilt' : 'jade'}>{quiet ? 'Holding' : 'Awake'}</Badge>}
          >
            <div className="grid grid--2">
              <div className="field">
                <span className="field__label">Sleep from</span>
                <input
                  className="input input--sm"
                  type="time"
                  value={settings.sleepFrom}
                  onChange={(e) => update({ sleepFrom: e.target.value }, `Sleep starts at ${e.target.value}.`)}
                  aria-label="Sleep from"
                />
              </div>
              <div className="field">
                <span className="field__label">Wake at</span>
                <input
                  className="input input--sm"
                  type="time"
                  value={settings.sleepTo}
                  onChange={(e) => update({ sleepTo: e.target.value }, `Wake time set to ${e.target.value}.`)}
                  aria-label="Wake at"
                />
              </div>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              A reply written in these hours is held, not dropped. It goes out after {settings.sleepTo}.
              This is a local setting. Fanvue sees nothing until sending is wired.
            </p>
          </Panel>

          <Panel title="This week at a glance">
            <div className="statgrid">
              <Stat label="Scenes" value={String(sceneCount)} note="across seven days" small />
              <Stat label="Today" value={String(todayScenes.length)} note={DAYS[today]} small />
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              {saved.example
                ? 'You are looking at the example week. Change a scene and it becomes yours.'
                : 'Your week is saved in this browser, with the AI settings.'}
            </p>
          </Panel>

          <Panel title="How a scene reaches a reply" hint="Four small steps, no magic.">
            <div className="stack stack--sm">
              <p className="hint" style={{ margin: 0 }}>
                1. The scene gives the AI a place and an hour. It reads the one that fits the message.
              </p>
              <p className="hint" style={{ margin: 0 }}>
                2. A scene in the past still counts. "I just left the gym" is true for the whole day.
              </p>
              <p className="hint" style={{ margin: 0 }}>
                3. Sleep hours hold a reply. The scene after the sleep hours allows a fresh one.
              </p>
              <p className="hint" style={{ margin: 0 }}>
                4. A scene never makes an offer and never changes a price. It only colours the words.
              </p>
            </div>
          </Panel>

          <Panel title="Where this lives">
            <p className="hint" style={{ margin: 0 }}>
              The week and the sleep hours stay in this browser. A new copy of the app starts with the
              example week and no scenes of yours.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  )
}
