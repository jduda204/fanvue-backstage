/* Approvals: where a draft waits for the creator. Approving copies it; the
   app never sends a message to a fan. */

import { useState } from 'react'
import { Plus, ShieldCheck, Trash2 } from 'lucide-react'
import {
  Badge,
  Btn,
  Empty,
  Field,
  KV,
  NumberInput,
  PageHead,
  Panel,
  Switch,
  Tabs,
} from '../components/ui'
import { inQuietHours, useAiSettings } from '../autopilot'
import { useFanvueAuth } from '../auth'
import { useDrafts } from '../drafts'
import { DraftCard } from '../components/DraftCard'

type TabKey = 'waiting' | 'rules' | 'settings'

const REASONS = [
  'The fan may be under 18.',
  'The fan asks whether a person or an AI is writing.',
  'The fan mentions self-harm, suicide or danger.',
  'The fan asks to meet, call, or move off Fanvue.',
  'The chat turns to violence or an act without consent.',
  'The fan asks you to stop writing, or disputes a charge.',
]

export default function Approvals() {
  const [tab, setTab] = useState<TabKey>('waiting')
  const { settings, update } = useAiSettings()
  const [when, setWhen] = useState('')
  const [then, setThen] = useState('')
  const quiet = inQuietHours(settings)
  const { state: fanvue } = useFanvueAuth()
  const drafts = useDrafts(fanvue?.profile?.handle)

  const addRule = () => {
    const cleanWhen = when.trim()
    const cleanThen = then.trim()
    if (!cleanWhen || !cleanThen) return
    const rule = {
      id: `r${Date.now()}`,
      when: cleanWhen,
      then: cleanThen,
      on: true,
    }
    update({ rules: [...settings.rules, rule] }, `Rule added: ${cleanWhen}`)
    setWhen('')
    setThen('')
  }

  return (
    <div className="page">
      <PageHead
        title="Approvals"
        lede="Every AI draft waits here for you. Nothing is sent unless you press Send on it."
        actions={<Badge tone="quiet">{drafts.length} waiting</Badge>}
      />

      <div className="stack stack--lg">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'waiting', label: 'Waiting' },
            { value: 'rules', label: 'Rules' },
            { value: 'settings', label: 'Settings' },
          ]}
        />

        {tab === 'waiting' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel
                title="Waiting for you"
                hint="Drafts you asked for in the Inbox, kept in this browser."
                actions={<Badge tone="quiet">{drafts.length}</Badge>}
              >
                {drafts.length ? (
                  drafts.map((draft) => <DraftCard key={draft.id} draft={draft} showFan />)
                ) : (
                  <Empty
                    title="No drafts wait for you"
                    body="Open a chat in the Inbox and press AI draft. The draft waits here until you approve or skip it."
                  />
                )}
                <p className="hint" style={{ marginTop: 12 }}>
                  Approving copies the text. You paste and send it on Fanvue.
                </p>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="When a chat is held" hint="The model is told to write no draft, and to leave these to you">
                <div className="stack stack--sm">
                  {REASONS.map((reason, index) => (
                    <div key={reason} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                      <span
                        className="num"
                        style={{ color: 'var(--text-faint)', minWidth: 16, fontSize: 12.5, paddingTop: 2 }}
                      >
                        {index + 1}
                      </span>
                      <span style={{ fontSize: 13, lineHeight: 1.5 }}>{reason}</span>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel
                title="Quiet hours"
                hint="Kept for when replies are sent on their own, which this app does not do"
                actions={<Badge tone={quiet ? 'gilt' : 'jade'}>{quiet ? 'In quiet hours' : 'Awake'}</Badge>}
              >
                <div className="row" style={{ gap: 10 }}>
                  <span className="meta">From</span>
                  <input
                    className="input input--sm"
                    type="time"
                    style={{ width: 110 }}
                    value={settings.sleepFrom}
                    onChange={(e) => update({ sleepFrom: e.target.value }, `Quiet hours start ${e.target.value}`)}
                    aria-label="Quiet hours start"
                  />
                  <span className="meta">to</span>
                  <input
                    className="input input--sm"
                    type="time"
                    style={{ width: 110 }}
                    value={settings.sleepTo}
                    onChange={(e) => update({ sleepTo: e.target.value }, `Quiet hours end ${e.target.value}`)}
                    aria-label="Quiet hours end"
                  />
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  The clock follows this computer. You can ask for a draft at any time.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'rules' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel
                title="If this, then that"
                hint="Hard rules the AI follows before it writes"
                actions={<Badge tone="quiet">{settings.rules.length} rules</Badge>}
              >
                <div className="stack">
                  {settings.rules.map((rule) => (
                    <div key={rule.id} style={{ padding: '9px 0', borderBottom: '1px solid var(--line-soft)' }}>
                      <div className="row row--between" style={{ gap: 10 }}>
                        <div style={{ minWidth: 0 }}>
                          <div className="row row--wrap" style={{ gap: 6 }}>
                            <Badge tone="quiet">If</Badge>
                            <span style={{ fontSize: 13 }}>{rule.when}</span>
                          </div>
                          <div className="row row--wrap" style={{ gap: 6, marginTop: 5 }}>
                            <Badge tone="solid">Then</Badge>
                            <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>{rule.then}</span>
                          </div>
                        </div>
                        <div className="row">
                          <Switch
                            checked={rule.on}
                            onChange={(value) =>
                              update(
                                {
                                  rules: settings.rules.map((item) =>
                                    item.id === rule.id ? { ...item, on: value } : item,
                                  ),
                                },
                                `Rule ${value ? 'on' : 'off'}: ${rule.when}`,
                              )
                            }
                          />
                          <Btn
                            size="sm"
                            variant="danger"
                            icon={<Trash2 size={13} />}
                            onClick={() =>
                              update(
                                { rules: settings.rules.filter((item) => item.id !== rule.id) },
                                `Rule removed: ${rule.when}`,
                              )
                            }
                          >
                            Remove
                          </Btn>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Add a rule" hint="One condition, one action">
                <Field label="When a fan…" hint="Keep it short. Example: asks for a video call.">
                  <input
                    className="input"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                    placeholder="asks for a video call"
                  />
                </Field>
                <div style={{ marginTop: 10 }}>
                  <Field label="Then the AI…" hint="One action. Example: says no and holds the chat.">
                    <input
                      className="input"
                      value={then}
                      onChange={(e) => setThen(e.target.value)}
                      placeholder="says no and holds the chat"
                    />
                  </Field>
                </div>
                <div className="row" style={{ marginTop: 12 }}>
                  <Btn
                    variant="primary"
                    icon={<Plus size={14} />}
                    onClick={addRule}
                    disabled={!when.trim() || !then.trim()}
                  >
                    Add rule
                  </Btn>
                </div>
              </Panel>

              <Panel title="Locked rules" hint="These stay on and cannot be switched off">
                <div className="stack stack--sm">
                  {[
                    'No payment outside Fanvue. No link, no handle, no invite.',
                    'No meeting, no call, no address.',
                    'No minor, no non-consensual act, no violence.',
                    'Blocked fan stays blocked, whatever the chat says.',
                  ].map((line) => (
                    <div key={line} className="row" style={{ gap: 8 }}>
                      <ShieldCheck size={13} style={{ color: 'var(--jade)' }} />
                      <span style={{ fontSize: 13 }}>{line}</span>
                    </div>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  A locked rule holds the chat for you. The AI does not answer past it.
                </p>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'settings' ? (
          <div className="split">
            <div className="stack stack--lg">
              <Panel title="Limits" hint="What the AI may spend and offer">
                <Field
                  label="Lowest price, in dollars"
                  hint="The AI never offers a set below this figure."
                >
                  <NumberInput
                    label="Lowest price"
                    min={1}
                    width={120}
                    value={settings.ppvFloor}
                    onCommit={(ppvFloor) => update({ ppvFloor }, `Lowest price $${ppvFloor}`)}
                  />
                </Field>
                <div style={{ marginTop: 12 }}>
                  <Field
                    label="Fan budget, in credits a day"
                    hint="After this figure the AI sends a polite sign-off and waits."
                  >
                    <NumberInput
                      label="Fan budget"
                      min={1}
                      step={5}
                      width={120}
                      value={settings.fanDailyBudget}
                      onCommit={(fanDailyBudget) =>
                        update({ fanDailyBudget }, `Fan budget ${fanDailyBudget} credits`)
                      }
                    />
                  </Field>
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  A budget caps a fan who never buys. A fan who buys is not capped by it.
                </p>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Where these settings live" hint="Local to this console">
                <KV k="Saved in" v="This browser" />
                <KV k="Lowest price" v={`$${settings.ppvFloor}`} />
                <KV k="Fan budget" v={`${settings.fanDailyBudget} credits`} />
                <KV k="Quiet hours" v={`${settings.sleepFrom} to ${settings.sleepTo}`} />
                <p className="hint" style={{ marginTop: 10 }}>
                  No Fanvue account changes. The lowest price and the rules are given to the model with each draft.
                </p>
              </Panel>

            </div>
          </div>
        ) : null}

        <p className="hint">
          Approvals change this console only. No message leaves this app for a fan.
        </p>
      </div>
    </div>
  )
}
