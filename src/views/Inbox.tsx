import { useMemo, useState } from 'react'
import { RefreshCw, Search, Send, Wand2 } from 'lucide-react'
import { Avatar, Badge, Btn, Empty, KV, PageHead, Panel } from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { clockTime, dayLabel, timeAgo, useLive, type ChatList, type ChatMessage, type ChatSummary, type MessageList } from '../live'
import { go } from '../nav'

const nameOf = (chat: ChatSummary) => chat.user.displayName || chat.user.nickname || chat.user.handle
const dash = '—'

function messageText(message: ChatMessage) {
  if (message.text) return message.text
  if (message.gif) return 'GIF'
  return 'Attachment. Open it on Fanvue.'
}

export default function Inbox() {
  const [activeUuid, setActiveUuid] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [query, setQuery] = useState('')

  const chats = useLive<ChatList>('/api/chats?size=50')
  const list = useMemo(() => chats.data?.data ?? [], [chats.data])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return list.filter((chat) => {
      if (filter === 'unread' && chat.unreadMessagesCount < 1) return false
      if (!needle) return true
      return nameOf(chat).toLowerCase().includes(needle) || chat.user.handle.toLowerCase().includes(needle)
    })
  }, [list, filter, query])

  const selected = list.find((chat) => chat.user.uuid === activeUuid) ?? list[0] ?? null
  const unreadTotal = list.reduce((n, chat) => n + chat.unreadMessagesCount, 0)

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
                ['all', `All ${list.length}`],
                ['unread', `Unread ${list.filter((c) => c.unreadMessagesCount > 0).length}`],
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

              <div className="composer">
                <textarea className="textarea" placeholder="Read only in this build. Sending is not wired." disabled />
                <div className="stack" style={{ gap: 6 }}>
                  <Btn variant="primary" icon={<Send size={13} />} disabled>
                    Send
                  </Btn>
                  <Btn size="sm" variant="line" icon={<Wand2 size={12} />} disabled>
                    AI draft
                  </Btn>
                </div>
              </div>
              <p className="hint" style={{ padding: '0 12px 12px' }}>
                This screen reads chats. Sending a message from here is not wired, so a click cannot write into a real
                chat.
              </p>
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
                  does not send, take over or price anything.
                </p>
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
