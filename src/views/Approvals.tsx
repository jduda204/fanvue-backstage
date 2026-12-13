/* Approvals: where a draft waits before it goes to a fan.
   Sending is not wired to Fanvue yet, so no draft can arrive. The page says
   that in plain words instead of showing a fake queue. */

import { useState } from 'react'
import { Clock, Info, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import {
  Badge,
  Btn,
  Empty,
  Field,
  KV,
  NumberInput,
  PageHead,
  Panel,
  Pills,
  Switch,
  Tabs,
} from '../components/ui'
import { inQuietHours, useAiSettings } from '../autopilot'
import { go } from '../nav'

type TabKey = 'waiting' | 'rules' | 'settings'

const REASONS = [
  'The master auto-reply switch is off. Drafting stops for every chat.',
  'The approval mode holds the draft, or it holds drafts for top fans only.',
  'The chat is paused by a flag on the media, an age concern, or a block on Fanvue.',
  'The day and night cycle is in its quiet hours. Held replies go out after the window.',
  'There are no credits left to draft. Top up before the next reply.',
  'Fanvue is disconnected. Reconnect in Settings, and held replies go out after the sync.',
]

export default function Approvals() {
  const [tab, setTab] = useState<TabKey>('waiting')
  const { settings, update } = useAiSettings()
  const [when, setWhen] = useState('')
  const [then, setThen] = useState('')
  const quiet = inQuietHours(settings)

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
        lede="A draft waits here before a fan sees it. The queue is empty, because sending is not wired to Fanvue yet."
        actions={<Badge tone="quiet">0 waiting</Badge>}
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
                hint="Every draft the AI writes shows here first, with the chat it belongs to."
                actions={<Badge tone="quiet">0</Badge>}
              >
                <Empty
                  title="No drafts wait for you"
                  body="Drafting and sending are not switched on for this build. No draft can arrive, and nothing is held back from a fan. When sending is wired, each draft shows here with the chat, the text, and three choices: send, edit, or skip."
                />
                <p className="hint" style={{ marginTop: 12 }}>
                  Nothing here is a sample. The number is zero because this console does not write to a
                  real chat.
                </p>
              </Panel>

              <Panel title="Approval mode" hint="Who waits for a person before a reply">
                <Pills
                  value={settings.approval}
                  onChange={(value) =>
                    update(
                      { approval: value },
                      value === 'off'
                        ? 'Approval: off'
                        : value === 'vip'
                          ? 'Approval: top fans only'
                          : 'Approval: every reply',
                    )
                  }
                  options={[
                    { value: 'off', label: 'No review' },
                    { value: 'vip', label: 'Top fans only' },
                    { value: 'all', label: 'Every reply' },
                  ]}
                />
                <p className="hint" style={{ marginTop: 10 }}>
                  {settings.approval === 'off'
                    ? 'Replies go out at once. This is the fastest mode, and the easiest way to send a price you did not want.'
                    : settings.approval === 'vip'
                      ? 'Replies to top fans wait here. Replies to the rest go out at once.'
                      : 'Every reply waits here. Use it for a new persona, or for a week when the account must stay tight.'}
                </p>
              </Panel>
            </div>

            <div className="stack stack--lg">
              <Panel title="Why a reply waits" hint="Checked in this order">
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
                hint="Replies wait during these hours and go out after"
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
                  The clock follows this computer. Nothing reaches a fan during quiet hours.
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
                <KV k="Approval" v={settings.approval === 'off' ? 'No review' : settings.approval === 'vip' ? 'Top fans only' : 'Every reply'} />
                <KV k="Lowest price" v={`$${settings.ppvFloor}`} />
                <KV k="Fan budget" v={`${settings.fanDailyBudget} credits`} />
                <KV k="Quiet hours" v={`${settings.sleepFrom} to ${settings.sleepTo}`} />
                <p className="hint" style={{ marginTop: 10 }}>
                  No Fanvue account changes. The switches show what the AI would do when sending is wired.
                </p>
              </Panel>

              <Panel title="Next step" hint="Watch the drafts before you trust the AI">
                <div className="row" style={{ gap: 8 }}>
                  <Info size={14} style={{ color: 'var(--text-faint)' }} />
                  <span style={{ fontSize: 13 }}>
                    Set the mode to every reply, then read each draft in this page.
                  </span>
                </div>
                <div className="row" style={{ marginTop: 12 }}>
                  <Btn
                    variant="primary"
                    size="sm"
                    onClick={() => update({ approval: 'all' }, 'Approval: every reply')}
                    disabled={settings.approval === 'all'}
                  >
                    {settings.approval === 'all' ? 'Every reply already waits' : 'Hold every reply'}
                  </Btn>
                </div>
                <div className="row" style={{ marginTop: 12, gap: 8 }}>
                  <Btn size="sm" variant="line" onClick={() => go('yourai')}>
                    Ask Your AI
                  </Btn>
                  <Btn size="sm" variant="line" onClick={() => go('inbox')}>
                    Open Inbox
                  </Btn>
                  <Btn size="sm" variant="line" onClick={() => go('coverage')}>
                    <Clock size={12} /> Coverage
                  </Btn>
                </div>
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
