import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Link2,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Btn,
  CheckRow,
  Field,
  KV,
  Meter,
  Modal,
  PageHead,
  Panel,
  Pills,
  Switch,
  Tabs,
} from '../components/ui'
import { DEFAULT_SCOPES, useFanvueAuth } from '../auth'
import { timeAgo, type StoreSummary } from '../live'
import { THEMES, useTheme } from '../theme'
import { checkStoreUrl, saveStoreUrl, useStoreUrl } from '../prefs'

type TabKey = 'accounts' | 'ai' | 'alerts' | 'safety' | 'brand'
type Approval = 'auto' | 'threshold' | 'all'
type Disclosure = 'handoff' | 'person' | 'custom'

const dash = '—'

const providers = [
  { id: 'openai', name: 'OpenAI', model: 'gpt-4.1', note: 'Vision on. Reads fan photos and videos.', configured: true },
  { id: 'anthropic', name: 'Anthropic', model: 'claude-sonnet', note: 'Long context. Good for rule-heavy chats.', configured: false },
  { id: 'google', name: 'Google', model: 'gemini-pro', note: 'Vision on. Cheap for short replies.', configured: false },
  { id: 'xai', name: 'xAI', model: 'grok', note: 'Fast. Filters less than the others.', configured: false },
  { id: 'deepseek', name: 'DeepSeek', model: 'deepseek-chat', note: 'Cheapest. No vision.', configured: false },
]

const events = [
  'Approval needed',
  'New chat',
  'Low credits',
  'PPV sale',
  'Tip',
  'Subscription change',
  'Content request',
  'Connection dropped',
]

const tints = ['#120e16', '#171420', '#1a1418', '#141a18', '#18161c']
const accents = ['#e4696f', '#ddb97e', '#79bfa0', '#9d8cd8', '#e08a5a']

const disclosureOptions: { value: Disclosure; title: string; body: string }[] = [
  {
    value: 'handoff',
    title: 'Hand the chat to you',
    body: 'The AI stops and puts the chat in your review queue. You answer in your own words. Nothing is sent to the fan by the AI.',
  },
  {
    value: 'person',
    title: 'Say a person answers',
    body: 'The AI states that a person reads and writes the messages. Simple, and it matches how the account is run.',
  },
  {
    value: 'custom',
    title: 'Use my own reply',
    body: 'One saved reply, up to 400 characters, that goes out before the handoff.',
  },
]

