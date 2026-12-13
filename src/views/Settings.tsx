import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Link2,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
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
  NumberInput,
  PageHead,
  Panel,
  Pills,
  Switch,
  Tabs,
} from '../components/ui'
import { DEFAULT_SCOPES, announceAccountChange, useFanvueAuth } from '../auth'
import { ApiError, apiGet, apiPost, timeAgo, type AccountsBody, type StoreSummary } from '../live'
import { THEMES, useTheme } from '../theme'
import { checkStoreUrl, saveStoreUrl, useStoreUrl } from '../prefs'
import { inQuietHours, useAiSettings, type AiSettings } from '../autopilot'
import { useStoredState } from '../stored'
import { go } from '../nav'

type TabKey = 'accounts' | 'ai' | 'alerts' | 'safety' | 'brand'
type Approval = 'auto' | 'threshold' | 'all'
type Disclosure = 'handoff' | 'person' | 'custom'

const dash = '—'

const providers = [
  { id: 'openai', name: 'OpenAI', model: 'gpt-4.1', note: 'Vision on. Reads fan photos and videos.' },
  { id: 'anthropic', name: 'Anthropic', model: 'claude-sonnet', note: 'Long context. Good for rule-heavy chats.' },
  { id: 'google', name: 'Google', model: 'gemini-pro', note: 'Vision on. Cheap for short replies.' },
  { id: 'xai', name: 'xAI', model: 'grok', note: 'Fast. Filters less than the others.' },
  { id: 'deepseek', name: 'DeepSeek', model: 'deepseek-chat', note: 'Cheapest. No vision.' },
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

  /* accounts */
  const { state: fanvue, error: fanvueError, reload: reloadFanvue } = useFanvueAuth()
  const [test, setTest] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle')
  const { theme, setTheme } = useTheme()
  const { url: storeUrl } = useStoreUrl()
  const [storeDraft, setStoreDraft] = useState(storeUrl)
  const [audiences, setAudiences] = useStoredState<Record<string, { reply: boolean; tone: string }>>('backstage.settings.audiences', {
    Followers: { reply: true, tone: 'Soft' },
    'Trial fans': { reply: true, tone: 'Warm' },
    Subscribers: { reply: true, tone: 'Warm' },
  })
  const [storeError, setStoreError] = useState<string | null>(null)
  const [storeSaved, setStoreSaved] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [dataFile, setDataFile] = useState<StoreSummary | null>(null)
  const [dataFileError, setDataFileError] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const [accounts, setAccounts] = useState<AccountsBody | null>(null)
  const [accountsError, setAccountsError] = useState<string | null>(null)
  const [busyAccount, setBusyAccount] = useState<string | null>(null)
  const [dirDraft, setDirDraft] = useState('')
  const [dirError, setDirError] = useState<string | null>(null)
  const [dirSaved, setDirSaved] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncAuto, setSyncAuto] = useState(false)
  const [syncMinutes, setSyncMinutes] = useState('30')

  /* ai */
  const [template, setTemplate] = useStoredState(
    'backstage.settings.unlockMessage',
    'I set {{item}} aside for you. Code {{code}} holds it for 24 hours, {{price}}. Do not make me wait.',
  )
  const [baseUrl, setBaseUrl] = useStoredState('backstage.settings.baseUrl', '')
  const [model, setModel] = useStoredState('backstage.settings.model', 'gpt-4.1')
  const [temp, setTemp] = useStoredState('backstage.settings.temp', '0.7')
  const [replyLength, setReplyLength] = useStoredState('backstage.settings.replyLength', 'Short (1 to 2 lines)')
  const [approval, setApproval] = useStoredState<Approval>('backstage.settings.approval', 'threshold')
  const [threshold, setThreshold] = useStoredState('backstage.settings.threshold', '20')

  /* alerts */
  const [digest, setDigest] = useStoredState('backstage.settings.digest', true)
  const [digestTime, setDigestTime] = useStoredState('backstage.settings.digestTime', '09:00')
  const [browser, setBrowser] = useStoredState('backstage.settings.browser', true)
  const [eventsOn, setEventsOn] = useStoredState<Record<string, boolean>>('backstage.settings.eventsOn', {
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
  const [disclosure, setDisclosure] = useStoredState<Disclosure>('backstage.settings.disclosure', 'handoff')
  const [customReply, setCustomReply] = useStoredState('backstage.settings.customReply', 'A real person reads these messages. Ask me anything.')
  const [moderation, setModeration] = useStoredState('backstage.settings.moderation', true)
  const [watermark, setWatermark] = useStoredState('backstage.settings.watermark', true)
  const [labelAI, setLabelAI] = useStoredState('backstage.settings.labelAI', true)
  const [labelTeam, setLabelTeam] = useStoredState('backstage.settings.labelTeam', false)

  /* brand */
  const [brandName, setBrandName] = useStoredState('backstage.settings.brandName', '')
  const [tint, setTint] = useStoredState('backstage.settings.tint', tints[0])
  const [accent, setAccent] = useStoredState('backstage.settings.accent', accents[0])
  const [copied, setCopied] = useState(false)

  /* The AI behaviour, shared with Your AI, the Inbox and Approvals. */
  const { settings: ai, update: updateAi } = useAiSettings()
  const [ruleWhen, setRuleWhen] = useState('')
  const [ruleThen, setRuleThen] = useState('')

  const setBehaviour = (
    key: 'typing' | 'fanMemory' | 'vision' | 'autoTag' | 'orderedSets' | 'greetings',
    value: boolean,
    title: string,
  ) => updateAi({ [key]: value } as Partial<AiSettings>, `${title} ${value ? 'on' : 'off'}.`)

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

  /* The seats this install holds, seat 1 first. */
  const loadAccounts = useCallback(async () => {
    try {
      setAccounts(await apiGet<AccountsBody>('/api/accounts'))
      setAccountsError(null)
    } catch {
      setAccounts(null)
      setAccountsError('The API server is not running, so the list of accounts cannot be shown.')
    }
  }, [])

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts, fanvue?.connected, fanvue?.profile?.handle])

  /* The saved path and the timer come from the server, not from this browser. */
  useEffect(() => {
    if (!dataFile) return
    setDirDraft(dataFile.location?.dir ?? '')
    setSyncAuto(dataFile.sync?.auto ?? false)
    setSyncMinutes(String(dataFile.sync?.minutes ?? 30))
  }, [dataFile?.location?.dir, dataFile?.sync?.auto, dataFile?.sync?.minutes])

  /* Every screen follows the seat picked here. */
  const pickAccount = async (key: string) => {
    setBusyAccount(key)
    setAccountsError(null)
    try {
      setAccounts(await apiPost<AccountsBody>('/api/accounts/active', { key }))
      setTest('idle')
      announceAccountChange()
      await reloadFanvue()
      await loadStore()
      setSyncMessage(null)
    } catch (error) {
      setAccountsError(
        error instanceof ApiError ? error.message : 'The API server did not switch the account.',
      )
    } finally {
      setBusyAccount(null)
    }
  }

  const removeAccount = async (key: string) => {
    setBusyAccount(key)
    setAccountsError(null)
    try {
      setAccounts(await apiPost<AccountsBody>('/api/accounts/remove', { key }))
      announceAccountChange()
      await reloadFanvue()
      await loadStore()
      setSyncMessage(null)
    } catch (error) {
      setAccountsError(
        error instanceof ApiError ? error.message : 'The API server did not remove the account.',
      )
    } finally {
      setBusyAccount(null)
    }
  }

  /* An empty path goes back to the app folder. */
  const saveDataDir = async (dir: string) => {
    setDirError(null)
    try {
      setDataFile(await apiPost<StoreSummary>('/api/store/location', { dir }))
      setDirSaved(true)
      window.setTimeout(() => setDirSaved(false), 2500)
    } catch (error) {
      setDirError(
        error instanceof ApiError ? error.message : 'The API server did not answer. The folder did not change.',
      )
    }
  }

  const syncNow = async () => {
    setSyncing(true)
    setSyncMessage(null)
    try {
      const result = await apiPost<{ ok: boolean; message: string; store: StoreSummary }>('/api/sync')
      setDataFile(result.store)
      setSyncMessage(result.message)
    } catch (error) {
      setSyncMessage(
        error instanceof ApiError ? error.message : 'The API server did not answer. Nothing was synced.',
      )
    } finally {
      setSyncing(false)
    }
  }

  const saveSyncTimer = async (auto = syncAuto, minutes = syncMinutes) => {
    const every = Math.max(1, Math.min(1440, Math.round(Number(minutes) || 30)))
    setSyncMinutes(String(every))
    try {
      setDataFile(await apiPost<StoreSummary>('/api/sync/settings', { auto, minutes: every }))
    } catch {
      setSyncMessage('The API server did not answer. The timer did not change.')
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

  const sdkDays = Math.ceil((new Date(2027, 0, 8).getTime() - Date.now()) / 86_400_000)

  const copyLink = () => {
    navigator.clipboard?.writeText(storeUrl).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="page">
      <PageHead
        title="Settings"
        lede="The connection, the stored data and the rules that keep the account safe."
        actions={<Badge tone="quiet">Changes save as you make them</Badge>}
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
                title="Team"
                hint="Seat 1 is the account that connected first. The seat in use is the one every screen reads."
                actions={
                  <Badge tone={accounts?.count ? 'jade' : 'gilt'}>
                    {accounts?.count ?? (fanvue?.connected ? 1 : 0)} connected
                  </Badge>
                }
              >
                <div className="stack" style={{ gap: 0 }}>
                  {(accounts?.accounts ?? []).map((a, i) => {
                    const busy = busyAccount === a.key
                    return (
                      <div
                        key={a.key}
                        className="row row--between"
                        style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)', gap: 12 }}
                      >
                        <div className="row" style={{ gap: 11, minWidth: 0 }}>
                          <Avatar name={a.name ?? a.handle ?? 'Fanvue'} />
                          <div style={{ minWidth: 0 }}>
                            <div className="row row--wrap" style={{ gap: 6 }}>
                              <span style={{ fontSize: 13 }}>{a.name ?? 'Name not returned'}</span>
                              <Badge tone={a.primary ? 'solid' : 'quiet'}>Seat {i + 1}</Badge>
                              {a.active ? <Badge tone="jade">In use</Badge> : null}
                            </div>
                            <div className="meta">
                              {a.handle ? `@${a.handle}` : 'Handle not returned'}
                              {a.primary ? ' · connected first' : ''}
                            </div>
                          </div>
                        </div>
                        <div className="row">
                          <Btn
                            size="sm"
                            variant={a.active ? 'line' : 'primary'}
                            disabled={a.active || busy}
                            onClick={() => void pickAccount(a.key)}
                          >
                            {a.active ? 'Selected' : busy ? 'Switching…' : 'Use'}
                          </Btn>
                          <Btn
                            size="sm"
                            variant="danger"
                            disabled={busy}
                            onClick={() => void removeAccount(a.key)}
                          >
                            Remove
                          </Btn>
                        </div>
                      </div>
                    )
                  })}
                  {!accounts?.count ? (
                    <p className="hint" style={{ margin: '10px 0 0' }}>
                      No account is connected yet. Connect Fanvue above to fill seat 1.
                    </p>
                  ) : null}
                </div>
                {accountsError ? (
                  <p className="hint" style={{ color: 'var(--rouge)', marginTop: 10 }}>
                    {accountsError}
                  </p>
                ) : null}

                {fanvue?.connected ? (
                  <>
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
                      {fanvue.profile?.name ? `${fanvue.profile.name} is in use. ` : ''}
                      The rail, the top bar and the data file all follow this seat. Use another seat to
                      change all three at once.
                    </p>
                  </>
                ) : (
                  <p className="hint" style={{ marginTop: 10 }}>
                    Connect Fanvue above. The name and handle come from the sign-in and fill seat 1.
                  </p>
                )}

                <hr className="rule" />
                <div className="row row--between" style={{ gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 13 }}>Connect another account</div>
                    <p className="hint">
                      Each Fanvue sign-in adds a seat. The new seat comes back to this console and goes
                      into use.
                    </p>
                  </div>
                  {fanvue?.configured ? (
                    <a className="btn btn--primary" href="/api/auth/start">
                      <UserPlus size={14} /> Add account
                    </a>
                  ) : (
                    <Btn variant="primary" disabled>
                      Add account
                    </Btn>
                  )}
                </div>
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
                  <KV k="File" v={dataFile?.location?.file ?? dataFile?.file ?? '.backstage-data.json'} />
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
                  <KV k="Subscribers" v={String(dataFile?.current?.counts.subscribers ?? 0)} />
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
                  Removing an account clears its part of this file. A new copy of the app starts with no
                  data, and fills the file again when it connects.
                </p>

                <hr className="rule" />
                <Field
                  label="File location"
                  hint="A folder on this machine, for example R:\BackstageData. Empty keeps the file in the app folder."
                >
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      className="input mono"
                      placeholder={dataFile?.location?.defaultFile ?? 'app folder'}
                      value={dirDraft}
                      onChange={(e) => {
                        setDirDraft(e.target.value)
                        setDirError(null)
                        setDirSaved(false)
                      }}
                      spellCheck={false}
                      aria-label="Data file folder"
                    />
                    <Btn size="sm" onClick={() => void saveDataDir(dirDraft)}>
                      Save
                    </Btn>
                    <Btn
                      size="sm"
                      variant="line"
                      onClick={() => {
                        setDirDraft('')
                        void saveDataDir('')
                      }}
                    >
                      Default
                    </Btn>
                  </div>
                </Field>
                {dirError ? (
                  <p className="hint" style={{ color: 'var(--rouge)', marginTop: 8 }}>
                    {dirError}
                  </p>
                ) : dirSaved ? (
                  <p className="row" style={{ color: 'var(--jade)', marginTop: 8, gap: 5 }}>
                    <Check size={13} /> Saved. The file moved to the new path.
                  </p>
                ) : (
                  <p className="hint" style={{ marginTop: 8 }}>
                    {dataFile?.location?.dir
                      ? `Saved folder: ${dataFile.location.dir}`
                      : `Saved folder: the app folder (${dataFile?.location?.defaultFile ?? '.backstage-data.json'}).`}
                  </p>
                )}
              </Panel>

              <Panel
                title="Sync"
                hint="Copy the account into the file, now or on a timer"
                actions={
                  <Badge tone={dataFile?.sync?.lastSync ? 'jade' : 'quiet'}>
                    {dataFile?.sync?.lastSync ? `Synced ${timeAgo(dataFile.sync.lastSync)}` : 'Never synced'}
                  </Badge>
                }
              >
                <div className="panel panel--plain" style={{ padding: '2px 14px' }}>
                  <KV k="Account" v={fanvue?.profile?.name ?? 'not connected'} />
                  <KV
                    k="Last sync"
                    v={dataFile?.sync?.lastSync ? timeAgo(dataFile.sync.lastSync) : 'nothing synced yet'}
                  />
                  <KV k="Chats" v={String(dataFile?.sync?.counts?.chats ?? 0)} />
                  <KV k="Chats with messages" v={String(dataFile?.sync?.counts?.messages ?? 0)} />
                  <KV k="Vault items" v={String(dataFile?.sync?.counts?.media ?? 0)} />
                  <KV k="Posts" v={String(dataFile?.sync?.counts?.posts ?? 0)} />
                </div>
                <div className="row row--between" style={{ marginTop: 12 }}>
                  <Btn
                    variant="primary"
                    size="sm"
                    icon={<RefreshCw size={13} />}
                    onClick={() => void syncNow()}
                    disabled={syncing || !fanvue?.connected}
                  >
                    {syncing ? 'Syncing…' : 'Sync now'}
                  </Btn>
                  <span className="meta">The button reads Fanvue at once</span>
                </div>
                <hr className="rule" />
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Timed sync</div>
                    <p className="hint">
                      Runs in the app server. It keeps going when this window is closed.
                    </p>
                  </div>
                  <Switch
                    checked={syncAuto}
                    onChange={(v) => {
                      setSyncAuto(v)
                      void saveSyncTimer(v, syncMinutes)
                    }}
                  />
                </div>
                <div className="row" style={{ marginTop: 10, gap: 8 }}>
                  <span className="meta">Every</span>
                  <input
                    className="input input--sm"
                    type="number"
                    min="1"
                    max="1440"
                    style={{ width: 90 }}
                    value={syncMinutes}
                    onChange={(e) => setSyncMinutes(e.target.value)}
                    aria-label="Minutes between syncs"
                  />
                  <span className="meta">minutes</span>
                  <Btn size="sm" variant="line" onClick={() => void saveSyncTimer()}
                  >
                    Save timer
                  </Btn>
                </div>
                {syncMessage ? (
                  <p className="hint" style={{ marginTop: 10, color: 'var(--text-dim)' }}>
                    {syncMessage}
                  </p>
                ) : null}
                {dataFile?.sync?.lastError ? (
                  <p className="hint" style={{ color: 'var(--rouge)', marginTop: 8 }}>
                    Last sync stopped early: {dataFile.sync.lastError}
                  </p>
                ) : null}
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
                hint="Not connected yet. This console calls no model, so it takes no key."
                actions={<Badge tone="quiet">Planned</Badge>}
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
                          <Badge tone="quiet">Not connected</Badge>
                        </div>
                      </div>
                      <p className="hint">{p.note}</p>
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

              <Panel title="Audiences" hint="Followers, trial fans and subscribers get their own answers">
                <div className="stack">
                  {(['Followers', 'Trial fans', 'Subscribers'] as const).map((name) => (
                    <div
                      key={name}
                      style={{ paddingBottom: 10, borderBottom: '1px solid var(--line-soft)' }}
                    >
                      <div className="row row--between">
                        <span style={{ fontSize: 13 }}>{name}</span>
                        <div className="row">
                          <select
                            className="select select--sm"
                            style={{ maxWidth: 110 }}
                            value={audiences[name].tone}
                            onChange={(e) =>
                              setAudiences((a) => ({ ...a, [name]: { ...a[name], tone: e.target.value } }))
                            }
                            aria-label={`${name} tone`}
                          >
                            <option>Soft</option>
                            <option>Warm</option>
                            <option>Direct</option>
                          </select>
                          <Switch
                            checked={audiences[name].reply}
                            onChange={(v) =>
                              setAudiences((a) => ({ ...a, [name]: { ...a[name], reply: v } }))
                            }
                          />
                        </div>
                      </div>
                      <p className="hint">
                        {name === 'Followers'
                          ? 'No subscription yet. The AI keeps the chat free and offers nothing.'
                          : name === 'Trial fans'
                            ? 'Trial is running. The AI shows what a paid chat holds, with one offer.'
                            : 'Paying fans. The AI may offer a set when the chat gives a reason.'}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  The split comes from Fanvue. These switches decide how this console would answer each
                  group. The plan each fan holds sets the level; open Fans to see it. Sending is not wired.
                </p>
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

              <Panel title="Language and voice" hint="How the AI speaks, and in which language">
                <Field label="Reply language" hint="The language a fan writes in wins, unless you pin one here.">
                  <select
                    className="select"
                    value={ai.language}
                    onChange={(e) => updateAi({ language: e.target.value }, `Reply language: ${e.target.value}.`)}
                  >
                    <option value="match">Match the fan</option>
                    <option value="en">English</option>
                    <option value="de">German</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="pt">Portuguese</option>
                    <option value="it">Italian</option>
                  </select>
                </Field>
                <div className="row row--between" style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 13 }}>Swear words, as the fan uses them</span>
                  <Switch
                    checked={ai.swear}
                    onChange={(v) => updateAi({ swear: v }, `Swearing ${v ? 'on' : 'off'}.`)}
                  />
                </div>
                <div className="row row--between" style={{ marginTop: 8 }}>
                  <span style={{ fontSize: 13 }}>Voice notes from the voice library</span>
                  <Switch
                    checked={ai.voiceNotes}
                    onChange={(v) => updateAi({ voiceNotes: v }, `Voice notes ${v ? 'on' : 'off'}.`)}
                  />
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  {ai.voiceNotes
                    ? 'A voice note needs a voice in the Studio library first.'
                    : 'Off. Voice notes stay off until you add a voice in Studio.'}
                </p>
              </Panel>

              <Panel title="Day and night" hint="A quiet window where the AI holds new replies">
                <div className="grid grid--2">
                  <Field label="Quiet from">
                    <input
                      className="input input--sm"
                      type="time"
                      value={ai.sleepFrom}
                      onChange={(e) => updateAi({ sleepFrom: e.target.value }, `Quiet hours start ${e.target.value}.`)}
                    />
                  </Field>
                  <Field label="Quiet to">
                    <input
                      className="input input--sm"
                      type="time"
                      value={ai.sleepTo}
                      onChange={(e) => updateAi({ sleepTo: e.target.value }, `Quiet hours end ${e.target.value}.`)}
                    />
                  </Field>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <Badge tone={inQuietHours(ai) ? 'gilt' : 'jade'}>
                    {inQuietHours(ai) ? 'Quiet hours now' : 'Open now'}
                  </Badge>
                  <span className="meta">Times use this computer's clock</span>
                </div>
                <p className="hint" style={{ marginTop: 8 }}>
                  Held replies go out after the window ends. Nothing is lost.
                </p>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel
                title="Behaviour"
                hint="What the AI may do, in every chat"
                actions={<Badge tone={ai.enabled ? 'jade' : 'quiet'}>{ai.enabled ? 'On' : 'Off'}</Badge>}
              >
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Auto reply</div>
                    <p className="hint">The master switch. Off pauses every chat at once.</p>
                  </div>
                  <Switch
                    checked={ai.enabled}
                    onChange={(v) => updateAi({ enabled: v }, `Auto reply ${v ? 'on' : 'off'}.`)}
                  />
                </div>
                <hr className="rule" />
                <Field label="Reply approval" hint="Approval holds a draft before it goes to a fan.">
                  <Pills
                    value={ai.approval}
                    onChange={(v) => updateAi({ approval: v }, `Reply approval: ${v}.`)}
                    options={[
                      { value: 'off', label: 'No review' },
                      { value: 'vip', label: 'Top fans' },
                      { value: 'all', label: 'Every reply' },
                    ]}
                  />
                </Field>
                <Field label="Reply speed" hint="A tiered speed answers your best fans first.">
                  <Pills
                    value={ai.replySpeed}
                    onChange={(v) => updateAi({ replySpeed: v }, `Reply speed: ${v}.`)}
                    options={[
                      { value: 'instant', label: 'Instant' },
                      { value: 'human', label: 'Human' },
                      { value: 'tiered', label: 'By tier' },
                    ]}
                  />
                </Field>
                {(
                  [
                    ['typing', 'Typing indicator', 'The reply takes about as long as a person would take.'],
                    ['fanMemory', 'Fan memory', 'Remember names, likes and past purchases.'],
                    ['vision', 'Photo understanding', 'Read the photos and videos a fan sends.'],
                    ['autoTag', 'Auto tag the vault', 'Match media to the chat by tag.'],
                    ['orderedSets', 'Ordered sets in parts', 'Part 1 unlocks the next part.'],
                    ['greetings', 'Online greetings', 'Open the chat when a fan comes online.'],
                  ] as const
                ).map(([key, title, note]) => (
                  <div className="row row--between" key={key} style={{ marginTop: 10 }}>
                    <div>
                      <div style={{ fontSize: 13 }}>{title}</div>
                      <p className="hint">{note}</p>
                    </div>
                    <Switch checked={ai[key]} onChange={(v) => setBehaviour(key, v, title)} />
                  </div>
                ))}
                <p className="hint" style={{ marginTop: 12 }}>
                  These switches are saved in this browser. Sending is not wired, so a change here plans a reply and
                  does not write one.
                </p>
              </Panel>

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
                      Every AI reply waits for a person. That takes a lot of time, so use it for a new
                      persona or a bad week.
                    </p>
                  ) : null}
                </div>
              </Panel>

              <Panel
                title="Cost"
                hint="What the models cost, against what they earn"
                actions={<Badge tone="gilt">Sample figures</Badge>}
              >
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

              <Panel title="Limits" hint="The price floor and the daily cap">
                <div className="grid grid--2">
                  <Field label="Lowest PPV price" hint="The AI never offers below this figure.">
                    <div className="row" style={{ gap: 6 }}>
                      <span className="meta">$</span>
                      <NumberInput
                        label="Lowest PPV price"
                        min={1}
                        value={ai.ppvFloor}
                        onCommit={(ppvFloor) => updateAi({ ppvFloor }, `Lowest PPV price $${ppvFloor}.`)}
                      />
                    </div>
                  </Field>
                  <Field label="Fan daily budget" hint="Credits one fan may cost in a day.">
                    <NumberInput
                      label="Fan daily budget"
                      min={1}
                      value={ai.fanDailyBudget}
                      onCommit={(fanDailyBudget) =>
                        updateAi({ fanDailyBudget }, `Fan daily budget ${fanDailyBudget} credits.`)
                      }
                    />
                  </Field>
                </div>
                <p className="hint">
                  When a fan reaches the budget, the AI sends one polite sign-off line and stops for the day.
                </p>
              </Panel>

              <Panel
                title="If/then rules"
                hint="Plain rules the AI follows before it writes"
                actions={<Badge tone="quiet">{ai.rules.length} rules</Badge>}
              >
                <div className="stack stack--sm">
                  {ai.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="row row--between"
                      style={{ gap: 10, padding: '6px 0', borderBottom: '1px solid var(--line-soft)' }}
                    >
                      <div style={{ fontSize: 12.5 }}>
                        <b>If</b> {rule.when} <b>then</b> {rule.then}
                      </div>
                      <div className="row">
                        <Switch
                          checked={rule.on}
                          onChange={(v) =>
                            updateAi(
                              {
                                rules: ai.rules.map((r) => (r.id === rule.id ? { ...r, on: v } : r)),
                              },
                              `Rule ${v ? 'on' : 'off'}: ${rule.when}.`,
                            )
                          }
                        />
                        <Btn
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            updateAi(
                              { rules: ai.rules.filter((r) => r.id !== rule.id) },
                              `Rule removed: ${rule.when}.`,
                            )
                          }
                        >
                          Remove
                        </Btn>
                      </div>
                    </div>
                  ))}
                  {ai.rules.length === 0 ? (
                    <p className="hint" style={{ margin: 0 }}>
                      No rules yet. Add one below, or ask Your AI to make it.
                    </p>
                  ) : null}
                </div>
                <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="input input--sm"
                    placeholder="When a fan asks for a call"
                    value={ruleWhen}
                    onChange={(e) => setRuleWhen(e.target.value)}
                    aria-label="Rule condition"
                  />
                  <input
                    className="input input--sm"
                    placeholder="Then say no and pause"
                    value={ruleThen}
                    onChange={(e) => setRuleThen(e.target.value)}
                    aria-label="Rule action"
                  />
                  <Btn
                    size="sm"
                    variant="line"
                    disabled={!ruleWhen.trim() || !ruleThen.trim()}
                    onClick={() => {
                      const when = ruleWhen.trim()
                      const then = ruleThen.trim()
                      updateAi(
                        { rules: [...ai.rules, { id: `r${Date.now()}`, when, then, on: true }] },
                        `Rule added: ${when}.`,
                      )
                      setRuleWhen('')
                      setRuleThen('')
                    }}
                  >
                    Add rule
                  </Btn>
                </div>
              </Panel>

              <Panel title="Plan" hint="Seats, credits and what Fanvue bills">
                <KV k="Connected seats" v={String(accounts?.count ?? 0)} />
                <KV k="Plan" v="not set in this build" />
                <KV k="Included credits" v="not read" />
                <div className="row" style={{ marginTop: 10 }}>
                  <Btn size="sm" variant="line" onClick={() => go('plan')}>
                    Open Plan
                  </Btn>
                  <span className="meta">Plans and credits are billed on Fanvue</span>
                </div>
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
                actions={<Badge tone="quiet">Not connected</Badge>}
              >
                <div className="row row--between">
                  <div>
                    <div style={{ fontSize: 13 }}>Telegram bot</div>
                    <p className="hint">Sale and review messages. Media is never sent to Telegram.</p>
                  </div>
                  <Btn variant="line" size="sm" disabled>
                    Not available yet
                  </Btn>
                </div>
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
              <Panel
                title="Nudges"
                hint="Missed approvals and quiet revenue, bundled"
                actions={<Badge tone="gilt">Sample figures</Badge>}
              >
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
                  <Switch checked disabled onChange={() => {}} label="" />
                </div>
                <div className="row row--between" style={{ marginTop: 8 }}>
                  <span style={{ fontSize: 13 }}>Review still waiting after 30 minutes</span>
                  <Switch checked disabled onChange={() => {}} label="" />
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
                  This takes effect when sending is wired. Nothing is sent to fans today.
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
              <Panel title="Listing readiness" hint="What is left before an App Store listing">
                <CheckRow
                  state="todo"
                  title="Hosted site with HTTPS"
                  body="Not set up. A listing needs a hosted site with privacy policy, terms, data deletion and support pages."
                />
                <CheckRow
                  state="warn"
                  title="Minimal permissions"
                  body={`The app asks for ${fanvue?.requested.length ?? DEFAULT_SCOPES.length} scopes, including write access it does not use yet. Trim the list before review.`}
                />
                <CheckRow
                  state="todo"
                  title="Fanvue payments for paid features"
                  body="No paid feature is built yet. Any paid feature must be billed through Fanvue."
                />
                <CheckRow
                  state="warn"
                  title="Builder SDK session recording"
                  body="Required for on-platform apps by 8 January 2027. Not switched on yet."
                  action={
                    <Badge tone="gilt">{sdkDays > 0 ? `${sdkDays} days` : 'Past due'}</Badge>
                  }
                />
                <CheckRow
                  state="todo"
                  title="Reviewer access"
                  body="Set up a test login with a sample storefront item for the reviewer."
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
                  Saved chats stay on this computer. Clear stored data, on the Accounts tab, deletes
                  them.
                </p>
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
                    value={template}
                    maxLength={500}
                    onChange={(e) => setTemplate(e.target.value)}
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
                  <Switch checked disabled onChange={() => {}} />
                </div>
                <p className="hint" style={{ marginTop: 8 }}>
                  Simple hides everything that is already at a good default. It does not change any of them.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        <p className="hint">
          The connection, the team, the data folder and the sync are saved on this machine. No Fanvue
          account is changed.
        </p>
      </div>

      <Modal
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        title="Disconnect Fanvue?"
        hint="The console stops reading this account at once."
        footer={
          <>
            <Btn onClick={() => setDisconnectOpen(false)}>Keep connection</Btn>
            <Btn
              variant="primary"
              onClick={() => {
                setDisconnectOpen(false)
                setTest('idle')
                void fetch('/api/auth/disconnect', { method: 'POST' }).finally(() => {
                  announceAccountChange()
                  void reloadFanvue()
                  void loadStore()
                  void loadAccounts()
                })
              }}
            >
              Disconnect
            </Btn>
          </>
        }
      >
        <p className="hint" style={{ color: 'var(--text-dim)' }}>
          The copy of this account's chats saved on this computer is deleted. Nothing is deleted on
          Fanvue.
        </p>
      </Modal>
    </div>
  )
}
