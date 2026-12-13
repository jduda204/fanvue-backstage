/* Your AI: one message changes a setting, and the audit shows what Fanvue
   returned. The AI itself is not wired to Fanvue yet, so a command changes
   this console's own switches. It never sends words to a fan. */

import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, RotateCcw, Undo2 } from 'lucide-react'
import {
  Badge,
  Btn,
  CheckRow,
  Empty,
  Field,
  KV,
  Modal,
  PageHead,
  Panel,
  Switch,
} from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { aiSummary, inQuietHours, useAiSettings, type AiSettings } from '../autopilot'
import { timeAgo, useLive, type ChatList, type MediaList, type PostList } from '../live'
import { go } from '../nav'

type Msg = { id: number; who: 'you' | 'ai'; text: string }

const LANGS: Record<string, string> = {
  english: 'en',
  german: 'de',
  spanish: 'es',
  french: 'fr',
  portuguese: 'pt',
  italian: 'it',
  dutch: 'nl',
  polish: 'pl',
  match: 'match',
  'same language': 'match',
}

const LANGUAGE_NAME: Record<string, string> = {
  match: 'the language the fan writes',
  en: 'English',
  de: 'German',
  es: 'Spanish',
  fr: 'French',
  pt: 'Portuguese',
  it: 'Italian',
  nl: 'Dutch',
  pl: 'Polish',
}

const SWITCHES: { key: keyof AiSettings; label: string; hint: string }[] = [
  { key: 'enabled', label: 'Auto reply', hint: 'Off pauses drafting for every chat at once.' },
  { key: 'typing', label: 'Typing indicator', hint: 'The AI types for as long as the message would take.' },
  { key: 'voiceNotes', label: 'Voice notes', hint: 'Send some answers as a voice note. Voice cloning is not wired yet.' },
  { key: 'fanMemory', label: 'Per-fan memory', hint: 'Keep what a fan told you, so the next reply uses it.' },
  { key: 'vision', label: 'Read fan photos', hint: 'The AI reads the images and videos a fan sends.' },
  { key: 'autoTag', label: 'Auto tag the vault', hint: 'Match a fan request to the media that fits it.' },
  { key: 'orderedSets', label: 'Ordered sets in parts', hint: 'Part 1 opens part 2. Later parts stay locked.' },
  { key: 'greetings', label: 'Say hi when a fan is online', hint: 'The AI opens the chat when a fan comes online.' },
  { key: 'swear', label: 'Allow my kind of language', hint: 'Keep the words the personality uses. Moderation still runs.' },
]

const OPENING =
  'Tell me what to change. For example: approve every reply, lowest price 15, or sleep 23:30 to 08:00. I show you the change at once.'

type Outcome = { patch?: Partial<AiSettings>; note?: string; reply: string }

