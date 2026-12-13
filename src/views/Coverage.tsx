import { useMemo, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { PageHead, Panel, Badge, Stat, Seg, Empty, Btn } from '../components/ui'
import { featureRows, modules, screenState } from '../data'
import { go, type RouteKey } from '../nav'

/* ------------------------------------------------------------------
   Coverage: the v1 sheet as a map of this app. One row per feature
   line, with what Fanvue's API does and where the feature lives.
   ------------------------------------------------------------------ */

const ROUTE_FOR: Record<string, RouteKey> = {
  Overview: 'overview',
  Inbox: 'inbox',
  Fans: 'fans',
  Posting: 'posting',
  Vault: 'vault',
  Storefront: 'storefront',
  Campaigns: 'campaigns',
  Sales: 'sales',
  Persona: 'persona',
  Analytics: 'analytics',
  Playground: 'playground',
  Settings: 'settings',
  Coverage: 'coverage',
}

const SUPPORT_TONE: Record<string, 'jade' | 'gilt' | 'live' | 'quiet'> = {
  Yes: 'jade',
  Partial: 'gilt',
  No: 'live',
  'Not needed': 'quiet',
}

const NEEDS_SHARED_SERVICE: Record<string, string> = {
  'Vault price index':
    'Market price by tag needs sales from many creators. One install can only learn from its own sales.',
  'Creator league leaderboard':
    'A monthly ranking against other creators needs a shared service that every install reports to.',
  'Creator discovery':
    'A directory of creators needs signed-up accounts in one place, outside any single install.',
  'Requests and auto-scheduled swaps':
    'Both accounts have to publish on acceptance, so the swap needs that same shared service.',
}

type Support = 'All' | 'Yes' | 'Partial' | 'No' | 'Not needed'

export default function Coverage() {
  const [mod, setMod] = useState<string>('All modules')
  const [support, setSupport] = useState<Support>('All')
  const [screen, setScreen] = useState<string>('All screens')
  const [q, setQ] = useState('')

  const screens = useMemo(
    () => Array.from(new Set(featureRows.map((r) => r.screen))).sort(),
    [],
  )

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return featureRows.filter((r) => {
      if (mod !== 'All modules' && r.module !== mod) return false
      if (support !== 'All' && r.support !== support) return false
      if (screen !== 'All screens' && r.screen !== screen) return false
      if (needle && !`${r.feature} ${r.module}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [mod, support, screen, q])

  const grouped = useMemo(() => {
    const order = modules.filter((m) => rows.some((r) => r.module === m))
    return order.map((m) => ({ module: m, rows: rows.filter((r) => r.module === m) }))
  }, [rows])

  const total = featureRows.length
  const inApp = featureRows.filter((r) => r.screen !== 'Out of scope').length
  const outOfScope = total - inApp
  const apiNo = featureRows.filter((r) => r.support === 'No').length
  const apiPartial = featureRows.filter((r) => r.support === 'Partial').length
  const appScreens = screens.filter((s) => s !== 'Out of scope').length
  const blocked = featureRows.filter((r) => r.support === 'No')

  return (
    <div className="page">
      <PageHead
        title={<>Coverage</>}
        lede="Every line of the v1 feature list, where it lives in this app, and what Fanvue's API does with it. This is a front-end prototype on mock data: the State column says how far each screen goes."
        actions={
          <>
            <Badge tone="quiet">{total} features</Badge>
            <Badge tone="jade">{inApp} in the app</Badge>
            <Badge tone="gilt">{outOfScope} out of scope</Badge>
          </>
        }
      />

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="statgrid">
          <Stat label="Feature lines in v1" value={total} note="Transcribed from the sheet, in order." />
          <Stat label="Screens in this app" value={appScreens} note="Each one is a full screen, on mock data." />
          <Stat
            label="Handled by the API"
            value={featureRows.filter((r) => r.support === 'Yes').length}
            note={`${apiPartial} partial, ${apiNo} not supported at all.`}
          />
          <Stat
            label="Needs a shared service"
            value={blocked.length}
            note="Not possible in one self-hosted install."
          />
        </div>
      </section>

      <div className="split">
        <div className="stack">
          <Panel
            flush
            title="Feature map"
            hint={`${rows.length} of ${total} lines shown`}
            actions={
              <div className="row" style={{ gap: 6 }}>
                <select
                  className="select select--sm"
                  value={mod}
                  onChange={(e) => setMod(e.target.value)}
                  aria-label="Filter by module"
                  style={{ width: 164 }}
                >
                  <option>All modules</option>
                  {modules.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <select
                  className="select select--sm"
                  value={screen}
                  onChange={(e) => setScreen(e.target.value)}
                  aria-label="Filter by screen"
                  style={{ width: 148 }}
                >
                  <option>All screens</option>
                  {screens.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            }
          >
            <div
              className="row row--between row--wrap"
              style={{ padding: '10px 16px', borderBottom: '1px solid var(--line-soft)' }}
            >
              <Seg
                options={[
                  { value: 'All', label: 'All' },
                  { value: 'Yes', label: 'Yes' },
                  { value: 'Partial', label: 'Partial' },
                  { value: 'No', label: 'No' },
                  { value: 'Not needed', label: 'Not needed' },
                ]}
                value={support}
                onChange={setSupport}
              />
              <div className="search" style={{ minWidth: 200 }}>
                <Search size={14} />
                <input
                  className="input input--sm"
                  placeholder="Search a feature"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search features"
                />
              </div>
            </div>

            {rows.length === 0 ? (
              <Empty
                title="No feature matches that."
                body={
                  <div className="stack stack--sm" style={{ alignItems: 'center' }}>
                    <span>Clear a filter or search for a shorter word.</span>
                    <Btn
                      size="sm"
                      variant="line"
                      onClick={() => {
                        setMod('All modules')
                        setScreen('All screens')
                        setSupport('All')
                        setQ('')
                      }}
                    >
                      Clear filters
                    </Btn>
                  </div>
                }
              />
            ) : (
              <table className="table" style={{ fontSize: 12.5 }}>
                <thead>
                  <tr>
                    <th style={{ width: '46%' }}>Feature</th>
                    <th>Fanvue API</th>
                    <th>Lives on</th>
                    <th>State</th>
                  </tr>
                </thead>
                {grouped.map((g) => (
                  <tbody key={g.module}>
                    <tr>
                      <td
                        colSpan={4}
                        style={{
                          background: 'var(--ink-850)',
                          padding: '7px 12px',
                          borderBottom: '1px solid var(--line-soft)',
                        }}
                      >
                        <span className="label" style={{ color: 'var(--text-dim)' }}>
                          {g.module}
                        </span>
                        <span className="meta" style={{ marginLeft: 8 }}>
                          {g.rows.length}
                        </span>
                      </td>
                    </tr>
                    {g.rows.map((r) => {
                      const route = ROUTE_FOR[r.screen]
                      return (
                        <tr key={`${r.module}-${r.feature}`}>
                          <td style={{ color: 'var(--text)', lineHeight: 1.4 }}>{r.feature}</td>
                          <td>
                            <Badge tone={SUPPORT_TONE[r.support] ?? 'quiet'}>{r.support}</Badge>
                          </td>
                          <td>
                            {route ? (
                              <button className="btn btn--ghost btn--sm" onClick={() => go(route)}>
                                {r.screen}
                                <ArrowUpRight size={12} />
                              </button>
                            ) : (
                              <span className="meta">{r.screen}</span>
                            )}
                          </td>
                          <td>
                            <span className="meta">{screenState[r.screen] ?? 'Not in v1'}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                ))}
              </table>
            )}
          </Panel>
        </div>

        <div className="stack">
          <Panel title="Reading the API column" hint="Fanvue's API covers less than the sheet assumes.">
            <div className="stack stack--sm">
              <div className="row row--top">
                <Badge tone="jade">Yes</Badge>
                <p className="hint" style={{ flex: 1 }}>
                  The API does this today. No outside service.
                </p>
              </div>
              <div className="row row--top">
                <Badge tone="gilt">Partial</Badge>
                <p className="hint" style={{ flex: 1 }}>
                  The API moves the messages, but something else does the work: a vision model, speech to
                  text, or a voice service for cloned audio ({apiPartial} lines).
                </p>
              </div>
              <div className="row row--top">
                <Badge tone="live">No</Badge>
                <p className="hint" style={{ flex: 1 }}>
                  Needs data from other creators, so a single install cannot do it ({apiNo} lines).
                </p>
              </div>
              <div className="row row--top">
                <Badge tone="quiet">Not needed</Badge>
                <p className="hint" style={{ flex: 1 }}>
                  Runs inside this app. No Fanvue call required.
                </p>
              </div>
            </div>
          </Panel>

          <Panel
            title="Not possible in a single install"
            hint="The four lines the sheet already marks as impossible alone."
          >
            <div className="stack">
              {blocked.map((r) => (
                <div key={r.feature}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{r.feature}</div>
                  <p className="hint" style={{ marginTop: 1 }}>
                    {NEEDS_SHARED_SERVICE[r.feature] ?? 'Needs a shared service across many creators.'}
                  </p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="How this prototype is honest" hint="What is real and what is not.">
            <p className="hint" style={{ marginBottom: 10 }}>
              Every screen runs on mock data in one file. No Fanvue account is connected, no message is
              sent, no payment is taken.
            </p>
            <p className="hint" style={{ marginBottom: 10 }}>
              What is real: the screen structure, the states, the copy, the interaction. What is not: the
              numbers, the fans, the chats, the media.
            </p>
            <p className="hint">
              This build targets an API-only Fanvue app: creators connect with OAuth, the app has no App
              Store listing and charges creators nothing. Paid content sells through Fanvue chat, so
              Fanvue Payments and the builder SDK do not apply yet.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  )
}
