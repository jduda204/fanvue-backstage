import { useEffect, useMemo, useState } from 'react'
import { RefreshCw, Search, Sparkles, Wand2 } from 'lucide-react'
import { Avatar, Badge, Btn, Empty, KV, PageHead, Panel, Switch } from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { needsApproval, useAiSettings, type ChatAi } from '../autopilot'
import { membershipOf, useMemberships } from '../membership'
import { clockTime, dayLabel, timeAgo, useLive, type ChatList, type ChatMessage, type ChatSummary, type MessageList } from '../live'
import { go } from '../nav'
import { useFanvueAuth } from '../auth'
import { requestDraft, useDrafts } from '../drafts'
import { DraftCard } from '../components/DraftCard'

const nameOf = (chat: ChatSummary) => chat.user.displayName || chat.user.nickname || chat.user.handle
const dash = '—'

/* The personality picked for a chat. Fanvue has no route for this, so it is
   kept in this browser with the other AI switches. */
const PERSONA_KEY = 'backstage.inbox.persona'
const PERSONAS = ['Gen 2', 'Gen 2 Pro', 'Gen 3 Ultra']

function readPersonas(): Record<string, string> {
  try {
    const text = localStorage.getItem(PERSONA_KEY)
    return text ? (JSON.parse(text) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function messageText(message: ChatMessage) {
  if (message.text) return message.text
  if (message.gif) return 'GIF'
  return 'Attachment. Open it on Fanvue.'
}

export default function Inbox() {
  const [activeUuid, setActiveUuid] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [query, setQuery] = useState('')
  const [showCreators, setShowCreators] = useState(false)
  const [steer, setSteer] = useState('')
  const [personas, setPersonas] = useState<Record<string, string>>(readPersonas)
  const { settings: ai, setChat, chat: chatAi } = useAiSettings()
  const { state: fanvue } = useFanvueAuth()
  const drafts = useDrafts(fanvue?.profile?.handle)
  /* the chat a draft is being written for, and the last failure by chat */
  const [drafting, setDrafting] = useState<string | null>(null)
  const [failed, setFailed] = useState<{ chatUuid: string; message: string } | null>(null)

  const chats = useLive<ChatList>('/api/chats?size=50')
  const list = useMemo(() => chats.data?.data ?? [], [chats.data])
  const plans = useMemberships(list.map((chat) => chat.user.uuid))
  const hiddenCreators = list.filter((chat) => chat.isCreator).length

  /* The chats that match the search, before the All or Unread tab. */
  const matching = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return list.filter((chat) => {
      if (!showCreators && chat.isCreator) return false
      if (!needle) return true
      return nameOf(chat).toLowerCase().includes(needle) || chat.user.handle.toLowerCase().includes(needle)
    })
  }, [list, query, showCreators])
  const matchingUnread = useMemo(() => matching.filter((chat) => chat.unreadMessagesCount > 0), [matching])
  const shown = filter === 'unread' ? matchingUnread : matching

  const selected = shown.find((chat) => chat.user.uuid === activeUuid) ?? shown[0] ?? null
  const unreadTotal = list.reduce((n, chat) => n + chat.unreadMessagesCount, 0)

  const aiForChat: ChatAi = selected ? chatAi(selected.user.uuid) : {}
  const plan = selected ? membershipOf(selected.user.uuid, plans.byUuid, plans.statuses) : null

  /* The steering line belongs to the chat on screen, not to the last one. */
  useEffect(() => {
    setSteer(selected ? chatAi(selected.user.uuid).steer ?? '' : '')
  }, [selected?.user.uuid])

  const pickPersona = (chatUuid: string, value: string) => {
    const next = { ...personas, [chatUuid]: value }
    setPersonas(next)
    try {
      localStorage.setItem(PERSONA_KEY, JSON.stringify(next))
    } catch {
      /* the choice still holds for this window */
    }
  }

  const approvalOn = selected ? needsApproval(ai, aiForChat, selected.user.isTopSpender) : false

  const draft = selected ? drafts.find((d) => d.chatUuid === selected.user.uuid) : undefined

  const writeDraft = async () => {
    if (!selected) return
    const chatUuid = selected.user.uuid
    setDrafting(chatUuid)
    setFailed(null)
    try {
      await requestDraft({
        chatUuid,
        fanName: nameOf(selected),
        fanHandle: selected.user.handle,
        topSpender: selected.user.isTopSpender,
        plan,
        chat: aiForChat,
        ai,
      })
    } catch (error) {
      setFailed({ chatUuid, message: error instanceof Error ? error.message : String(error) })
    } finally {
      setDrafting(null)
    }
  }

  /* One reason at a time: the first one that stops a draft. */
  const pauseReason = !selected
    ? null
    : selected.isCreator
      ? 'Creator account. The AI does not draft for another creator.'
      : !ai.enabled
        ? 'Auto reply is off. No chat gets a draft until you switch it on.'
        : aiForChat.auto === false
          ? 'Auto reply is off for this fan alone.'
          : null

  const messages = useLive<MessageList>(
    selected ? `/api/chats/${encodeURIComponent(selected.user.uuid)}/messages?limit=50&markAsRead=false` : null,
  )
  /* Fanvue sends the newest message first. The stream reads top to bottom. */
  const stream = useMemo(() => [...(messages.data?.data ?? [])].reverse(), [messages.data])

  const refresh = () => {
    chats.reload()
    messages.reload()
  }

  return (
    <div className="page">
      <PageHead
        title="Inbox"
        lede={
          chats.data
            ? `${list.length} chats from Fanvue. ${unreadTotal} unread message${unreadTotal === 1 ? '' : 's'}.`
            : 'Chats come straight from Fanvue when the account is connected.'
        }
        actions={
          <Btn variant="line" icon={<RefreshCw size={14} />} onClick={refresh}>
            Refresh
          </Btn>
        }
      />

      <div className="stack" style={{ marginBottom: 16 }}>
        <ApiNotice loading={chats.loading} error={chats.error} reload={chats.reload} what="chats" />
      </div>

      <div className="inbox">
        <div className="inbox__col inbox__col--list">
          <div className="inbox__head">
            <div className="search" style={{ minWidth: 0, flex: 1 }}>
              <Search size={13} />
              <input
                className="input input--sm"
                placeholder="Search chats"
                aria-label="Search chats"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="row" style={{ padding: '8px 10px', borderBottom: '1px solid var(--line-soft)', gap: 4 }}>
            {(
              [
                ['all', `All ${matching.length}`],
                ['unread', `Unread ${matchingUnread.length}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                className={`tab${filter === key ? ' is-active' : ''}`}
                onClick={() => setFilter(key)}
                style={{ height: 25, fontSize: 12 }}
              >
                {label}
              </button>
            ))}
            <span className="spacer" />
            <Switch
              checked={showCreators}
              onChange={setShowCreators}
              label={
                <span className="meta" style={{ fontSize: 11.5 }}>
                  Creators{hiddenCreators ? ` (${hiddenCreators} hidden)` : ''}
                </span>
              }
            />
          </div>

          <div className="threadlist">
            {chats.error ? null : shown.length === 0 ? (
              <div style={{ padding: 14 }}>
                <Empty
                  title={list.length === 0 ? 'No chats yet' : 'No chat matches'}
                  body={list.length === 0 ? 'Fanvue returned no conversations for this account.' : 'Clear the search or pick another filter.'}
                />
              </div>
            ) : (
              shown.map((chat) => {
                const last = chat.lastMessage
                const snippet = last?.text || (last?.hasMedia ? `Sent ${last.mediaType ?? 'media'}` : last?.type ?? 'No message yet')
                return (
                  <button
                    key={chat.user.uuid}
                    className={`thread${selected && chat.user.uuid === selected.user.uuid ? ' is-active' : ''}`}
                    onClick={() => setActiveUuid(chat.user.uuid)}
                  >
                    <Avatar name={nameOf(chat)} />
                    <div className="thread__body">
                      <div className="thread__top">
                        <span className="thread__name">{nameOf(chat)}</span>
                        <span className="thread__time">{clockTime(chat.lastMessageAt ?? last?.sentAt)}</span>
                      </div>
                      <div className="thread__snippet">{snippet}</div>
                      <div className="row" style={{ marginTop: 5, gap: 5 }}>
                        {chat.unreadMessagesCount > 0 ? <Badge tone="live">{chat.unreadMessagesCount} unread</Badge> : null}
                        {chat.isMuted ? <Badge tone="quiet">Muted</Badge> : null}
                        {chat.isCreator ? <Badge tone="quiet">Creator</Badge> : null}
                        {chat.online ? (
                          <Badge tone="jade">Online now</Badge>
                        ) : (
                          <span className="meta" style={{ fontSize: 11 }}>
                            {chat.lastSeenAt ? `Seen ${timeAgo(chat.lastSeenAt)}` : 'Offline'}
                          </span>
                        )}
                        <span className="meta" style={{ fontSize: 11 }}>
                          @{chat.user.handle}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="panel__foot">
            <span className="live-tag">
              <i />
              {chats.loading ? 'Reading Fanvue' : 'Live from Fanvue'}
            </span>
            <span className="spacer" />
            <span>{unreadTotal} unread</span>
          </div>
        </div>

        <div className="inbox__col" style={{ minHeight: 620 }}>
          {selected ? (
            <>
              <div className="inbox__head">
                <Avatar name={nameOf(selected)} />
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{nameOf(selected)}</span>
                    <Badge tone={selected.online ? 'jade' : 'quiet'}>
                      {selected.online
                        ? 'Online now'
                        : selected.lastSeenAt
                          ? `Seen ${timeAgo(selected.lastSeenAt)}`
                          : 'Offline'}
                    </Badge>
                    {plan ? <Badge tone={plan.paid ? 'gilt' : 'quiet'}>{plan.type}</Badge> : null}
                  </div>
                  <div className="meta" style={{ fontSize: 11.5 }}>
                    @{selected.user.handle} · {selected.unreadMessagesCount} unread
                  </div>
                </div>
                <div className="spacer" />
                <span className="meta" style={{ fontSize: 11.5 }}>
                  {selected.lastMessageAt ? timeAgo(selected.lastMessageAt) : dash}
                </span>
              </div>

              {pauseReason ? (
                <div className="alert" style={{ margin: '10px 12px 0' }}>
                  <Sparkles size={14} />
                  <div>{pauseReason}</div>
                </div>
              ) : null}

              <div className="panel panel--plain" style={{ margin: '10px 12px 0', padding: '10px 12px' }}>
                <div className="row row--between" style={{ gap: 10, flexWrap: 'wrap' }}>
                  <div className="row row--wrap" style={{ gap: 14 }}>
                    <Switch
                      checked={aiForChat.auto ?? true}
                      onChange={(v) =>
                        setChat(
                          selected.user.uuid,
                          { auto: v },
                          `Auto reply ${v ? 'on' : 'off'} for @${selected.user.handle}.`,
                        )
                      }
                      label={<span style={{ fontSize: 12 }}>Auto reply</span>}
                    />
                    <Switch
                      checked={approvalOn}
                      onChange={(v) =>
                        setChat(
                          selected.user.uuid,
                          { approval: v },
                          `Approval ${v ? 'on' : 'off'} for @${selected.user.handle}.`,
                        )
                      }
                      label={<span style={{ fontSize: 12 }}>Approval</span>}
                    />
                    <Switch
                      checked={aiForChat.ppv ?? true}
                      onChange={(v) =>
                        setChat(
                          selected.user.uuid,
                          { ppv: v },
                          `In-chat PPV ${v ? 'on' : 'off'} for @${selected.user.handle}.`,
                        )
                      }
                      label={<span style={{ fontSize: 12 }}>PPV</span>}
                    />
                    <Switch
                      checked={aiForChat.voice ?? ai.voiceNotes}
                      onChange={(v) =>
                        setChat(
                          selected.user.uuid,
                          { voice: v },
                          `Voice notes ${v ? 'on' : 'off'} for @${selected.user.handle}.`,
                        )
                      }
                      label={<span style={{ fontSize: 12 }}>Voice</span>}
                    />
                  </div>
                  <select
                    className="select"
                    style={{ width: 148 }}
                    value={personas[selected.user.uuid] ?? PERSONAS[0]}
                    onChange={(e) => pickPersona(selected.user.uuid, e.target.value)}
                    aria-label="Personality for this fan"
                  >
                    {PERSONAS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="row" style={{ marginTop: 8, gap: 8 }}>
                  <input
                    className="input input--sm"
                    maxLength={140}
                    placeholder="Steer this chat, for example: keep it short, she is at work"
                    value={steer}
                    onChange={(e) => setSteer(e.target.value)}
                    aria-label="Steer this chat"
                  />
                  <Btn
                    size="sm"
                    variant="line"
                    disabled={steer.trim() === (aiForChat.steer ?? '')}
                    onClick={() =>
                      setChat(
                        selected.user.uuid,
                        { steer: steer.trim() },
                        `Steering saved for @${selected.user.handle}.`,
                      )
                    }
                  >
                    Save
                  </Btn>
                </div>
                <p className="hint" style={{ marginTop: 8 }}>
                  Plan: <b>{plan?.type ?? 'not read yet'}</b>
                  {plan?.detail ? ` — ${plan.detail}` : ''} Reply level:{' '}
                  <b>{plan?.level ?? 'not read yet'}</b>. {plan?.why ?? ''}
                </p>
                <p className="hint" style={{ marginTop: 6 }}>
                  {steer.trim() ? `Steering: ${steer.trim()}` : 'No steering for this fan.'} These switches are
                  saved in this browser. A draft waits for you; nothing is sent unless you press Send.
                </p>
              </div>

              <div className="stack" style={{ margin: 12, marginBottom: 0 }}>
                <ApiNotice loading={messages.loading} error={messages.error} reload={messages.reload} what="messages" />
              </div>

              <div className="stream">
                {messages.error ? null : stream.length === 0 && !messages.loading ? (
                  <Empty title="No messages" body="Fanvue has no message history with this fan." />
                ) : (
                  stream.map((message) => {
                    const fromFan = message.sender.uuid === selected.user.uuid
                    const automated = message.type.startsWith('AUTOMATED_')
                    return (
                      <div className={`msg msg--${fromFan ? 'fan' : 'ai'}`} key={message.uuid}>
                        {messageText(message)}
                        <div className="msg__meta">
                          <span className="num">{clockTime(message.sentAt)}</span>
                          {automated ? (
                            <>
                              <span>·</span>
                              <span>automated</span>
                            </>
                          ) : null}
                          {message.type === 'BROADCAST' ? (
                            <>
                              <span>·</span>
                              <span>mass message</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              <div style={{ borderTop: '1px solid var(--line-soft)', padding: '10px 12px 12px' }}>
                {draft ? <DraftCard key={draft.id} draft={draft} /> : null}
                <div className="row row--wrap" style={{ gap: 8, marginTop: draft ? 10 : 0 }}>
                  <Btn
                    size="sm"
                    variant={draft ? 'line' : 'primary'}
                    icon={<Wand2 size={12} />}
                    onClick={writeDraft}
                    disabled={drafting !== null || Boolean(pauseReason) || plans.loading}
                  >
                    {drafting === selected.user.uuid ? 'Writing…' : draft ? 'Draft again' : 'AI draft'}
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => go('settings')}>
                    AI settings
                  </Btn>
                </div>
                {failed?.chatUuid === selected.user.uuid ? (
                  <div className="alert" role="alert" style={{ marginTop: 8 }}>
                    <div>{failed.message}</div>
                  </div>
                ) : null}
                <p className="hint" style={{ marginTop: 8 }}>
                  Approving copies the text. Paste and send it on Fanvue: this app cannot write into a chat.
                </p>
              </div>
            </>
          ) : (
            <div style={{ padding: 16 }}>
              <Empty
                title={chats.loading ? 'Loading chats' : 'Pick a chat'}
                body={chats.loading ? 'Reading the Fanvue inbox.' : 'Choose a conversation on the left.'}
              />
            </div>
          )}
        </div>

        <div className="inbox__col inbox__col--aside">
          <div className="inbox__head">
            <span className="label">This fan</span>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {selected ? (
              <div className="panel__body">
                <div className="row" style={{ gap: 10 }}>
                  <Avatar name={nameOf(selected)} size="lg" />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{nameOf(selected)}</div>
                    <div className="meta">@{selected.user.handle}</div>
                  </div>
                </div>
                <div style={{ marginTop: 10 }}>
                  <KV k="Online" v={selected.online ? 'yes, online now' : 'no'} />
                  <KV k="Last seen" v={selected.lastSeenAt ? timeAgo(selected.lastSeenAt) : dash} />
                  <KV k="Unread" v={String(selected.unreadMessagesCount)} />
                  <KV k="Fan since" v={dayLabel(selected.createdAt) || dash} />
                  <KV k="Top spender" v={selected.user.isTopSpender ? 'yes' : 'no'} />
                  <KV
                    k="Lists"
                    v={selected.customLists?.length ? selected.customLists.map((l) => l.name).join(', ') : dash}
                  />
                </div>
              </div>
            ) : (
              <div className="panel__body">
                <Empty title="No fan selected" />
              </div>
            )}

            <hr className="rule" />
            <Panel title="Read only" flush>
              <div className="panel__body" style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                <p style={{ margin: 0 }}>
                  Chats and messages come from Fanvue with the <code className="mono">read:chat</code> scope. This build
                  does not send, take over or price anything. An AI draft sends this chat to the AI address you set.
                </p>
                <Btn size="sm" variant="ghost" onClick={() => go('yourai')} style={{ padding: 0, height: 22 }}>
                  Change the AI in one sentence
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => go('settings')} style={{ padding: 0, height: 22 }}>
                  See the connection
                </Btn>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  )
}
