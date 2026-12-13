/* Fans: every row is a chat on the connected Fanvue account. No figures are
   added here that Fanvue did not return. */

import { useMemo, useState } from 'react'
import { ArrowUpRight, MessageSquare, RefreshCw, Search } from 'lucide-react'
import {
  Avatar,
  Badge,
  Btn,
  Drawer,
  Empty,
  KV,
  PageHead,
  Panel,
  Seg,
  Stat,
  Tabs,
} from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { dayLabel, timeAgo, useLive, type ChatList, type ChatSummary } from '../live'
import { go } from '../nav'

type TabKey = 'all' | 'unread' | 'online' | 'top'
type SortKey = 'seen' | 'unread'

const nameOf = (chat: ChatSummary) => chat.user.displayName || chat.user.nickname || chat.user.handle
const dash = '—'

const snippetOf = (chat: ChatSummary) => {
  const last = chat.lastMessage
  if (!last) return 'No message yet'
  if (last.text) return last.text
  if (last.hasMedia) return `Sent ${last.mediaType ?? 'media'}`
  return last.type || 'No text'
}

export default function Fans() {
  const [tab, setTab] = useState<TabKey>('all')
  const [sort, setSort] = useState<SortKey>('seen')
  const [query, setQuery] = useState('')
  const [openUuid, setOpenUuid] = useState<string | null>(null)

  const chats = useLive<ChatList>('/api/chats?size=50')
  const list = useMemo(() => chats.data?.data ?? [], [chats.data])

  const unread = list.reduce((n, chat) => n + chat.unreadMessagesCount, 0)
  const online = list.filter((chat) => chat.online).length
  const topSpenders = list.filter((chat) => chat.user.isTopSpender).length

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return list
      .filter((chat) => {
        if (tab === 'unread' && chat.unreadMessagesCount < 1) return false
        if (tab === 'online' && !chat.online) return false
        if (tab === 'top' && !chat.user.isTopSpender) return false
        if (!needle) return true
        return (
          nameOf(chat).toLowerCase().includes(needle) ||
          chat.user.handle.toLowerCase().includes(needle) ||
          snippetOf(chat).toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => {
        if (sort === 'unread') return b.unreadMessagesCount - a.unreadMessagesCount
        return new Date(b.lastSeenAt ?? 0).getTime() - new Date(a.lastSeenAt ?? 0).getTime()
      })
  }, [list, tab, sort, query])

  const selected = list.find((chat) => chat.user.uuid === openUuid) ?? null

  const open = (chat: ChatSummary) => setOpenUuid(chat.user.uuid)

  /* The fans that ask for a person first: unread chats, then fans online. */
  const attention = useMemo(
    () =>
      [...list]
        .filter((chat) => chat.unreadMessagesCount > 0 || chat.online)
        .sort((a, b) => b.unreadMessagesCount - a.unreadMessagesCount)
        .slice(0, 4),
    [list],
  )

  return (
    <div className="page">
      <PageHead
        title="Fans"
        lede={
          chats.data
            ? `${list.length} fans from the connected Fanvue account. ${unread} unread message${
                unread === 1 ? '' : 's'
              }, ${online} online now.`
            : 'Fans come from the chats on the Fanvue account that is connected.'
        }
        actions={
          <Btn variant="line" icon={<RefreshCw size={14} />} onClick={chats.reload} disabled={chats.loading}>
            {chats.loading ? 'Reading Fanvue' : 'Refresh from Fanvue'}
          </Btn>
        }
      />

      <div className="stack" style={{ marginBottom: 16 }}>
        <ApiNotice loading={chats.loading} error={chats.error} reload={chats.reload} what="fans" />
      </div>

      <Panel>
        <div className="statgrid">
          <Stat
            label="Fans with a chat"
            value={String(list.length)}
            note="One row for each Fanvue conversation."
          />
          <Stat label="Unread messages" value={String(unread)} note="Counted by Fanvue." />
          <Stat label="Online now" value={String(online)} note="Presence from Fanvue." />
          <Stat label="Top spenders" value={String(topSpenders)} note="The flag Fanvue sets on a fan." />
        </div>
      </Panel>

      <div
        className="row row--between row--wrap"
        style={{ margin: '18px 0 12px', gap: 10 }}
      >
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'all' as const, label: 'All', count: list.length },
            { value: 'unread' as const, label: 'Unread', count: list.filter((c) => c.unreadMessagesCount > 0).length },
            { value: 'online' as const, label: 'Online', count: online },
            { value: 'top' as const, label: 'Top spenders', count: topSpenders },
          ]}
        />
        <div className="row" style={{ gap: 8 }}>
          <div className="search">
            <Search size={14} />
            <input
              className="input input--sm"
              placeholder="Name, handle or message"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search fans"
            />
          </div>
          <Seg
            value={sort}
            onChange={setSort}
            options={[
              { value: 'seen' as const, label: 'Last seen' },
              { value: 'unread' as const, label: 'Unread' },
            ]}
          />
        </div>
      </div>

      <Panel flush>
        <table className="table">
          <thead>
            <tr>
              <th>Fan</th>
              <th className="num">Unread</th>
              <th>Latest message</th>
              <th>Last seen</th>
              <th>Lists</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((chat) => (
              <tr
                key={chat.user.uuid}
                onClick={() => open(chat)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    open(chat)
                  }
                }}
                tabIndex={0}
                style={{ cursor: 'pointer' }}
              >
                <td>
                  <div className="table__cell">
                    <Avatar name={nameOf(chat)} size="sm" />
                    <div style={{ minWidth: 0 }}>
                      <div className="table__name">{nameOf(chat)}</div>
                      <div className="table__sub">@{chat.user.handle}</div>
                    </div>
                  </div>
                </td>
                <td className="num">{chat.unreadMessagesCount > 0 ? chat.unreadMessagesCount : dash}</td>
                <td>
                  <div className="table__sub" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {snippetOf(chat)}
                  </div>
                </td>
                <td>
                  <span className="table__sub">
                    <span className="row" style={{ gap: 6 }}>
                      {chat.online ? (
                        <>
                          <i className="dot dot--live" />
                          <span style={{ color: 'var(--jade)' }}>Online now</span>
                        </>
                      ) : (
                        <>
                          <i className="dot" />
                          <span>{chat.lastSeenAt ? `Seen ${timeAgo(chat.lastSeenAt)}` : 'Offline'}</span>
                        </>
                      )}
                    </span>
                  </span>
                </td>
                <td>
                  <span className="table__sub">
                    {chat.customLists?.length ? chat.customLists.map((l) => l.name).join(', ') : dash}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {chats.error ? null : rows.length === 0 ? (
          <Empty
            title={list.length === 0 ? 'No fans yet' : 'No fan in this view'}
            body={
              list.length === 0
                ? 'Fanvue returned no conversations for this account.'
                : 'Change the filter, or clear the search.'
            }
          />
        ) : null}
        <div className="panel__foot">
          <span>
            {rows.length} of {list.length} fans
          </span>
          <span className="spacer" />
          <span>{chats.loading ? 'Reading Fanvue' : 'Read from Fanvue'}</span>
        </div>
      </Panel>

      {attention.length > 0 ? (
        <div style={{ marginTop: 16 }}>
        <Panel
          title="Look at these first"
          hint="Unread or online, straight from Fanvue."
        >
          <div className="feed" style={{ margin: '-16px' }}>
            {attention.map((chat) => (
              <button key={chat.user.uuid} className="feeditem" onClick={() => open(chat)}>
                <Avatar name={nameOf(chat)} size="sm" />
                <div className="feeditem__body">
                  <div className="feeditem__line">
                    <b>{nameOf(chat)}</b>
                    <span className="meta">@{chat.user.handle}</span>
                  </div>
                  <div className="table__sub" style={{ whiteSpace: 'normal' }}>
                    {chat.unreadMessagesCount > 0
                      ? `${chat.unreadMessagesCount} unread message${chat.unreadMessagesCount === 1 ? '' : 's'}.`
                      : 'No unread message.'}{' '}
                    {chat.online ? 'Online now.' : chat.lastSeenAt ? `Seen ${timeAgo(chat.lastSeenAt)}.` : 'Offline.'}
                  </div>
                </div>
                <ArrowUpRight size={14} style={{ color: 'var(--text-faint)', marginTop: 4 }} />
              </button>
            ))}
          </div>
        </Panel>
        </div>
      ) : null}

      <Drawer
        open={!!selected}
        onClose={() => setOpenUuid(null)}
        title={selected ? nameOf(selected) : ''}
        footer={
          <>
            <Btn
              variant="primary"
              icon={<MessageSquare size={14} />}
              onClick={() => {
                setOpenUuid(null)
                go('inbox')
              }}
              style={{ flex: 1 }}
            >
              Open chat
            </Btn>
            <Btn variant="line" onClick={() => setOpenUuid(null)}>
              Close
            </Btn>
          </>
        }
      >
        {selected ? (
          <div className="stack">
            <div className="row" style={{ gap: 11 }}>
              <Avatar name={nameOf(selected)} size="lg" />
              <div>
                <div className="row" style={{ gap: 7 }}>
                  <span className="section-title">@{selected.user.handle}</span>
                  {selected.online ? <Badge tone="live">Online now</Badge> : <Badge tone="quiet">Offline</Badge>}
                  {selected.user.isTopSpender ? <Badge tone="gilt">Top spender</Badge> : null}
                  {selected.isMuted ? <Badge tone="quiet">Muted</Badge> : null}
                </div>
                <div className="meta">
                  {selected.online
                    ? 'Talking now'
                    : selected.lastSeenAt
                      ? `Seen ${timeAgo(selected.lastSeenAt)}`
                      : 'No last seen time'}
                </div>
              </div>
            </div>

            <div className="panel panel--plain" style={{ padding: '2px 14px' }}>
              <KV k="Account" v={nameOf(selected)} />
              <KV k="Handle" v={`@${selected.user.handle}`} />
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

            <div className="stack stack--sm">
              <span className="label">Latest message</span>
              <p className="hint" style={{ margin: 0 }}>
                {snippetOf(selected)}
              </p>
              <span className="meta">
                {selected.lastMessageAt ? timeAgo(selected.lastMessageAt) : dash}
                {selected.lastMessage?.senderRole ? ` · from the ${selected.lastMessage.senderRole}` : ''}
              </span>
            </div>

            <p className="hint">
              These facts come from the chat Fanvue returned for this account. Spend, stage and notes are not
              shown, because Fanvue does not give them to this app.
            </p>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
