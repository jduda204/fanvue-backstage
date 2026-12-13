import { useState } from 'react'
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  Check,
  Feather,
  FlaskConical,
  Image as ImageIcon,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Moon,
  Send,
  Settings as SettingsIcon,
  Store,
  Sun,
  Ticket,
  TrendingUp,
  Users,
  Inbox as InboxIcon,
} from 'lucide-react'
import { Avatar, Badge, Switch } from './components/ui'
import { useFanvueAuth } from './auth'
import { useTheme } from './theme'
import { clockTime, useLive, type ChatList, type PostList } from './live'
import { useRoute, go, type RouteKey } from './nav'

import Overview from './views/Overview'
import Inbox from './views/Inbox'
import Fans from './views/Fans'
import Posting from './views/Posting'
import Vault from './views/Vault'
import Storefront from './views/Storefront'
import Campaigns from './views/Campaigns'
import Sales from './views/Sales'
import Playground from './views/Playground'
import Persona from './views/Persona'
import Analytics from './views/Analytics'
import Settings from './views/Settings'
import Coverage from './views/Coverage'

type Item = { key: RouteKey; label: string; icon: typeof Store; count?: number }

const NAV: { group: string; items: Item[] }[] = [
  {
    group: 'Live',
    items: [
      { key: 'overview', label: 'Overview', icon: LayoutDashboard },
      { key: 'inbox', label: 'Inbox', icon: MessagesSquare },
      { key: 'fans', label: 'Fans', icon: Users },
    ],
  },
  {
    group: 'Publish',
    items: [
      { key: 'posting', label: 'Posting', icon: CalendarDays },
      { key: 'vault', label: 'Vault', icon: ImageIcon },
      { key: 'storefront', label: 'Storefront', icon: Store },
    ],
  },
  {
    group: 'Sell',
    items: [
      { key: 'campaigns', label: 'Campaigns', icon: Send },
      { key: 'sales', label: 'Offers', icon: Ticket },
      { key: 'playground', label: 'Playground', icon: FlaskConical },
    ],
  },
  { group: 'Character', items: [{ key: 'persona', label: 'Persona', icon: Feather }] },
  { group: 'Numbers', items: [{ key: 'analytics', label: 'Analytics', icon: TrendingUp }] },
  {
    group: 'Set up',
    items: [
      { key: 'settings', label: 'Settings', icon: SettingsIcon },
      { key: 'coverage', label: 'Coverage', icon: ListChecks },
    ],
  },
]

const VIEWS: Record<RouteKey, () => React.ReactElement> = {
  overview: Overview,
  inbox: Inbox,
  fans: Fans,
  posting: Posting,
  vault: Vault,
  storefront: Storefront,
  campaigns: Campaigns,
  sales: Sales,
  playground: Playground,
  persona: Persona,
  analytics: Analytics,
  settings: Settings,
  coverage: Coverage,
}

const LABELS: Record<RouteKey, string> = Object.fromEntries(
  NAV.flatMap((g) => g.items.map((i) => [i.key, i.label])),
) as Record<RouteKey, string>

/* Screens that read the connected Fanvue account. The other screens have no
   Fanvue source yet, so they say their figures are samples. */
const LIVE_ROUTES = new Set<RouteKey>(['inbox', 'fans', 'vault', 'storefront', 'settings'])