function interpreted(raw: string, settings: AiSettings): Outcome | null {
  const text = raw.trim().toLowerCase()
  if (!text) return null

  const onOff = text.match(/\b(on|off)\b/)
  const wantsOn = onOff ? onOff[1] === 'on' : null

  if (/\b(auto ?reply|autopilot)\b/.test(text) && wantsOn !== null) {
    return {
      patch: { enabled: wantsOn },
      note: wantsOn ? 'Auto reply on' : 'Auto reply off',
      reply: wantsOn
        ? 'Auto reply is on. Replies go out unless a chat is paused or the approval mode holds them.'
        : 'Auto reply is off. The AI drafts nothing until you switch it back on.',
    }
  }
  if (/\b(pause|resume all|stop the ai)\b/.test(text)) {
    const pause = text.includes('pause') || text.includes('stop')
    return {
      patch: { enabled: !pause },
      note: pause ? 'Auto reply off' : 'Auto reply on',
      reply: pause
        ? 'Auto reply is off. Every chat waits for you.'
        : 'Auto reply is on. The AI answers again.',
    }
  }

  if (/\bapprov/.test(text)) {
    if (/\b(all|every)\b/.test(text)) {
      return {
        patch: { approval: 'all' as const },
        note: 'Approval: every reply',
        reply: 'Approval mode is on for every reply. Each draft waits for you on the Approvals page.',
      }
    }
    if (/\b(vip|top|whale)\b/.test(text)) {
      return {
        patch: { approval: 'vip' as const },
        note: 'Approval: top fans only',
        reply: 'Approval mode is on for top fans only. The rest of the replies go out.',
      }
    }
    if (/\b(none|nothing|no|off)\b/.test(text)) {
      return {
        patch: { approval: 'off' as const },
        note: 'Approval: off',
        reply: 'Approval mode is off. Replies go out without a review.',
      }
    }
  }

  const sleep = text.match(
    /sleep\s+(\d{1,2})(?::(\d{2}))?\s*(?:to|-|until)\s*(\d{1,2})(?::(\d{2}))?/,
  )
  if (sleep) {
    const pad = (n: string | undefined, max: number) =>
      String(Math.min(max, Number(n ?? 0) || 0)).padStart(2, '0')
    const from = `${pad(sleep[1], 23)}:${pad(sleep[2], 59)}`
    const to = `${pad(sleep[3], 23)}:${pad(sleep[4], 59)}`
    return {
      patch: { sleepFrom: from, sleepTo: to },
      note: `Quiet hours ${from} to ${to}`,
      reply: `Quiet hours are ${from} to ${to}. Replies wait and go out after ${to}.`,
    }
  }

  const price = text.match(/(?:lowest|minimum|floor|ppv floor|lowest price)[^\d]*(\d+(?:[.,]\d+)?)/)
  if (price) {
    const value = Math.max(1, Math.round(Number(price[1].replace(',', '.'))))
    return {
      patch: { ppvFloor: value },
      note: `Lowest price $${value}`,
      reply: `The lowest price is now $${value}. The AI never offers a set below it.`,
    }
  }

  const budget = text.match(/(?:fan budget|daily budget|budget)[^\d]*(\d+)/)
  if (budget) {
    const value = Math.max(1, Math.round(Number(budget[1])))
    return {
      patch: { fanDailyBudget: value },
      note: `Fan budget ${value} credits`,
      reply: `A fan may cost ${value} credits a day. After that the AI sends a polite sign-off and waits.`,
    }
  }

  for (const [word, code] of Object.entries(LANGS)) {
    if (text.includes(word) && (/\blanguage\b|\bspeak\b|\breply\b|\bin \w+$/.test(text) || text === word)) {
      return {
        patch: { language: code },
        note: `Language: ${LANGUAGE_NAME[code] ?? code}`,
        reply:
          code === 'match'
            ? 'The AI answers in the language the fan writes, dialect included.'
            : `The AI answers in ${LANGUAGE_NAME[code] ?? code}. Fans who write another language still get ${LANGUAGE_NAME[code] ?? code}.`,
      }
    }
  }

  const speed = text.match(/reply speed\s+(instant|human|tiered)/)
  if (speed) {
    const value = speed[1] as AiSettings['replySpeed']
    return {
      patch: { replySpeed: value },
      note: `Reply speed: ${value}`,
      reply:
        value === 'instant'
          ? 'Every fan gets an answer at once.'
          : value === 'human'
            ? 'Replies wait a natural moment before they go out.'
            : 'Top fans get an answer first. Cold fans wait longer.',
    }
  }

  const toggleMap: { test: RegExp; key: keyof AiSettings; label: string }[] = [
    { test: /voice/, key: 'voiceNotes', label: 'Voice notes' },
    { test: /typing/, key: 'typing', label: 'Typing indicator' },
    { test: /memory/, key: 'fanMemory', label: 'Fan memory' },
    { test: /vision|photo|image/, key: 'vision', label: 'Fan photos' },
  ]
  for (const item of toggleMap) {
    if (item.test.test(text) && wantsOn !== null) {
      return {
        patch: { [item.key]: wantsOn } as Partial<AiSettings>,
        note: `${item.label} ${wantsOn ? 'on' : 'off'}`,
        reply: `${item.label} ${wantsOn ? 'is on' : 'is off'}. The other switches stay as they are.`,
      }
    }
  }

  if (/sleep|quiet hour/.test(text)) {
    return {
      reply: `Quiet hours run from ${settings.sleepFrom} to ${settings.sleepTo}. Say for example: sleep 23:30 to 08:00.`,
    }
  }
  if (/price|ppv|offer/.test(text)) {
    return {
      reply: `The lowest price is $${settings.ppvFloor}. Say for example: lowest price 15.`,
    }
  }
  if (/help|what can|change/.test(text)) {
    return {
      reply:
        'I can change: auto reply, approval mode, quiet hours, lowest price, fan budget, language, reply speed, voice notes, typing, memory and fan photos.',
    }
  }
  return {
    reply:
      'I did not change anything. I can change auto reply, approval mode, quiet hours, lowest price, fan budget, language, reply speed, voice notes, typing, memory and fan photos.',
  }
}

