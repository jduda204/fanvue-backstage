/* Storefront: the creator's paid Fanvue posts, read live.
   Nothing on this screen changes Fanvue. Payments happen in the fan's chat. */

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Heart,
  LayoutGrid,
  Link2,
  List,
  Lock,
  MessageSquare,
  RefreshCw,
} from 'lucide-react'
import {
  Badge,
  Btn,
  Drawer,
  Empty,
  KV,
  PageHead,
  Panel,
  Pills,
  Seg,
  Stat,
  Tabs,
} from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { art } from '../data'
import { useFanvueAuth } from '../auth'
import {
  dayLabel,
  usd,
  useLive,
  variantUrl,
  type MediaItem,
  type MediaList,
  type PostItem,
  type PostList,
} from '../live'
import { go } from '../nav'
import { useStoreUrl } from '../prefs'

type StyleId = 'locked' | 'full' | 'splash' | 'polaroid' | 'veil'

const styles: { id: StyleId; label: string; note: string }[] = [
  { id: 'locked', label: 'Locked', note: 'Blurred art, lock circle' },
  { id: 'full', label: 'Full bleed', note: 'Sharp cover, quiet label' },
  { id: 'splash', label: 'Splash', note: 'Diagonal crop' },
  { id: 'polaroid', label: 'Polaroid', note: 'Paper frame, small caption' },
  { id: 'veil', label: 'Veil', note: 'Warm colour wash' },
]

type Item = {
  id: string
  title: string
  price: number | null
  style: StyleId
  category: 'Photos' | 'Videos' | 'Audio' | 'Post'
  state: 'Published' | 'Scheduled' | 'Draft'
  likes: number
  comments: number
  cover: string | null
  coverSeed: number
  audience: string
  createdAt: string
  publishedAt: string | null
  mediaUuids: string[]
  tipsCount: number
  tipsGross: number
}

const styleFor = (id: string): StyleId => {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) % 100_000
  return styles[hash % styles.length].id
}

const categoryFor = (media: MediaItem | undefined): Item['category'] => {
  if (!media?.mediaType) return 'Post'
  if (media.mediaType === 'image') return 'Photos'
  if (media.mediaType === 'video') return 'Videos'
  if (media.mediaType === 'audio') return 'Audio'
  return 'Post'
}

const stateFor = (post: PostItem): Item['state'] => {
  if (post.publishedAt) return 'Published'
  if (post.publishAt && new Date(post.publishAt).getTime() > Date.now()) return 'Scheduled'
  return 'Draft'
}