export default function App() {
  const [route] = useRoute()
  const [autopilot, setAutopilot] = useState(true)
  const { light, setTheme } = useTheme()
  const { state: fanvue, error: fanvueError } = useFanvueAuth()
  const View = VIEWS[route]

  /* The stage line shows live counts. It shows nothing it cannot see. */
  const chats = useLive<ChatList>('/api/chats?size=50')
  const posts = useLive<PostList>('/api/posts?size=50&includeUnpublished=true')
  const chatRows = chats.data?.data ?? []
  const chatCount = chatRows.length
  const unread = chatRows.reduce((n, c) => n + c.unreadMessagesCount, 0)
  const nextPost = (posts.data?.data ?? [])
    .filter((p) => p.publishAt && new Date(p.publishAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.publishAt as string).getTime() - new Date(b.publishAt as string).getTime())[0]

  /* The name on the connection is the one the app shows, in the rail and in
     the top bar. Nothing falls back to a sample creator. */
  const accountName = fanvue?.profile?.name ?? fanvue?.profile?.handle ?? 'Not connected'
  const accountHandle = fanvue?.profile?.handle ?? null

  /* The top bar button swaps the plain light and dark themes. The rest are in
     Settings → Appearance. */
  const flipTheme = () => setTheme(light ? 'noir' : 'ivory')

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail__brand">
          <span className="rail__mark">
            <Feather size={14} />
          </span>
          <div>
            <div className="rail__name">Backstage</div>
            <div className="rail__sub">Fanvue console</div>
          </div>
        </div>

        <nav className="rail__nav">
          {NAV.map((group) => (
            <div className="navgroup" key={group.group}>
              <div className="navgroup__label">{group.group}</div>
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.key}
                    className={`navlink${route === item.key ? ' is-active' : ''}`}
                    onClick={() => go(item.key)}
                    aria-current={route === item.key ? 'page' : undefined}
                  >
                    <Icon size={15} strokeWidth={1.9} />
                    {item.label}
                    {((item.key === 'inbox' ? chatCount : item.count) ?? 0) > 0 ? (
                      <span className="navlink__count">
                        {item.key === 'inbox' ? chatCount : item.count}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="rail__foot">
          <div className="row row--between" style={{ padding: '0 6px' }}>
            <span className="meta">Autopilot</span>
            <Switch checked={autopilot} onChange={setAutopilot} />
          </div>
          <div className="rail__creator">
            <Avatar name={accountName} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{accountName}</div>
              <div className="meta" style={{ fontSize: 11.5 }}>
                {accountHandle
                  ? `@${accountHandle}`
                  : fanvueError
                    ? 'API server off'
                    : 'Connect in Settings'}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="topbar__crumb">Fanvue studio</span>
          <span className="topbar__crumb">/</span>
          <span className="topbar__crumb" style={{ color: 'var(--text)' }}>
            {LABELS[route]}
          </span>
          <div className="topbar__right">
            {LIVE_ROUTES.has(route) ? (
              <Badge tone="jade">Live from Fanvue</Badge>
            ) : (
              <Badge tone="gilt">Sample figures</Badge>
            )}
            {autopilot ? (
              <Badge tone="live">Autopilot</Badge>
            ) : (
              <Badge tone="quiet">Manual</Badge>
            )}
            <button className="btn btn--ghost btn--icon" onClick={flipTheme} aria-label="Switch colour theme">
              {light ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <button className="btn btn--ghost btn--icon" aria-label="Notifications" onClick={() => go('inbox')}>
              <Bell size={15} />
            </button>
            <Avatar name={accountName} size="sm" />
          </div>
        </header>

        <div className="stage">
          <button className="stage__item" onClick={() => go('inbox')}>
            <span className="live-tag">
              <i />
              Fanvue
            </span>
            <b>{chats.error ? '—' : chatCount}</b> chats
          </button>
          <button className="stage__item" onClick={() => go('inbox')}>
            <InboxIcon size={13} />
            <b>{unread}</b> unread
          </button>
          <button className="stage__item" onClick={() => go('posting')}>
            <CalendarDays size={13} />
            {nextPost ? (
              <>
                next post <b>{clockTime(nextPost.publishAt)}</b>
              </>
            ) : (
              'no post scheduled'
            )}
          </button>
          <button className="stage__item" onClick={() => go('vault')}>
            <ImageIcon size={13} />
            vault
          </button>
          <button
            className="stage__item"
            onClick={() => go('settings')}
            style={{ marginLeft: 'auto', color: fanvue?.connected ? 'var(--jade)' : 'var(--gilt)' }}
          >
            {fanvue?.connected ? <Check size={13} /> : <AlertTriangle size={13} />}
            {fanvue?.connected ? (
              <>
                connected as <b>@{fanvue.profile?.handle ?? 'fanvue'}</b>
              </>
            ) : fanvueError ? (
              'Fanvue: API server off'
            ) : (
              'Fanvue not connected'
            )}
          </button>
        </div>

        <View />
      </div>
    </div>
  )
}