export default function YourAI() {
  const { settings, update, undo, reset, canUndo } = useAiSettings()
  const [messages, setMessages] = useState<Msg[]>([{ id: 0, who: 'ai', text: OPENING }])
  const [draft, setDraft] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const nextId = useRef(1)

  const chats = useLive<ChatList>('/api/chats?size=50')
  const media = useLive<MediaList>('/api/media?size=50&status=ready')
  const posts = useLive<PostList>('/api/posts?size=50')

  const chatRows = useMemo(() => chats.data?.data ?? [], [chats.data])
  const mediaRows = useMemo(() => media.data?.data ?? [], [media.data])
  const postRows = useMemo(() => posts.data?.data ?? [], [posts.data])

  const untagged = mediaRows.filter((item) => (item.tags?.tags?.length ?? 0) === 0).length
  const unpriced = mediaRows.filter((item) => item.recommendedPrice == null).length
  const unpricedPosts = postRows.filter((item) => item.price == null).length
  const waiting = chatRows.reduce((n, chat) => n + chat.unreadMessagesCount, 0)
  const quiet = inQuietHours(settings)

  const send = (text: string) => {
    const clean = text.trim()
    if (!clean) return
    const result = interpreted(clean, settings)
    const mine: Msg = { id: nextId.current++, who: 'you', text: clean }
    if (!result) {
      setMessages((list) => [...list, mine])
      setDraft('')
      return
    }
    if (result.patch && result.note) update(result.patch, result.note)
    const answer: Msg = { id: nextId.current++, who: 'ai', text: result.reply }
    setMessages((list) => [...list, mine, answer])
    setDraft('')
  }

  const suggestions = ['Approve every reply', 'Lowest price 15', 'Sleep 23:30 to 08:00']

  return (
    <div className="page">
      <PageHead
        title="Your AI"
        lede="Say what you want in your own words. The command lands on this console's switches, and the audit shows what Fanvue returned."
        actions={
          <Btn
            variant="line"
            icon={<Undo2 size={14} />}
            onClick={undo}
            disabled={!canUndo}
          >
            Undo last change
          </Btn>
        }
      />

      <div className="split">
        <div className="stack stack--lg">
          <Panel
            title="Command deck"
            hint="One message, one change. Nothing is sent to a fan."
            actions={<Badge tone={settings.enabled ? 'jade' : 'quiet'}>{settings.enabled ? 'Auto reply on' : 'Auto reply off'}</Badge>}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 330,
                overflowY: 'auto',
                paddingRight: 4,
              }}
            >
              {messages.map((message) => (
                <div
                  key={message.id}
                  style={{
                    alignSelf: message.who === 'you' ? 'flex-end' : 'flex-start',
                    maxWidth: '88%',
                    padding: '8px 11px',
                    borderRadius: 10,
                    fontSize: 13,
                    lineHeight: 1.5,
                    background: message.who === 'you' ? 'var(--rouge-wash)' : 'var(--ink-750)',
                    border: '1px solid var(--line-soft)',
                  }}
                >
                  {message.text}
                </div>
              ))}
            </div>

            <div className="row" style={{ marginTop: 12, gap: 8 }}>
              <input
                className="input"
                placeholder="Ask for a change"
                aria-label="Ask Your AI"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') send(draft)
                }}
              />
              <Btn variant="primary" onClick={() => send(draft)} disabled={!draft.trim()}>
                Send
              </Btn>
            </div>

            <div className="row row--wrap" style={{ marginTop: 10, gap: 6 }}>
              {suggestions.map((item) => (
                <Btn key={item} size="sm" variant="line" onClick={() => send(item)}>
                  {item}
                </Btn>
              ))}
            </div>

            <p className="hint" style={{ marginTop: 10 }}>
              The AI does not answer fans here. This deck changes settings only, and it says so when it
              cannot change something.
            </p>
          </Panel>

          <Panel
            title="Last changes"
            hint="Every change is kept, and one click undoes the newest."
            actions={
              <Btn size="sm" variant="line" icon={<RotateCcw size={13} />} onClick={() => setResetOpen(true)}>
                Reset
              </Btn>
            }
          >
            {settings.log.length === 0 ? (
              <Empty
                title="No change yet"
                body="Send a command above. The change shows here with the time."
              />
            ) : (
              <div className="stack stack--sm">
                {settings.log.slice(0, 6).map((entry) => (
                  <div key={`${entry.at}-${entry.text}`} className="row row--between">
                    <span style={{ fontSize: 13 }}>{entry.text}</span>
                    <span className="meta">{timeAgo(entry.at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="stack stack--lg">
          <Panel
            title="Super Mode audit"
            hint="Reads the connected account. It reports only what Fanvue returns."
            actions={<Badge tone="quiet">{chatRows.length + mediaRows.length + postRows.length} items</Badge>}
          >
            <div className="stack stack--sm" style={{ marginBottom: 12 }}>
              <ApiNotice loading={chats.loading} error={chats.error} reload={chats.reload} what="chats" />
              <ApiNotice loading={media.loading} error={media.error} reload={media.reload} what="vault media" />
              <ApiNotice loading={posts.loading} error={posts.error} reload={posts.reload} what="posts" />
            </div>

            <CheckRow
              state={chatRows.length > 0 ? 'done' : 'todo'}
              title={`Chats read: ${chatRows.length}`}
              body={
                chatRows.length > 0
                  ? `${waiting} unread messages from fans.`
                  : 'Fanvue returned no chats for this account.'
              }
              action={
                <Btn size="sm" variant="line" onClick={() => go('inbox')}>
                  Inbox <ArrowUpRight size={12} />
                </Btn>
              }
            />
            <CheckRow
              state={untagged === 0 && mediaRows.length > 0 ? 'done' : 'warn'}
              title={`Media without tags: ${untagged}`}
              body="Tags decide what the AI can send. Untagged media stays invisible to it."
              action={
                <Btn size="sm" variant="line" onClick={() => go('vault')}>
                  Vault <ArrowUpRight size={12} />
                </Btn>
              }
            />
            <CheckRow
              state={unpriced === 0 && mediaRows.length > 0 ? 'done' : 'warn'}
              title={`Media without a price: ${unpriced}`}
              body="An item with no price uses the tag price. Both empty means the AI cannot offer it."
            />
            <CheckRow
              state={unpricedPosts === 0 && postRows.length > 0 ? 'done' : 'warn'}
              title={`Posts without a price: ${unpricedPosts}`}
              body="A free post sells nothing. A paid post needs a price on Fanvue."
              action={
                <Btn size="sm" variant="line" onClick={() => go('posting')}>
                  Posting <ArrowUpRight size={12} />
                </Btn>
              }
            />
          </Panel>

          <Panel title="What the AI does now" hint="One sentence for each rule in force">
            <KV k="Auto reply" v={aiSummary(settings)} />
            <KV k="Quiet hours" v={`${settings.sleepFrom} to ${settings.sleepTo}${quiet ? ' · in quiet hours now' : ' · awake now'}`} />
            <KV k="Approval" v={settings.approval === 'off' ? 'No review' : settings.approval === 'vip' ? 'Top fans only' : 'Every reply'} />
            <KV k="Lowest price" v={`$${settings.ppvFloor}`} />
            <KV k="Fan budget" v={`${settings.fanDailyBudget} credits a day`} />
            <KV k="Language" v={LANGUAGE_NAME[settings.language] ?? settings.language} />
            <KV k="Reply speed" v={settings.replySpeed} />
            <KV k="Voice notes" v={settings.voiceNotes ? 'On, but voice cloning is not wired' : 'Off'} />
          </Panel>

          <Panel title="Switch board" hint="The same switches the commands change">
            <div className="stack">
              {SWITCHES.map((item) => (
                <div key={String(item.key)} className="row row--between" style={{ padding: '6px 0' }}>
                  <div style={{ maxWidth: '78%' }}>
                    <div style={{ fontSize: 13 }}>{item.label}</div>
                    <p className="hint" style={{ margin: 0 }}>
                      {item.hint}
                    </p>
                  </div>
                  <Switch
                    checked={Boolean(settings[item.key])}
                    onChange={(value) =>
                      update({ [item.key]: value } as Partial<AiSettings>, `${item.label} ${value ? 'on' : 'off'}`)
                    }
                  />
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Key" hint="Bring your own model key">
            <Field
              label="Provider"
              hint="Model providers are not connected yet, so no key is stored or sent."
            >
              <div className="row">
                <input
                  className="input"
                  placeholder="No key saved in this page"
                  readOnly
                  aria-label="Provider"
                />
                <Btn size="sm" variant="line" onClick={() => go('settings')}>
                  Settings
                </Btn>
              </div>
            </Field>
          </Panel>
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset every AI switch?"
        hint="This clears the log and puts back the defaults."
        footer={
          <>
            <Btn onClick={() => setResetOpen(false)}>Keep my settings</Btn>
            <Btn
              variant="primary"
              onClick={() => {
                reset()
                setMessages([{ id: nextId.current++, who: 'ai', text: OPENING }])
                setResetOpen(false)
              }}
            >
              Reset
            </Btn>
          </>
        }
      >
        <p className="hint" style={{ color: 'var(--text-dim)' }}>
          Nothing on Fanvue changes. Only the switches in this console go back to their defaults.
        </p>
      </Modal>
    </div>
  )
}