const titleFor = (post: PostItem) => {
  const text = (post.text ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return 'Untitled post'
  return text.length > 60 ? `${text.slice(0, 57)}…` : text
}

function Tile({ item, onClick }: { item: Item; onClick?: () => void }) {
  return (
    <button className={`tile tile--${item.style}`} onClick={onClick} aria-label={item.title}>
      <span
        className="tile__art grain"
        style={{
          background: item.cover ? `center / cover no-repeat url(${item.cover})` : art(item.coverSeed),
        }}
      />
      {item.style === 'locked' ? (
        <span className="tile__lock">
          <span>
            <Lock size={13} />
          </span>
        </span>
      ) : null}
      <span className="tile__label">
        <span className="tile__name">{item.title}</span>
        <span className="tile__price">{item.price ? usd(item.price) : 'Free'}</span>
      </span>
    </button>
  )
}

export default function Storefront() {
  const { state: auth } = useFanvueAuth()
  const posts = useLive<PostList>('/api/posts?size=50&includeUnpublished=true')
  const media = useLive<MediaList>('/api/media?size=50&status=ready&variants=thumbnail,main')

  const [tab, setTab] = useState<'shop' | 'items' | 'sales' | 'brand'>('shop')
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [view, setView] = useState<'gallery' | 'list'>('gallery')
  const [editing, setEditing] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [brand, setBrand] = useState({
    tint: '#100d14',
    accent: '#e4696f',
    theme: 'dark' as 'dark' | 'light',
  })

  const profile = auth?.profile ?? null
  const handle = profile?.handle ?? null
  const displayName = profile?.name ?? handle ?? 'Your Fanvue profile'
  /* A link set in Settings wins. Without one, the Fanvue profile link is used. */
  const { url: savedStoreUrl } = useStoreUrl()
  const shopUrl = savedStoreUrl || (handle ? `https://www.fanvue.com/${handle}` : null)

  const mediaByUuid = useMemo(() => {
    const map = new Map<string, MediaItem>()
    for (const item of media.data?.data ?? []) map.set(item.uuid, item)
    return map
  }, [media.data])

  const items = useMemo<Item[]>(() => {
    const list = posts.data?.data ?? []
    return list.map((post) => {
      const first = post.mediaUuids.map((uuid) => mediaByUuid.get(uuid)).find(Boolean)
      const uuid = post.mediaUuids[0]
      const full = uuid ? mediaByUuid.get(uuid) : undefined
      return {
        id: post.uuid,
        title: titleFor(post),
        price: post.price,
        style: styleFor(post.uuid),
        category: categoryFor(first),
        state: stateFor(post),
        likes: post.likesCount,
        comments: post.commentsCount,
        cover: full ? variantUrl(full, ['thumbnail', 'main']) : null,
        coverSeed: Math.abs(post.uuid.charCodeAt(0)) % 8,
        audience: post.audience,
        createdAt: post.createdAt,
        publishedAt: post.publishedAt,
        mediaUuids: post.mediaUuids,
        tipsCount: post.tips?.count ?? 0,
        tipsGross: post.tips?.totalGross ?? 0,
      }
    })
  }, [posts.data, mediaByUuid])

  /* A post with price 0 is free, not a paid item. */
  const paid = items.filter((i) => i.price !== null && i.price > 0)
  const free = items.filter((i) => i.price === null || i.price === 0)
  const published = items.filter((i) => i.state === 'Published')
  const shown = items.filter((i) =>
    filter === 'all' ? true : filter === 'draft' ? i.state !== 'Published' : i.state === 'Published',
  )
  const active = items.find((i) => i.id === editing) ?? null

  const totalLikes = items.reduce((n, i) => n + i.likes, 0)
  const totalComments = items.reduce((n, i) => n + i.comments, 0)
  const tipsCount = items.reduce((n, i) => n + i.tipsCount, 0)
  const tipsGross = items.reduce((n, i) => n + i.tipsGross, 0)
  const listPrice = paid.reduce((n, i) => n + (i.price ?? 0), 0)

  const copy = () => {
    if (!shopUrl) return
    navigator.clipboard?.writeText(shopUrl).catch(() => undefined)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const cover = published.find((i) => i.cover)?.cover ?? null
  const notice = (
    <ApiNotice
      loading={posts.loading}
      error={posts.error}
      reload={() => {
        posts.reload()
        media.reload()
      }}
      what="posts"
    />
  )

  return (
    <div className="page">
      <PageHead
        title="Storefront"
        lede="Your paid Fanvue posts, in one view. The price is set on each post and the fan pays in their Fanvue chat."
        actions={
          <>
            <Btn variant="line" icon={<RefreshCw size={14} />} onClick={() => { posts.reload(); media.reload() }}>
              Refresh
            </Btn>
            <Btn
              variant="line"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={copy}
              disabled={!shopUrl}
            >
              {copied ? 'Copied' : 'Copy profile link'}
            </Btn>
          </>
        }
      />

      <div className="stack" style={{ marginBottom: 16 }}>
        {notice}
        {media.error ? (
          <p className="hint">
            Thumbnails did not load: {media.error.message} Tiles use a plain cover until they do.
          </p>
        ) : null}
      </div>

      <div className="split split--wide">
        <div className="stack">
          <div className="row row--between">
            <Tabs
              options={[
                { value: 'shop', label: 'Shop' },
                { value: 'items', label: 'Items', count: items.length },
                { value: 'sales', label: 'Sales' },
                { value: 'brand', label: 'Brand' },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === 'items' ? (
              <Seg
                options={[
                  { value: 'gallery', label: <LayoutGrid size={13} /> },
                  { value: 'list', label: <List size={13} /> },
                ]}
                value={view}
                onChange={setView}
              />
            ) : null}
          </div>

          {tab === 'shop' ? (
            <div className="stack">
              <Panel flush>
                <div className="statgrid">
                  <Stat label="Paid posts" value={String(paid.length)} note="price set on the post" />
                  <Stat label="Free posts" value={String(free.length)} note="no price" />
                  <Stat label="Published" value={String(published.length)} note={`${items.length - published.length} not live`} />
                  <Stat label="Likes" value={totalLikes.toLocaleString()} note="all posts here" />
                </div>
              </Panel>

              <Panel
                title="Paid items"
                hint="Each tile is a post with a price. Draft and scheduled posts are marked."
                actions={
                  <Pills
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'published', label: 'Published' },
                      { value: 'draft', label: 'Not live' },
                    ]}
                    value={filter}
                    onChange={setFilter}
                  />
                }
                flush
              >
                {shown.length === 0 ? (
                  <div style={{ padding: 14 }}>
                    <Empty
                      title={items.length === 0 ? 'No posts yet' : 'Nothing in this filter'}
                      body={
                        items.length === 0
                          ? 'Publish a post with a price on Fanvue. It appears here after a refresh.'
                          : 'Switch the filter to see the other posts.'
                      }
                    />
                  </div>
                ) : (
                  <div className="grid grid--3" style={{ padding: 14 }}>
                    {shown.map((item) => (
                      <div className="stack stack--sm" key={item.id}>
                        <Tile item={item} onClick={() => setEditing(item.id)} />
                        <div className="row row--between">
                          <span className="media__title">{item.title}</span>
                          <Badge tone={item.state === 'Published' ? 'jade' : 'quiet'}>{item.state}</Badge>
                        </div>
                        <div className="row row--between meta" style={{ fontSize: 12 }}>
                          <span className="row" style={{ gap: 4 }}>
                            <Heart size={11} /> {item.likes.toLocaleString()}
                          </span>
                          <span className="row" style={{ gap: 4 }}>
                            <MessageSquare size={11} /> {item.comments.toLocaleString()}
                          </span>
                          <button
                            className="btn btn--ghost btn--sm"
                            style={{ height: 20, padding: '0 4px' }}
                            onClick={() => setEditing(item.id)}
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          ) : null}

          {tab === 'items' ? (
            <Panel
              title="All posts"
              hint="Title, audience, price and engagement, as Fanvue reports them."
              actions={
                <Pills
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'published', label: 'Published' },
                    { value: 'draft', label: 'Not live' },
                  ]}
                  value={filter}
                  onChange={setFilter}
                />
              }
              flush
            >
              {shown.length === 0 ? (
                <div style={{ padding: 14 }}>
                  <Empty title="No posts in this view" body="Change the filter or refresh after you post on Fanvue." />
                </div>
              ) : view === 'gallery' ? (
                <div className="grid grid--3" style={{ padding: 14 }}>
                  {shown.map((item) => (
                    <div className="stack stack--sm" key={item.id}>
                      <Tile item={item} onClick={() => setEditing(item.id)} />
                      <div className="row row--between">
                        <span className="media__title">{item.title}</span>
                        {item.price ? (
                          <span className="num" style={{ color: 'var(--gilt)' }}>
                            {usd(item.price)}
                          </span>
                        ) : (
                          <span className="meta">Free</span>
                        )}
                      </div>
                      <div className="row row--between meta" style={{ fontSize: 12 }}>
                        <span>{item.category}</span>
                        <span>
                          {item.likes.toLocaleString()} likes · {item.comments.toLocaleString()} comments
                        </span>
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        <Btn size="sm" variant="line" onClick={() => setEditing(item.id)}>
                          Open
                        </Btn>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Post</th>
                      <th>Audience</th>
                      <th>Style</th>
                      <th className="num">Price</th>
                      <th className="num">Likes</th>
                      <th className="num">Comments</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => setEditing(item.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setEditing(item.id)
                          }
                        }}
                        tabIndex={0}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <div className="table__cell">
                            <span
                              className="media__art grain"
                              style={{
                                background: item.cover
                                  ? `center / cover no-repeat url(${item.cover})`
                                  : art(item.coverSeed),
                                width: 26,
                                height: 32,
                                aspectRatio: 'auto',
                                borderRadius: 4,
                              }}
                            />
                            <span className="table__name">{item.title}</span>
                          </div>
                        </td>
                        <td className="meta">{item.audience}</td>
                        <td className="meta">{styles.find((s) => s.id === item.style)?.label}</td>
                        <td className="num">{item.price ? usd(item.price) : 'Free'}</td>
                        <td className="num">{item.likes.toLocaleString()}</td>
                        <td className="num">{item.comments.toLocaleString()}</td>
                        <td>
                          <Badge tone={item.state === 'Published' ? 'jade' : 'quiet'}>{item.state}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          ) : null}

          {tab === 'sales' ? (
            <div className="stack">
              <Panel flush>
                <div className="statgrid">
                  <Stat label="Paid items" value={String(paid.length)} note="each is a priced post" />
                  <Stat label="Listed prices" value={usd(listPrice) ?? '—'} note="sum of the prices you set" />
                  <Stat label="Tips" value={String(tipsCount)} note={`${usd(tipsGross) ?? '$0.00'} gross`} />
                  <Stat label="Engagement" value={totalLikes.toLocaleString()} note={`${totalComments.toLocaleString()} comments`} />
                </div>
              </Panel>

              <Panel title="Paid items" hint="What is on sale, and how it did. Fanvue reports likes and comments." flush>
                {paid.length === 0 ? (
                  <div style={{ padding: 14 }}>
                    <Empty
                      title="No paid posts"
                      body="Add a price to a post on Fanvue and refresh. Free posts show on the Shop tab."
                    />
                  </div>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Audience</th>
                        <th className="num">Price</th>
                        <th>Published</th>
                        <th className="num">Likes</th>
                        <th className="num">Tips</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paid.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => setEditing(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setEditing(item.id)
                            }
                          }}
                          tabIndex={0}
                          style={{ cursor: 'pointer' }}
                        >
                          <td className="table__name">{item.title}</td>
                          <td className="meta">{item.audience}</td>
                          <td className="num" style={{ color: 'var(--gilt)' }}>
                            {usd(item.price)}
                          </td>
                          <td className="meta">{item.publishedAt ? dayLabel(item.publishedAt) : 'not live'}</td>
                          <td className="num">{item.likes.toLocaleString()}</td>
                          <td className="num">{item.tipsCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Panel>

              <div className="alert">
                <AlertTriangle size={15} />
                <div>
                  <b>Fanvue takes the payment.</b> A paid post unlocks in the fan's chat, where Fanvue runs
                  the charge. This page never asks for card details, and it cannot refund or unlock a post.
                  Order-level sales need a webhook, and this build has none.
                  <button
                    className="btn btn--ghost btn--sm"
                    style={{ padding: 0, height: 'auto', color: 'var(--gilt)', marginLeft: 6 }}
                    onClick={() => go('settings')}
                  >
                    See the connection
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'brand' ? (
            <div className="stack">
              <Panel title="Brand" hint="Look of the preview only. Your Fanvue profile keeps its own name and picture.">
                <div className="grid grid--2">
                  <Panel title="Name" hint="Read from your Fanvue profile.">
                    <div className="row" style={{ gap: 6 }}>
                      <span style={{ fontSize: 13.5 }}>{displayName}</span>
                      <Badge tone="jade">
                        <Check size={11} /> from Fanvue
                      </Badge>
                    </div>
                  </Panel>
                  <Panel title="Handle" hint="Shown on the link you copy.">
                    <div className="row" style={{ gap: 6 }}>
                      <span className="mono" style={{ fontSize: 13 }}>
                        {handle ? `@${handle}` : 'not connected'}
                      </span>
                    </div>
                  </Panel>
                </div>

                <div className="grid grid--2" style={{ marginTop: 14 }}>
                  <div className="stack stack--sm">
                    <span className="field__label">Background tint</span>
                    <div className="row">
                      {['#100d14', '#141a20', '#1d1518', '#f2eeec'].map((c) => (
                        <button
                          key={c}
                          className={`color-swatch${brand.tint === c ? ' is-active' : ''}`}
                          style={{ background: c }}
                          onClick={() => setBrand({ ...brand, tint: c })}
                          aria-label={`Tint ${c}`}
                        />
                      ))}
                      <input
                        className="input input--sm mono"
                        style={{ width: 94 }}
                        value={brand.tint}
                        onChange={(e) => setBrand({ ...brand, tint: e.target.value })}
                        aria-label="Background tint hex"
                      />
                    </div>
                  </div>
                  <div className="stack stack--sm">
                    <span className="field__label">Accent colour</span>
                    <div className="row">
                      {['#e4696f', '#ddb97e', '#9b7ec4', '#79bfa0'].map((c) => (
                        <button
                          key={c}
                          className={`color-swatch${brand.accent === c ? ' is-active' : ''}`}
                          style={{ background: c }}
                          onClick={() => setBrand({ ...brand, accent: c })}
                          aria-label={`Accent ${c}`}
                        />
                      ))}
                      <input
                        className="input input--sm mono"
                        style={{ width: 94 }}
                        value={brand.accent}
                        onChange={(e) => setBrand({ ...brand, accent: e.target.value })}
                        aria-label="Accent hex"
                      />
                    </div>
                  </div>
                </div>

                <div className="row row--between" style={{ marginTop: 14 }}>
                  <div className="stack stack--sm">
                    <span className="field__label">Preview theme</span>
                    <Seg
                      options={[
                        { value: 'dark', label: 'Dark' },
                        { value: 'light', label: 'Light' },
                      ]}
                      value={brand.theme}
                      onChange={(v) => setBrand({ ...brand, theme: v })}
                    />
                  </div>
                  <div className="meta" style={{ alignSelf: 'flex-end' }}>
                    Preview updates on the right.
                  </div>
                </div>
              </Panel>

              <div className="alert">
                <AlertTriangle size={14} />
                <span>
                  This build reads from Fanvue. A brand setting here is a preview only and is not sent to
                  your profile.
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="stack">
          <div className="row row--between">
            <span className="label">Live fan preview</span>
            <Badge tone={published.length ? 'jade' : 'quiet'}>
              {published.length ? `${published.length} live` : 'Nothing live'}
            </Badge>
          </div>

          <div
            className="shop"
            style={{
              background: brand.theme === 'light' ? '#f6f1ef' : brand.tint,
              color: brand.theme === 'light' ? '#1d1622' : 'var(--text)',
            }}
          >
            <div
              className="shop__cover grain"
              style={{ background: cover ? `center / cover no-repeat url(${cover})` : art(2) }}
            >
              <div style={{ position: 'relative', zIndex: 2 }}>
                <div className="serif" style={{ fontSize: 27, lineHeight: 1.05, color: '#fff' }}>
                  {displayName}
                </div>
                <div className="meta" style={{ color: 'rgba(255,255,255,.78)', fontSize: 12 }}>
                  {handle ? `@${handle}` : 'connect Fanvue to fill this in'}
                </div>
              </div>
            </div>
            <div className="shop__bar" style={{ background: brand.theme === 'light' ? '#fff' : 'var(--ink-800)' }}>
              <Link2 size={13} color="var(--text-faint)" />
              <span className="shop__handle mono" style={{ fontSize: 11.5 }}>
                {shopUrl ? shopUrl.replace('https://', '') : 'fanvue.com'}
              </span>
              <span className="spacer" />
              <button
                className="btn btn--sm btn--line"
                onClick={copy}
                disabled={!shopUrl}
                style={{ accentColor: brand.accent }}
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="shop__body">
              <div className="row row--between" style={{ marginBottom: 9 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>Paid items</span>
                <span className="meta" style={{ fontSize: 11.5 }}>
                  {paid.length === 0 ? 'none yet' : `${paid.length} with a price`}
                </span>
              </div>
              {paid.length === 0 ? (
                <p className="hint" style={{ margin: 0 }}>
                  A post with a price shows here. Free posts stay on the feed.
                </p>
              ) : (
                <div className="tiles">
                  {paid.slice(0, 4).map((item) => (
                    <Tile key={item.id} item={item} onClick={() => setEditing(item.id)} />
                  ))}
                </div>
              )}
              <p className="hint" style={{ marginTop: 11, color: brand.theme === 'light' ? '#6b5f66' : undefined }}>
                Fans unlock a post in their Fanvue chat. The file never comes from this page.
              </p>
            </div>
          </div>

          <Panel title="Checkout readiness" hint="Where a paid post turns into money.">
            <div className="stack stack--sm">
              <div className="row row--between" style={{ fontSize: 13 }}>
                <span>Fanvue connection</span>
                <Badge tone={auth?.connected ? 'jade' : 'quiet'}>
                  {auth?.connected ? (
                    <>
                      <Check size={11} /> connected
                    </>
                  ) : (
                    'not connected'
                  )}
                </Badge>
              </div>
              <div className="row row--between" style={{ fontSize: 13 }}>
                <span>Payment taken by</span>
                <Badge tone="jade">Fanvue chat</Badge>
              </div>
              <div className="row row--between" style={{ fontSize: 13 }}>
                <span>Paid posts</span>
                <Badge tone={paid.length ? 'jade' : 'quiet'}>{paid.length}</Badge>
              </div>
            </div>
            <Btn size="sm" variant="line" style={{ marginTop: 12 }} onClick={() => go('settings')}>
              Open Settings
            </Btn>
          </Panel>

          <Panel title="What fans see" flush>
            <div className="panel__body" style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
              <KV k="Posts here" v={String(items.length)} />
              <KV k="Paid items" v={String(paid.length)} />
              <KV k="Free posts" v={String(free.length)} />
              <KV k="Tile styles" v={`${styles.length} available`} />
              <KV k="Unlock button" v="Paid posts" />
              <KV k="Payment" v="Fanvue chat" />
            </div>
          </Panel>
        </div>
      </div>

      <Drawer
        open={active !== null}
        onClose={() => setEditing(null)}
        title="Post"
        footer={
          <>
            <Btn variant="line" onClick={() => setEditing(null)}>
              Close
            </Btn>
            <span className="spacer" />
            <span className="meta">This build reads from Fanvue. Changes here are not sent.</span>
          </>
        }
      >
        {active ? (
          <div className="stack">
            <div style={{ maxWidth: 230 }}>
              <Tile item={active} />
            </div>

            <div className="stack stack--sm">
              <span className="label">Title</span>
              <p style={{ margin: 0, fontSize: 14 }}>{active.title}</p>
            </div>

            <div className="grid grid--2">
              <KV k="Price" v={active.price !== null ? usd(active.price) : 'Free'} />
              <KV k="Audience" v={active.audience} />
              <KV k="State" v={active.state} />
              <KV k="Created" v={dayLabel(active.createdAt)} />
              <KV k="Published" v={active.publishedAt ? dayLabel(active.publishedAt) : 'not live'} />
              <KV k="Media" v={String(active.mediaUuids.length)} />
              <KV k="Likes" v={active.likes.toLocaleString()} />
              <KV k="Comments" v={active.comments.toLocaleString()} />
              <KV k="Tips" v={`${active.tipsCount} · ${usd(active.tipsGross) ?? '$0.00'}`} />
              <KV k="Tile style" v={styles.find((s) => s.id === active.style)?.label ?? '—'} />
            </div>

            {active.mediaUuids.length > 0 ? (
              <div className="stack stack--sm">
                <span className="label">Media on this post</span>
                <div className="row row--wrap" style={{ gap: 8 }}>
                  {active.mediaUuids.map((uuid, i) => {
                    const item = mediaByUuid.get(uuid)
                    const url = item ? variantUrl(item, ['thumbnail', 'thumbnail_gallery', 'main']) : null
                    return (
                      <span
                        key={uuid}
                        className="media__art grain"
                        style={{
                          background: url ? `center / cover no-repeat url(${url})` : art(i),
                          width: 54,
                          height: 68,
                          aspectRatio: 'auto',
                        }}
                        title={uuid}
                      />
                    )
                  })}
                </div>
                <p className="hint">
                  Fanvue signs these links and they expire. Open this post again to get fresh ones.
                </p>
              </div>
            ) : (
              <p className="hint">This post has text only.</p>
            )}

            <div className="alert">
              <AlertTriangle size={14} />
              <span>
                To change the text, price or audience, edit the post on Fanvue. This page does not write.
              </span>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
