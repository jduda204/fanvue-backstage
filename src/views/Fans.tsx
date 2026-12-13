/* Fans: every row is a chat on the connected Fanvue account. No figures are
   added here that Fanvue did not return. */

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, MessageSquare, RefreshCw, Search } from 'lucide-react'
import {
  Avatar,
  Badge,
  Btn,
  Drawer,
  Empty,
  Field,
  KV,
  PageHead,
  Panel,
  Seg,
  Stat,
  Switch,
  Tabs,
} from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { needsApproval, useAiSettings } from '../autopilot'
import { LEVELS, membershipOf, useMemberships, type Membership } from '../membership'
import { dayLabel, timeAgo, useLive, type ChatList, type ChatSummary } from '../live'
import { go } from '../nav'
import { tierOf } from './Rankd'

type TabKey = 'all' | 'unread' | 'online' | 'top'
type SortKey = 'seen' | 'unread'

const nameOf = (chat: ChatSummary) => chat.user.displayName || chat.user.nickname || chat.user.handle
const dash = '—'

/* The plan Fanvue returned for this fan, and the reply level it allows. */
function PlanCell({ plan }: { plan: Membership }) {
  return (
    <div className="row row--wrap" style={{ gap: 6 }}>
      <Badge tone={plan.paid ? 'gilt' : 'quiet'}>{plan.type}</Badge>
      {plan.level !== plan.type ? <span className="table__sub">{plan.level}</span> : null}
    </div>
  )
}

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
  const [steer, setSteer] = useState('')

  const ai = useAiSettings()
  const chats = useLive<ChatList>('/api/chats?size=50')
  const list = useMemo(() => chats.data?.data ?? [], [chats.data])
  const plans = useMemberships(list.map((chat) => chat.user.uuid))
  const planFor = (uuid: string) => membershipOf(uuid, plans.byUuid, plans.statuses)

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
  const selectedPlan = selected ? planFor(selected.user.uuid) : null

  /* The steering text comes from this chat's saved note, when one exists. */
  useEffect(() => {
    setSteer(openUuid ? (ai.chat(openUuid).steer ?? '') : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openUuid])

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
        {plans.error ? (
          <ApiNotice error={plans.error} reload={plans.reload} what="plans" />
        ) : null}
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
              <th>Plan on Fanvue</th>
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
                      <div className="row" style={{ gap: 6 }}>
                        <div className="table__name">{nameOf(chat)}</div>
                        <Badge
                          tone={tierOf(chat) === 'Elite' || tierOf(chat) === 'Diamond' ? 'gilt' : 'quiet'}
                        >
                          {tierOf(chat)}
                        </Badge>
                      </div>
                      <div className="table__sub">@{chat.user.handle}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <PlanCell plan={planFor(chat.user.uuid)} />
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
          <span>
            {plans.loading
              ? 'Reading plans from Fanvue'
              : plans.error
                ? 'Plans did not load'
                : plans.partial
                  ? 'Plans: first 200 subscribers'
                  : 'Plans read from Fanvue'}
          </span>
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

      <div style={{ marginTop: 16 }}>
        <Panel
          title="How the plan sets the reply"
          hint="The plan comes from Fanvue. The reply level is this console's own rule."
        >
          <div className="stack stack--sm">
            {LEVELS.map((row) => (
              <div key={row.level} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                <Badge tone={row.level === 'Full' ? 'gilt' : 'quiet'}>{row.level}</Badge>
                <div>
                  <div style={{ fontSize: 13 }}>{row.plan}</div>
                  <div className="hint" style={{ margin: 0 }}>{row.reply}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            A fan with no plan is not in the subscriber list Fanvue returned. The AI gives that fan a
            short free answer.
          </p>
        </Panel>
      </div>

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
                  <Badge
                    tone={tierOf(selected) === 'Elite' || tierOf(selected) === 'Diamond' ? 'gilt' : 'quiet'}
                  >
                    {tierOf(selected)}
                  </Badge>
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

            <Panel
              title="What Fanvue returns"
              hint="These facts come from the chat Fanvue returned for this account."
            >
              <div className="panel panel--plain" style={{ padding: '2px 14px' }}>
                <KV k="Account" v={nameOf(selected)} />
                <KV k="Handle" v={`@${selected.user.handle}`} />
                <KV k="User ID" v={selected.user.uuid} />
                <KV k="Rankd tier" v={tierOf(selected)} />
                <KV k="Plan on Fanvue" v={selectedPlan ? selectedPlan.type : dash} />
                <KV k="Plan details" v={selectedPlan?.detail ?? dash} />
                <KV k="AI reply level" v={selectedPlan ? selectedPlan.level : dash} />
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
              <p className="hint" style={{ marginTop: 10 }}>
                The plan sets the AI reply level for this fan. {selectedPlan?.why}
              </p>
              <p className="hint" style={{ marginTop: 6 }}>
                Spend, stage and notes are not shown, because Fanvue does not give them to this app.
              </p>
            </Panel>

            <Panel title="AI notes for this fan" hint="Saved in this browser for this chat only.">
              <Field label="Steering" hint="Short, concrete words work best. Sending is not wired yet.">
                <textarea
                  className="textarea"
                  value={steer}
                  onChange={(e) => setSteer(e.target.value)}
                  placeholder="For example: short answers, no pet names."
                />
              </Field>
              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                <Btn
                  size="sm"
                  onClick={() =>
                    ai.setChat(
                      selected.user.uuid,
                      { steer: steer.trim() },
                      `Steering text saved for @${selected.user.handle}.`,
                    )
                  }
                >
                  Save note
                </Btn>
                <span className="meta">The AI does not write yet.</span>
              </div>
              <hr className="rule" />
              <div className="row row--between" style={{ padding: '5px 0' }}>
                <span style={{ fontSize: 13 }}>Auto reply</span>
                <Switch
                  checked={ai.chat(selected.user.uuid).auto ?? true}
                  onChange={(v) =>
                    ai.setChat(
                      selected.user.uuid,
                      { auto: v },
                      `Auto reply for @${selected.user.handle}: ${v ? 'on' : 'off'}.`,
                    )
                  }
                />
              </div>
              <div className="row row--between" style={{ padding: '5px 0' }}>
                <span style={{ fontSize: 13 }}>Approve replies first</span>
                <Switch
                  checked={needsApproval(ai.settings, ai.chat(selected.user.uuid), selected.user.isTopSpender)}
                  onChange={(v) =>
                    ai.setChat(
                      selected.user.uuid,
                      { approval: v },
                      `Approval for @${selected.user.handle}: ${v ? 'on' : 'off'}.`,
                    )
                  }
                />
              </div>
              <div className="row row--between" style={{ padding: '5px 0' }}>
                <span style={{ fontSize: 13 }}>In-chat PPV</span>
                <Switch
                  checked={ai.chat(selected.user.uuid).ppv ?? true}
                  onChange={(v) =>
                    ai.setChat(
                      selected.user.uuid,
                      { ppv: v },
                      `In-chat PPV for @${selected.user.handle}: ${v ? 'on' : 'off'}.`,
                    )
                  }
                />
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                {ai.settings.approval === 'all'
                  ? 'Every reply waits for you, unless you switch it off for this chat.'
                  : ai.settings.approval === 'vip'
                    ? 'Replies to top fans wait for you.'
                    : 'Replies go out without a review.'}
              </p>
            </Panel>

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

          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