export default function Settings() {
  const [tab, setTab] = useState<TabKey>('accounts')
  const [saved, setSaved] = useState(false)

  /* accounts */
  const { state: fanvue, error: fanvueError, reload: reloadFanvue } = useFanvueAuth()
  const [test, setTest] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle')
  const { theme, setTheme } = useTheme()
  const { url: storeUrl } = useStoreUrl()
  const [storeDraft, setStoreDraft] = useState(storeUrl)
  const [storeError, setStoreError] = useState<string | null>(null)
  const [storeSaved, setStoreSaved] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [dataFile, setDataFile] = useState<StoreSummary | null>(null)
  const [dataFileError, setDataFileError] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)

  /* ai */
  const [keys, setKeys] = useState<Record<string, string>>({ openai: '••••••••••••••••' })
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('gpt-4.1')
  const [temp, setTemp] = useState('0.7')
  const [replyLength, setReplyLength] = useState('Short (1 to 2 lines)')
  const [approval, setApproval] = useState<Approval>('threshold')
  const [threshold, setThreshold] = useState('20')

  /* alerts */
  const [telegram, setTelegram] = useState(false)
  const [digest, setDigest] = useState(true)
  const [digestTime, setDigestTime] = useState('09:00')
  const [browser, setBrowser] = useState(true)
  const [eventsOn, setEventsOn] = useState<Record<string, boolean>>({
    'Approval needed': true,
    'New chat': false,
    'Low credits': true,
    'PPV sale': true,
    Tip: true,
    'Subscription change': false,
    'Content request': true,
    'Connection dropped': true,
  })

  /* safety */
  const [disclosure, setDisclosure] = useState<Disclosure>('handoff')
  const [customReply, setCustomReply] = useState('A real person reads these messages. Ask me anything.')
  const [moderation, setModeration] = useState(true)
  const [watermark, setWatermark] = useState(true)
  const [labelAI, setLabelAI] = useState(true)
  const [labelTeam, setLabelTeam] = useState(false)

  /* brand */
  const [brandName, setBrandName] = useState('')
  const [tint, setTint] = useState(tints[0])
  const [accent, setAccent] = useState(accents[0])
  const [copied, setCopied] = useState(false)

  const save = () => {
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  const testConnection = async () => {
    setTest('testing')
    try {
      const res = await fetch('/api/me')
      setTest(res.ok ? 'ok' : 'fail')
    } catch {
      setTest('fail')
    }
  }

  /* What the app saved from the connected account. */
  const loadStore = useCallback(async () => {
    try {
      const res = await fetch('/api/store', { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setDataFile((await res.json()) as StoreSummary)
      setDataFileError(null)
    } catch {
      setDataFile(null)
      setDataFileError('The API server did not answer, so the stored copy cannot be shown.')
    }
  }, [])

  useEffect(() => {
    void loadStore()
  }, [loadStore, fanvue?.profile?.handle])

  const clearStore = async () => {
    setClearing(true)
    try {
      const res = await fetch('/api/store', { method: 'DELETE', headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setDataFile((await res.json()) as StoreSummary)
      setDataFileError(null)
    } catch {
      setDataFileError('The API server did not answer. Nothing was removed.')
    } finally {
      setClearing(false)
    }
  }

  /* Keeps the store link valid before it is saved. */
  const saveStore = () => {
    const problem = checkStoreUrl(storeDraft)
    setStoreError(problem)
    if (problem) return
    saveStoreUrl(storeDraft)
    setStoreSaved(true)
    window.setTimeout(() => setStoreSaved(false), 2000)
  }

  const copyLink = () => {
    navigator.clipboard?.writeText(storeUrl).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  const headActions = (
    <>
      {saved ? (
        <span className="row" style={{ color: 'var(--jade)', fontSize: 12.5 }}>
          <Check size={13} /> Saved
        </span>
      ) : null}
      <Btn variant="primary" onClick={save}>
        Save changes
      </Btn>
    </>
  )

  return (
    <div className="page">
      <PageHead
        title="Settings"
        lede="The connection, the stored data and the rules that keep the account safe."
        actions={headActions}
      />

      <div className="stack stack--lg">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'accounts', label: 'Accounts' },
            { value: 'ai', label: 'AI' },
            { value: 'alerts', label: 'Alerts' },
            { value: 'safety', label: 'Safety' },
            { value: 'brand', label: 'Brand' },
          ]}
        />

        {tab === 'accounts' ? (
          <div className="split">
            <div className="stack stack--lg">
              {fanvueError ? (
                <div className="alert alert--rouge">
                  <AlertTriangle size={15} />
                  <div>
                    <strong style={{ fontWeight: 600 }}>The API server is not running</strong>
                    <p className="hint" style={{ color: 'var(--text-dim)' }}>
                      Start it with <code>npm run api</code>, or use <code>npm run dev:all</code>. It holds
                      the client secret, so the browser never sees it.
                    </p>
                  </div>
                </div>
              ) : fanvue && !fanvue.configured ? (
                <div className="alert">
                  <KeyRound size={15} />
                  <div>
                    <strong style={{ fontWeight: 600 }}>Add your Fanvue app credentials</strong>
                    <p className="hint" style={{ color: 'var(--text-dim)' }}>
                      Make an API-only app at fanvue.com/dev, then put FANVUE_CLIENT_ID and
                      FANVUE_CLIENT_SECRET in .env. The redirect URI must match exactly.
                    </p>
                  </div>
                </div>
              ) : fanvue?.connected ? (
                <div className="alert">
                  <ShieldCheck size={15} />
                  <div>
                    <strong style={{ fontWeight: 600 }}>Connected, API only</strong>
                    <p className="hint" style={{ color: 'var(--text-dim)' }}>
                      The token stays on this machine and refreshes by itself. No App Store listing, and no
                      charge to the creator.
                    </p>
                  </div>
                </div>
              ) : null}

              <Panel
                title="Fanvue connection"
                hint="OAuth 2.0 with PKCE. The client secret and the tokens stay on the server."
                actions={
                  <Badge tone={fanvue?.connected ? 'jade' : 'gilt'}>
                    {fanvue?.connected ? 'Connected' : 'Not connected'}
                  </Badge>
                }
              >
                {fanvue?.connected ? (
                  <>
                    <div className="stack stack--sm">
                      <KV k="Account" v={fanvue.profile?.name ?? 'Signed in'} />
                      <KV
                        k="Handle"
                        v={fanvue.profile?.handle ? `@${fanvue.profile.handle}` : 'not returned'}
                      />
                      <KV k="Access token" v={`${Math.round(fanvue.expiresInSeconds / 60)} min left`} />
                      <KV k="App type" v="API only" />
                    </div>
                    <div className="row row--between" style={{ paddingTop: 12 }}>
                      {test === 'ok' ? (
                        <span className="row" style={{ color: 'var(--jade)', fontSize: 12.5 }}>
                          <Check size={13} /> Fanvue answered
                        </span>
                      ) : test === 'fail' ? (
                        <span className="row" style={{ color: 'var(--rouge)', fontSize: 12.5 }}>
                          <AlertTriangle size={13} /> Call failed. Connect again.
                        </span>
                      ) : (
                        <span className="meta">The token is checked on every call</span>
                      )}
                      <div className="row">
                        <Btn size="sm" variant="line" onClick={testConnection} disabled={test === 'testing'}>
                          {test === 'testing' ? 'Testing…' : 'Test connection'}
                        </Btn>
                        <Btn size="sm" variant="danger" onClick={() => setDisconnectOpen(true)}>
                          Disconnect
                        </Btn>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="hint" style={{ marginBottom: 12 }}>
                      Sign in on Fanvue and approve the scopes below. Backstage never asks for your
                      password.
                    </p>
                    {fanvue?.configured ? (
                      <a className="btn btn--primary" href="/api/auth/start">
                        <Link2 size={14} /> Connect Fanvue
                      </a>
                    ) : (
                      <Btn variant="primary" disabled>
                        Connect Fanvue
                      </Btn>
                    )}
                    <p className="hint" style={{ marginTop: 10 }}>
                      The server sends the browser to Fanvue and exchanges the code for a token. Nothing is
                      stored in the browser.
                    </p>
                  </>
                )}
              </Panel>

              <Panel title="Scopes" hint="What this app may do on your Fanvue account">
                <div className="row row--wrap" style={{ marginBottom: 12 }}>
                  {(fanvue?.requested ?? DEFAULT_SCOPES).map((s) => {
                    const granted = fanvue?.scopes.includes(s) ?? false
                    return (
                      <Badge key={s} tone={granted ? 'jade' : 'quiet'}>
                        {granted ? <Check size={11} /> : null} {s}
                      </Badge>
                    )
                  })}
                </div>
                <p className="hint">
                  Each scope must also be ticked on the app in the Fanvue Developer Area, or Fanvue answers
                  invalid_scope. A change to the list needs a new sign-in.
                </p>
              </Panel>

              <Panel
                title="Connected account"
                hint="Every screen in this console reads this one account"
                actions={
                  <Badge tone={fanvue?.connected ? 'jade' : 'gilt'}>
                    {fanvue?.connected ? 'Connected' : 'Not connected'}
                  </Badge>
                }
              >
                {fanvue?.connected ? (
                  <>
                    <div className="row" style={{ gap: 11 }}>
                      <Avatar name={fanvue.profile?.name ?? fanvue.profile?.handle ?? 'Fanvue'} size="lg" />
                      <div>
                        <div className="row">
                          <span className="section-title" style={{ fontSize: 13 }}>
                            {fanvue.profile?.name ?? 'Name not returned'}
                          </span>
                          <Badge tone="solid">Main</Badge>
                        </div>
                        <div className="meta">
                          {fanvue.profile?.handle ? `@${fanvue.profile.handle}` : 'Handle not returned'}
                        </div>
                      </div>
                    </div>
                    <div className="panel panel--plain" style={{ padding: '2px 14px', marginTop: 12 }}>
                      <KV k="Account name" v={fanvue.profile?.name ?? 'not returned'} />
                      <KV
                        k="Handle"
                        v={fanvue.profile?.handle ? `@${fanvue.profile.handle}` : 'not returned'}
                      />
                      <KV k="Account ID" v={fanvue.profile?.uuid ?? 'not returned'} />
                      <KV k="Scopes granted" v={`${fanvue.scopes.length} granted`} />
                    </div>
                    <p className="hint" style={{ marginTop: 10 }}>
                      The name and handle come from the Fanvue sign-in. They are saved with the connection
                      and shown in the rail, so the app always names the account it reads.
                    </p>
                  </>
                ) : (
                  <p className="hint" style={{ margin: 0 }}>
                    Connect Fanvue above. The app reads the account name from the sign-in and shows it in
                    every screen.
                  </p>
                )}
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel
                title="Stored data"
                hint="One file on this machine, kept under the connected account"
                actions={
                  <Badge tone={dataFile?.exists ? 'jade' : 'quiet'}>
                    {dataFile?.exists ? 'Saved' : 'Empty'}
                  </Badge>
                }
              >
                <div className="panel panel--plain" style={{ padding: '2px 14px' }}>
                  <KV k="File" v={dataFile?.file ?? '.backstage-data.json'} />
                  <KV k="Account" v={dataFile?.current?.name ?? dataFile?.current?.handle ?? dash} />
                  <KV
                    k="Last read"
                    v={dataFile?.current?.updatedAt ? timeAgo(dataFile.current.updatedAt) : 'nothing read yet'}
                  />
                  <KV k="Chats" v={String(dataFile?.current?.counts.chats ?? 0)} />
                  <KV k="Chats with messages" v={String(dataFile?.current?.counts.messages ?? 0)} />
                  <KV k="Vault items" v={String(dataFile?.current?.counts.media ?? 0)} />
                  <KV k="Posts" v={String(dataFile?.current?.counts.posts ?? 0)} />
                  <KV k="Folders" v={String(dataFile?.current?.counts.folders ?? 0)} />
                </div>
                {dataFileError ? (
                  <p className="hint" style={{ color: 'var(--rouge)', marginTop: 10 }}>
                    {dataFileError}
                  </p>
                ) : null}
                <div className="row" style={{ marginTop: 12 }}>
                  <Btn
                    size="sm"
                    variant="danger"
                    icon={<Trash2 size={13} />}
                    onClick={() => void clearStore()}
                    disabled={!dataFile?.exists || clearing}
                  >
                    {clearing ? 'Clearing…' : 'Clear stored data'}
                  </Btn>
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Disconnect also clears this file. A new copy of the app starts with no data, and fills the
                  file again when it connects.
                </p>
              </Panel>

              <Panel title="Appearance" hint="The colour theme of this console">
                <div className="row row--wrap" style={{ gap: 8 }}>
                  {THEMES.map((t) => {
                    const on = theme === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTheme(t.id)}
                        aria-pressed={on}
                        title={t.note}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 11px',
                          borderRadius: 999,
                          cursor: 'pointer',
                          font: 'inherit',
                          fontSize: 12.5,
                          background: t.swatch[0],
                          color: t.swatch[1],
                          border: on ? '1px solid currentColor' : '1px solid var(--line)',
                        }}
                      >
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 999,
                            background: t.swatch[2],
                            boxShadow: on ? '0 0 0 2px rgba(255,255,255,0.25)' : 'none',
                          }}
                        />
                        {t.name}
                      </button>
                    )
                  })}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  {THEMES.find((t) => t.id === theme)?.note}. The choice is saved in this browser, and the top
                  bar button swaps Ivory and Noir.
                </p>
              </Panel>

              <Panel title="Store link" hint="The public address of your store">
                <Field
                  label="Store URL"
                  hint="The Storefront screen opens this link. Leave it empty to use your Fanvue profile link."
                >
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      className="input"
                      placeholder="https://www.fanvue.com/yourhandle"
                      value={storeDraft}
                      onChange={(e) => {
                        setStoreDraft(e.target.value)
                        setStoreError(null)
                        setStoreSaved(false)
                      }}
                    />
                    <Btn size="sm" onClick={saveStore}>
                      Save
                    </Btn>
                  </div>
                </Field>
                {storeError ? (
                  <p className="hint" style={{ color: 'var(--rouge)', marginTop: 8 }}>
                    {storeError}
                  </p>
                ) : storeSaved ? (
                  <p className="row" style={{ color: 'var(--jade)', marginTop: 8, gap: 5 }}>
                    <Check size={13} /> Saved. The Storefront uses this link.
                  </p>
                ) : (
                  <p className="hint" style={{ marginTop: 8 }}>
                    {storeUrl ? `Saved: ${storeUrl}` : 'No store link saved yet.'}
                  </p>
                )}
              </Panel>

              <Panel title="Helper" hint="Talks you through what is blocked">
                <div className="stack stack--sm">
                  <div className="row">
                    <Send size={13} style={{ color: 'var(--text-faint)' }} />
                    <span style={{ fontSize: 13 }}>Telegram alerts</span>
                    <span className="spacer" />
                    <Badge tone="quiet">Not connected</Badge>
                  </div>
                  <div className="row">
                    <Smartphone size={13} style={{ color: 'var(--text-faint)' }} />
                    <span style={{ fontSize: 13 }}>Daily briefing</span>
                    <span className="spacer" />
                    <Badge tone="jade">09:00</Badge>
                  </div>
                </div>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'ai' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel
                title="Providers"
                hint="Bring your own key. Nothing is sent to a provider you have not saved."
                actions={<Badge tone="quiet">5 available</Badge>}
              >
                <div className="stack">
                  {providers.map((p) => (
                    <div key={p.id} style={{ paddingBottom: 12, borderBottom: '1px solid var(--line-soft)' }}>
                      <div className="row row--between">
                        <div className="row">
                          <span className="section-title" style={{ fontSize: 13 }}>
                            {p.name}
                          </span>
                          <span className="meta">{p.model}</span>
                          {keys[p.id] ? <Badge tone="jade">Configured</Badge> : <Badge tone="quiet">No key</Badge>}
                        </div>
                        <button
                          className="btn btn--ghost btn--sm"
                          onClick={() => setKeys((k) => ({ ...k, [p.id]: '' }))}
                        >
                          Replace
                        </button>
                      </div>
                      <p className="hint">{p.note}</p>
                      <div className="row" style={{ marginTop: 7 }}>
                        <KeyRound size={13} style={{ color: 'var(--text-faint)' }} />
                        <input
                          className="input input--sm"
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="Paste the key"
                          value={keys[p.id] ?? ''}
                          onChange={(e) => setKeys((k) => ({ ...k, [p.id]: e.target.value }))}
                          aria-label={`${p.name} API key`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel
                title="OpenAI-compatible endpoint"
                hint="For a local model through Ollama, or a router in front of several providers."
              >
                <Field
                  label="Base address"
                  hint="Leave empty to use the provider above. A local model must accept the OpenAI chat format."
                >
                  <input
                    className="input"
                    placeholder="http://127.0.0.1:11434/v1"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    spellCheck={false}
                  />
                </Field>
                <div className="row" style={{ marginTop: 10 }}>
                  <Badge tone="quiet">No key sent to a local address</Badge>
                  <Badge tone="quiet">Vision only if the model has it</Badge>
                </div>
              </Panel>

              <Panel title="Reply model" hint="Used by chat, captions and offer copy">
                <div className="grid grid--2">
                  <Field label="Default model">
                    <select className="select" value={model} onChange={(e) => setModel(e.target.value)}>
                      <option value="gpt-4.1">OpenAI · gpt-4.1</option>
                      <option value="claude-sonnet">Anthropic · Claude Sonnet</option>
                      <option value="gemini-pro">Google · Gemini Pro</option>
                      <option value="grok">xAI · Grok</option>
                      <option value="deepseek-chat">DeepSeek</option>
                      <option value="local">Local model</option>
                    </select>
                  </Field>
                  <Field label="Reply length">
                    <select
                      className="select"
                      value={replyLength}
                      onChange={(e) => setReplyLength(e.target.value)}
                    >
                      <option>Short (1 to 2 lines)</option>
                      <option>Balanced (2 to 4 lines)</option>
                      <option>Detailed (a short paragraph)</option>
                    </select>
                  </Field>
                  <Field label="Temperature" hint="Higher is less predictable. 0.7 suits the current voice.">
                    <input
                      className="input"
                      type="number"
                      min="0"
                      max="1.2"
                      step="0.1"
                      value={temp}
                      onChange={(e) => setTemp(e.target.value)}
                    />
                  </Field>
                  <Field label="Vision" hint="Lets the AI read fan photos and videos.">
                    <select className="select" defaultValue="on">
                      <option value="on">On for vision models</option>
                      <option value="off">Off</option>
                    </select>
                  </Field>
                </div>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Approval" hint="When an offer needs you before it goes out">
                <Pills
                  value={approval}
                  onChange={setApproval}
                  options={[
                    { value: 'auto', label: 'Send all' },
                    { value: 'threshold', label: 'Over $20' },
                    { value: 'all', label: 'Review all' },
                  ]}
                />
                <div style={{ marginTop: 12 }}>
                  {approval === 'auto' ? (
                    <p className="hint">
                      Every offer sends as soon as the AI writes it. Fastest, and the easiest way to send a
                      price you did not want.
                    </p>
                  ) : null}
                  {approval === 'threshold' ? (
                    <Field label="Review offers at or above" hint="Default $20. Lower means more reviews.">
                      <input
                        className="input input--sm"
                        type="number"
                        min="3"
                        step="1"
                        value={threshold}
                        onChange={(e) => setThreshold(e.target.value)}
                      />
                    </Field>
                  ) : null}
                  {approval === 'all' ? (
                    <p className="hint">
                      Every AI reply waits for a person. With 214 open chats this is a full time job, so use
                      it for a new persona or a bad week.
                    </p>
                  ) : null}
                </div>
              </Panel>

              <Panel title="Cost" hint="What the models cost, against what they earn">
                <KV k="Per AI reply" v="$0.0041" />
                <KV k="Per vision request" v="$0.0118" />
                <KV k="Spent this month" v="$61.40" />
                <KV k="Earned by AI" v="$15,020" />
                <KV k="Daily cap" v="$8.00" />
                <div style={{ marginTop: 12 }}>
                  <div className="row row--between" style={{ marginBottom: 5 }}>
                    <span className="meta">Today</span>
                    <span className="meta num">$2.14 of $8.00</span>
                  </div>
                  <Meter value={27} />
                </div>
              </Panel>

              <Panel title="Scheduled jobs" hint="Runs on its own, waits for you on changes">
                <div className="stack stack--sm">
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Daily chat check</span>
                    <span className="meta">05:00</span>
                  </div>
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Weekly price review</span>
                    <span className="meta">Mon 06:00</span>
                  </div>
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>Weekly summary email</span>
                    <span className="meta">Mon 07:00</span>
                  </div>
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Giveaways, persona changes and switching the engine off always wait for you.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'alerts' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel
                title="Telegram"
                hint="The fastest way to reach you when a chat needs a person"
                actions={<Badge tone={telegram ? 'jade' : 'quiet'}>{telegram ? 'Connected' : 'Not connected'}</Badge>}
              >
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>@mira_alerts</div>
                    <p className="hint">Sale and review messages. Media is never sent to Telegram.</p>
                  </div>
                  <Btn variant={telegram ? 'line' : 'primary'} size="sm" onClick={() => setTelegram((v) => !v)}>
                    {telegram ? 'Disconnect' : 'Connect Telegram'}
                  </Btn>
                </div>
                {telegram ? (
                  <div className="alert" style={{ marginTop: 12 }}>
                    <Check size={14} style={{ color: 'var(--jade)' }} />
                    <span>Test message sent. You will get one message for each event you switch on below.</span>
                  </div>
                ) : null}
              </Panel>

              <Panel title="Email" hint="Digest first, single events by request">
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Daily digest</div>
                    <p className="hint">Yesterday's revenue, reviews that timed out, and what is blocked.</p>
                  </div>
                  <Switch checked={digest} onChange={setDigest} />
                </div>
                {digest ? (
                  <div className="row" style={{ marginTop: 10, gap: 10 }}>
                    <span className="meta">Send at</span>
                    <input
                      className="input input--sm"
                      type="time"
                      style={{ width: 110 }}
                      value={digestTime}
                      onChange={(e) => setDigestTime(e.target.value)}
                      aria-label="Digest time"
                    />
                    <span className="meta">Europe / Lisbon</span>
                  </div>
                ) : null}
                <hr className="rule" />
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Browser notifications</div>
                    <p className="hint">Only while this tab is open. Asks for permission once.</p>
                  </div>
                  <Switch checked={browser} onChange={setBrowser} />
                </div>
              </Panel>

              <Panel title="What you get told about" hint="Eight events. Email stays capped whatever you pick.">
                <div className="grid grid--2">
                  {events.map((e) => (
                    <div key={e} className="row row--between" style={{ padding: '6px 0' }}>
                      <span style={{ fontSize: 13 }}>{e}</span>
                      <Switch
                        checked={eventsOn[e] ?? false}
                        onChange={(v) => setEventsOn((s) => ({ ...s, [e]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Nudges" hint="Missed approvals and quiet revenue, bundled">
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Email cap</span>
                  <span className="num" style={{ color: 'var(--gilt)' }}>
                    20 a day
                  </span>
                </div>
                <div style={{ marginTop: 10 }}>
                  <div className="row row--between" style={{ marginBottom: 5 }}>
                    <span className="meta">Sent today</span>
                    <span className="meta num">7 of 20</span>
                  </div>
                  <Meter value={35} tone="gilt" />
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  A nudge never stops the chat. It tells you what the AI did and what it is waiting for.
                </p>
                <hr className="rule" />
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Quiet after 4 hours without a sale</span>
                  <Switch checked onChange={() => {}} label="" />
                </div>
                <div className="row row--between" style={{ marginTop: 8 }}>
                  <span style={{ fontSize: 13 }}>Review still waiting after 30 minutes</span>
                  <Switch checked onChange={() => {}} label="" />
                </div>
              </Panel>

              <Panel title="Escalation" hint="Stops the chat and calls a person">
                <div className="stack stack--sm">
                  {[
                    'Repeated custom requests',
                    'Voice note requests',
                    'Angry or abusive fan',
                    'Fan asks about AI',
                    'Payment problem',
                  ].map((r) => (
                    <div key={r} className="row row--between">
                      <span style={{ fontSize: 13 }}>{r}</span>
                      <Badge tone="quiet">On</Badge>
                    </div>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  When one fires, the AI stops on that chat until you reply. Nothing is unsent.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'safety' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel
                title="When a fan asks if they are talking to AI"
                hint="This replaces the old default, which never confirmed or denied it."
              >
                <div className="stack stack--sm">
                  {disclosureOptions.map((o) => (
                    <button
                      key={o.value}
                      onClick={() => setDisclosure(o.value)}
                      style={{
                        display: 'flex',
                        gap: 10,
                        textAlign: 'left',
                        width: '100%',
                        padding: '10px 0',
                        background: 'none',
                        border: 0,
                        borderBottom: '1px solid var(--line-soft)',
                        cursor: 'pointer',
                        color: 'inherit',
                      }}
                      aria-pressed={disclosure === o.value}
                    >
                      <span
                        className="dot"
                        style={{
                          marginTop: 6,
                          background: disclosure === o.value ? 'var(--rouge)' : 'transparent',
                          boxShadow:
                            disclosure === o.value
                              ? '0 0 0 3px var(--rouge-wash)'
                              : 'inset 0 0 0 1px var(--line)',
                        }}
                      />
                      <span>
                        <span className="section-title" style={{ fontSize: 13 }}>
                          {o.title}
                        </span>
                        <span className="hint" style={{ display: 'block' }}>
                          {o.body}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
                {disclosure === 'custom' ? (
                  <div style={{ marginTop: 12 }}>
                    <Field label="Saved reply" hint={`${customReply.length} of 400 characters`}>
                      <textarea
                        className="textarea"
                        maxLength={400}
                        value={customReply}
                        onChange={(e) => setCustomReply(e.target.value)}
                      />
                    </Field>
                  </div>
                ) : null}
                <p className="hint" style={{ marginTop: 10 }}>
                  One chat in the inbox is already held for this reason. You will find it under 'needs you'.
                </p>
              </Panel>

              <Panel title="Content" hint="Checked before a file can be posted or sold">
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Moderation on upload</div>
                    <p className="hint">Blocks content that breaks the Fanvue terms. Runs on every sync.</p>
                  </div>
                  <Switch checked={moderation} onChange={setModeration} />
                </div>
                <hr className="rule" />
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Watermark AI images and video</div>
                    <p className="hint">Added before the file reaches the vault, so the original stays clean.</p>
                  </div>
                  <Switch checked={watermark} onChange={setWatermark} />
                </div>
                <hr className="rule" />
                <div className="row row--between">
                  <div>
                    <div className="row">
                      <span style={{ fontSize: 13 }}>Fans are never sent off Fanvue</span>
                      <Badge tone="quiet">Locked</Badge>
                    </div>
                    <p className="hint">
                      No handle, link or invite leaves a chat. The AI may say where a fan found you, and
                      nothing more.
                    </p>
                  </div>
                  <Switch checked onChange={() => {}} disabled />
                </div>
              </Panel>

              <Panel title="Revenue labels" hint="So a sale is never credited twice">
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Label sales that needed an AI offer</span>
                  <Switch checked={labelAI} onChange={setLabelAI} />
                </div>
                <div className="row row--between" style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 13 }}>Label sales a chatter closed</span>
                  <Switch checked={labelTeam} onChange={setLabelTeam} />
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Labels show on payments and in analytics. Fanvue itself does not see them.
                </p>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Listing readiness" hint="What the Fanvue App Store checks">
                <CheckRow
                  state="done"
                  title="Hosted site with HTTPS"
                  body="backstage.app, with privacy policy, terms, data deletion and support pages."
                />
                <CheckRow
                  state="done"
                  title="Minimal permissions"
                  body="Four scopes only. Reviewer login uses a test account."
                />
                <CheckRow
                  state="done"
                  title="Fanvue payments for paid features"
                  body="Every unlock and PPV charge goes through Fanvue. Nothing is billed outside it."
                />
                <CheckRow
                  state="warn"
                  title="Builder SDK session recording"
                  body="Required for on-platform apps by 8 January 2027. Not switched on yet."
                  action={
                    <Badge tone="gilt">28 days</Badge>
                  }
                />
                <CheckRow
                  state="warn"
                  title="Reviewer access"
                  body="Test login exists, but the account has no sample storefront item yet."
                  action={
                    <Btn size="sm" variant="line">
                      Add sample
                    </Btn>
                  }
                />
              </Panel>

              <Panel title="Data" hint="What leaves this install">
                <div className="row row--between" style={{ padding: '5px 0' }}>
                  <span style={{ fontSize: 13 }}>Chat text to the model</span>
                  <Badge tone="quiet">Kept 0 days</Badge>
                </div>
                <div className="row row--between" style={{ padding: '5px 0' }}>
                  <span style={{ fontSize: 13 }}>Media to the model</span>
                  <Badge tone="quiet">Never stored</Badge>
                </div>
                <div className="row row--between" style={{ padding: '5px 0' }}>
                  <span style={{ fontSize: 13 }}>Fan memory</span>
                  <Badge tone="jade">Local only</Badge>
                </div>
                <hr className="rule" />
                <p className="hint">
                  Fan memory and order codes stay in this app's database. Deleting a fan removes their
                  memory and notes.
                </p>
                <div className="row" style={{ marginTop: 10 }}>
                  <Link2 size={13} style={{ color: 'var(--text-faint)' }} />
                  <Btn size="sm" variant="danger">
                    Delete fan data
                  </Btn>
                </div>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'brand' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel title="Storefront brand" hint="Shown on the shop page and in the unlock message">
                <div className="grid grid--2">
                  <Field label="Display name">
                    <input
                      className="input"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Handle"
                    hint={
                      fanvue?.connected
                        ? 'From the connected Fanvue account.'
                        : 'Connect Fanvue to fill this in.'
                    }
                  >
                    <div className="row">
                      <input
                        className="input"
                        value={fanvue?.profile?.handle ?? ''}
                        placeholder="not connected"
                        readOnly
                      />
                      {fanvue?.profile?.handle ? (
                        <Badge tone="jade">
                          <Check size={11} /> Connected
                        </Badge>
                      ) : null}
                    </div>
                  </Field>
                </div>

                <div style={{ marginTop: 14 }}>
                  <div className="field__label" style={{ marginBottom: 7 }}>
                    Background tint
                  </div>
                  <div className="row">
                    {tints.map((t) => (
                      <button
                        key={t}
                        className={`color-swatch${tint === t ? ' is-active' : ''}`}
                        style={{ background: t }}
                        onClick={() => setTint(t)}
                        aria-label={`Tint ${t}`}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: 14 }}>
                  <div className="field__label" style={{ marginBottom: 7 }}>
                    Accent colour
                  </div>
                  <div className="row row--wrap">
                    {accents.map((a) => (
                      <button
                        key={a}
                        className={`color-swatch${accent === a ? ' is-active' : ''}`}
                        style={{ background: a }}
                        onClick={() => setAccent(a)}
                        aria-label={`Accent ${a}`}
                      />
                    ))}
                    <input
                      className="input input--sm"
                      style={{ width: 104 }}
                      value={accent}
                      onChange={(e) => setAccent(e.target.value)}
                      spellCheck={false}
                      aria-label="Accent hex"
                    />
                  </div>
                </div>

                <hr className="rule" />
                <div
                  style={{
                    background: tint,
                    border: '1px solid var(--line)',
                    borderRadius: 10,
                    padding: 14,
                    marginTop: 4,
                  }}
                >
                  <div className="row row--between">
                    <span className="serif" style={{ fontSize: 19 }}>
                      {brandName.trim() || fanvue?.profile?.name || 'Your store name'}
                    </span>
                    <span
                      style={{
                        background: accent,
                        color: '#1a1014',
                        borderRadius: 5,
                        padding: '2px 8px',
                        fontSize: 11.5,
                        fontWeight: 600,
                      }}
                    >
                      Unlock
                    </span>
                  </div>
                  <p className="hint" style={{ marginTop: 4 }}>
                    A locked tile with this accent. Light and dark both use the tint you pick.
                  </p>
                </div>
              </Panel>

              <Panel title="Shop link" hint="One link for the bio. Fans unlock inside Fanvue.">
                <div className="row">
                  <input
                    className="input mono"
                    value={storeUrl}
                    placeholder="Set it in Store link"
                    readOnly
                  />
                  <Btn variant="line" onClick={copyLink} icon={<Copy size={13} />} disabled={!storeUrl}>
                    {copied ? 'Copied' : 'Copy'}
                  </Btn>
                </div>
                <p className="hint" style={{ marginTop: 8 }}>
                  {fanvue?.connected
                    ? 'Paid unlocks go out as Fanvue messages.'
                    : 'Connect Fanvue before a fan can unlock an item.'}
                </p>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Unlock message" hint="Sent after a paid unlock, in Fanvue DMs">
                <Field
                  label="Template"
                  hint="500 characters. Variables: {{item}}, {{code}}, {{price}}."
                >
                  <textarea
                    className="textarea"
                    defaultValue={
                      'I set {{item}} aside for you. Code {{code}} holds it for 24 hours, {{price}}. Do not make me wait.'
                    }
                  />
                </Field>
                <div className="row" style={{ marginTop: 8 }}>
                  <Badge tone="quiet">Order codes: unique per fan</Badge>
                  <Badge tone="quiet">Sent as PPV</Badge>
                </div>
                <hr className="rule" />
                <p className="hint">
                  Preview: I set The Balcony Clip aside for you. Code MV-4821 holds it for 24 hours,
                  $34.00. Do not make me wait.
                </p>
              </Panel>

              <Panel title="Storefront checks" hint="Before a fan can pay">
                <KV
                  k="Account"
                  v={fanvue?.profile?.handle ? `@${fanvue.profile.handle}` : 'not connected'}
                />
                <KV k="Store link" v={storeUrl || 'not set'} />
                <KV k="Payment taken by" v="Fanvue chat" />
                <p className="hint" style={{ marginTop: 10 }}>
                  A fan sees the price before unlocking. Free items show Request instead.
                </p>
              </Panel>

              <Panel title="Simple and Advanced" hint="Advanced shows pacing, guards and per-fan overrides">
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Advanced view</span>
                  <Switch checked onChange={() => {}} />
                </div>
                <p className="hint" style={{ marginTop: 8 }}>
                  Simple hides everything that is already at a good default. It does not change any of them.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        <p className="hint">Settings are saved locally in this prototype. No Fanvue account is changed.</p>
      </div>

      <Modal
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        title="Disconnect Fanvue?"
        hint="The reply engine and posting stop at once."
        footer={
          <>
            <Btn onClick={() => setDisconnectOpen(false)}>Keep connection</Btn>
            <Btn
              variant="primary"
              onClick={() => {
                setDisconnectOpen(false)
                setTest('idle')
                void fetch('/api/auth/disconnect', { method: 'POST' }).finally(() => void reloadFanvue())
              }}
            >
              Disconnect
            </Btn>
          </>
        }
      >
        <p className="hint" style={{ color: 'var(--text-dim)' }}>
          Chats and sales history stay in this app. Nothing is deleted on Fanvue. Scheduled posts will
          not send while the account is disconnected.
        </p>
      </Modal>
    </div>
  )
}
