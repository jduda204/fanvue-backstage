import { useEffect, useMemo, useState } from 'react'
import { Film, Image as ImageIcon, Layers, Mic, Plus, RefreshCw, Search, Tag, X } from 'lucide-react'
import { Badge, Btn, Drawer, Empty, KV, Modal, PageHead, Panel, Pills } from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { art } from '../data'
import { dayLabel, usd, useLive, variantUrl, type FolderList, type MediaItem, type MediaList } from '../live'

type TypeFilter = 'all' | 'image' | 'video' | 'audio'
type View = 'grid' | 'price' | 'sets'

const typeLabel: Record<string, string> = {
  image: 'Photo',
  video: 'Video',
  audio: 'Audio',
  document: 'Document',
}

const typeIcon: Record<string, typeof Film> = {
  image: ImageIcon,
  video: Film,
  audio: Mic,
}

const MEDIA_QUERY = 'size=50&status=ready&variants=thumbnail,thumbnail_gallery'

const titleOf = (item: MediaItem) =>
  item.name?.trim() || item.caption?.trim() || item.description?.trim() || typeLabel[item.mediaType ?? ''] || 'Untitled media'

/* The cover art is only a fallback: a real thumbnail wins when one exists and loads. */
const seedOf = (uuid: string) => {
  let sum = 0
  for (const c of uuid) sum = (sum + c.charCodeAt(0)) % 8
  return sum
}

/* Folder names arrive as objects or as plain strings. Cover both. */
function folderNames(data: FolderList | null): string[] {
  if (!data?.data) return []
  return data.data
    .map((entry) => (typeof entry === 'string' ? entry : (entry.folderName ?? entry.name ?? '')))
    .filter((name): name is string => Boolean(name))
}

/* ---------- the local tag book and set book ----------
   Fanvue owns the vault. These two books are this console's own notes: tags
   and prices it can match against a chat, and ordered sets built from the
   media Fanvue returns. They stay in this browser. */

type LocalTag = { tags: string[]; price: number | null }
type ContentSet = { id: string; name: string; price: number; parts: string[] }

const TAG_KEY = 'backstage.vault.tags'
const SET_KEY = 'backstage.vault.sets'
const MAX_TAGS = 8

function loadBook<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key)
    return text ? (JSON.parse(text) as T) : fallback
  } catch {
    return fallback
  }
}

function saveBook(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* the book still works for this window */
  }
}

/* Published Fanvue price benchmarks. They describe the market, not this
   account, so the panel says so. "suggests" is a price to start from. */
const BANDS: { label: string; unlock: number; perOffer: number; suggests: number | null }[] = [
  { label: 'Under $10', unlock: 26.4, perOffer: 2.18, suggests: 8 },
  { label: '$10 to 19', unlock: 24.6, perOffer: 3.17, suggests: 15 },
  { label: '$20 to 29', unlock: 34.9, perOffer: 8.17, suggests: 25 },
  { label: '$30 to 49', unlock: 50, perOffer: 18.51, suggests: 39 },
  { label: '$50 and over', unlock: 5.9, perOffer: 3.34, suggests: null },
]

export default function Vault() {
  const [view, setView] = useState<View>('grid')
  const [type, setType] = useState<TypeFilter>('all')
  const [folder, setFolder] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [broken, setBroken] = useState<string[]>([])
  const [tagBook, setTagBook] = useState<Record<string, LocalTag>>(() => loadBook(TAG_KEY, {}))
  const [sets, setSets] = useState<ContentSet[]>(() => loadBook(SET_KEY, []))
  const [tagDraft, setTagDraft] = useState('')
  const [setOpen, setSetOpen] = useState(false)
  const [setName, setSetName] = useState('')
  const [setPrice, setSetPrice] = useState('24')
  const [setParts, setSetParts] = useState<string[]>([])

  const mediaPath = `/api/media?${MEDIA_QUERY}${
    folder === 'all' ? '' : `&folderName=${encodeURIComponent(folder)}`
  }`
  const media = useLive<MediaList>(mediaPath)
  const folders = useLive<FolderList>('/api/vault/folders')

  const items = useMemo(() => media.data?.data ?? [], [media.data])
  /* Media addresses are signed and expire. A fresh read gets another try. */
  useEffect(() => setBroken([]), [media.data])
  /* A half-typed tag belongs to the item it was typed on. */
  useEffect(() => setTagDraft(''), [openId])
  const names = folderNames(folders.data)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((item) => {
      if (type !== 'all' && item.mediaType !== type) return false
      if (needle) {
        const hay = [item.name, item.caption, item.description, ...(item.tags?.tags ?? []), item.uuid]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
  }, [items, type, query])

  const typeCount = (t: TypeFilter) => (t === 'all' ? items.length : items.filter((i) => i.mediaType === t).length)

  const openItem = items.find((i) => i.uuid === openId) ?? null

  /* The local books: written here, never sent to Fanvue. */
  const writeTags = (next: Record<string, LocalTag>) => {
    setTagBook(next)
    saveBook(TAG_KEY, next)
  }

  const writeSets = (next: ContentSet[]) => {
    setSets(next)
    saveBook(SET_KEY, next)
  }

  const localOf = (uuid: string): LocalTag => tagBook[uuid] ?? { tags: [], price: null }

  const addTag = (uuid: string) => {
    const tag = tagDraft.trim().toLowerCase().slice(0, 24)
    if (!tag) return
    const current = localOf(uuid)
    if (current.tags.includes(tag) || current.tags.length >= MAX_TAGS) return
    writeTags({ ...tagBook, [uuid]: { ...current, tags: [...current.tags, tag] } })
    setTagDraft('')
  }

  const removeTag = (uuid: string, tag: string) => {
    const current = localOf(uuid)
    writeTags({ ...tagBook, [uuid]: { ...current, tags: current.tags.filter((t) => t !== tag) } })
  }

  const setLocalPrice = (uuid: string, value: number | null) => {
    const current = localOf(uuid)
    const clean = value === null || Number.isNaN(value) ? null : Math.max(0, Math.round(value))
    writeTags({ ...tagBook, [uuid]: { ...current, price: clean } })
  }

  const yourPrice = (uuid: string) => {
    const value = tagBook[uuid]?.price
    return value === null || value === undefined ? 'not set' : (usd(value * 100) ?? 'not set')
  }

  const nameOfMedia = (uuid: string) => {
    const item = items.find((i) => i.uuid === uuid)
    return item ? titleOf(item) : uuid.slice(0, 8)
  }

  const pricedCount = Object.values(tagBook).filter((book) => book.price !== null).length

  const createSet = () => {
    const name = setName.trim()
    if (!name || setParts.length < 2) return
    writeSets([
      ...sets,
      { id: `set-${Date.now()}`, name, price: Math.max(0, Math.round(Number(setPrice) || 0)), parts: setParts },
    ])
    setSetOpen(false)
    setSetName('')
    setSetPrice('24')
    setSetParts([])
  }

  const togglePart = (uuid: string) =>
    setSetParts((cur) => (cur.includes(uuid) ? cur.filter((id) => id !== uuid) : [...cur, uuid].slice(0, 5)))

  const allTagsOf = (item: MediaItem) => [
    ...new Set([...(item.tags?.tags ?? []), ...(tagBook[item.uuid]?.tags ?? [])]),
  ]
  const withTags = items.filter((item) => allTagsOf(item).length > 0).length
  /* Every item here already has status "ready": the list asks Fanvue for that. */
  const topTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) for (const tag of item.tags?.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
  }, [items])

  const price = (item: MediaItem) => usd(item.recommendedPrice) ?? 'No price set'

  return (
    <div className="page">
      <PageHead
        title="Vault"
        lede={
          media.data
            ? `${items.length} ${items.length === 1 ? 'item' : 'items'} read from Fanvue, ready media only.${
                media.data.nextCursor ? ' The list shows the first 50.' : ''
              }`
            : 'Live media from your Fanvue vault.'
        }
        actions={
          <Btn variant="line" icon={<RefreshCw size={14} />} onClick={media.reload}>
            Sync now
          </Btn>
        }
        aside={
          media.data ? (
            <div className="row row--wrap" style={{ gap: 6, marginTop: 8 }}>
              <Badge tone="quiet">{withTags} with tags</Badge>
              <Badge tone="quiet">{items.length - withTags} without tags</Badge>
              <Badge tone="quiet">
                {sets.length} {sets.length === 1 ? 'set' : 'sets'}
              </Badge>
              <Badge tone="quiet">{pricedCount} priced in your book</Badge>
            </div>
          ) : undefined
        }
      />

      <div className="stack stack--lg">
        <ApiNotice loading={media.loading} error={media.error} reload={media.reload} what="media" />

        {folders.error ? (
          <div className="alert" role="status">
            <Tag size={14} />
            <span className="meta" style={{ flex: 1 }}>
              Folder names did not load. {folders.error.message}
            </span>
            <Btn size="sm" variant="line" onClick={folders.reload}>
              Try again
            </Btn>
          </div>
        ) : null}

        <div className="split">
          <div className="stack">
            <Panel flush>
              <div className="panel__head" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="search">
                  <Search size={14} />
                  <input
                    className="input"
                    placeholder="Search name, caption, description or tag"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search the vault"
                  />
                </div>
                <Pills
                  value={type}
                  onChange={setType}
                  options={[
                    { value: 'all', label: `All ${typeCount('all')}` },
                    { value: 'image', label: `Photos ${typeCount('image')}` },
                    { value: 'video', label: `Videos ${typeCount('video')}` },
                    { value: 'audio', label: `Audio ${typeCount('audio')}` },
                  ]}
                />
                <div className="panel__actions" style={{ gap: 4 }}>
                  <Pills
                    value={view}
                    onChange={setView}
                    options={[
                      { value: 'grid', label: 'Grid' },
                      { value: 'price', label: 'Prices' },
                      { value: 'sets', label: 'Sets' },
                    ]}
                  />
                </div>
              </div>

              <div className="panel__body" style={{ paddingBottom: 12 }}>
                <div className="row row--wrap" style={{ gap: 10 }}>
                  <select
                    className="select select--sm"
                    style={{ width: 'auto', minWidth: 168 }}
                    value={folder}
                    onChange={(e) => setFolder(e.target.value)}
                    aria-label="Folder"
                  >
                    <option value="all">All folders</option>
                    {names.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <span className="meta" style={{ marginLeft: 'auto' }}>
                    {visible.length} of {items.length} items
                  </span>
                </div>
              </div>
            </Panel>

            <Panel
              title={view === 'grid' ? 'Media' : view === 'price' ? 'Prices' : 'Sets'}
              hint={
                view === 'grid'
                  ? 'Newest first, straight from Fanvue. Thumbnail links are short lived and refresh on a reload.'
                  : view === 'price'
                    ? 'Recommended prices from Fanvue, next to the price in your own book. An item with no price counts as free.'
                    : 'Ordered content sets. A fan unlocks part 1 before the later parts open.'
              }
            >
              {items.length === 0 && !media.loading && !media.error ? (
                <Empty
                  title="No ready media on Fanvue yet"
                  body="Items appear here after Fanvue finishes processing them. Press Sync now to check again."
                />
              ) : visible.length === 0 && !media.loading ? (
                <Empty title="Nothing matches those filters" body="Clear a filter, or search a different word." />
              ) : view === 'sets' ? (
                <div className="stack">
                  <div className="row row--between">
                    <p className="hint" style={{ margin: 0 }}>
                      A set holds 2 to 5 items from this vault, in order. A set is only picked by a tag
                      match, and nothing here changes Fanvue.
                    </p>
                    <Btn size="sm" variant="primary" icon={<Plus size={13} />} onClick={() => setSetOpen(true)}>
                      New set
                    </Btn>
                  </div>
                  {sets.length === 0 ? (
                    <Empty
                      title="No sets yet"
                      body="Build one from the items in this vault. The AI can then offer the set when a fan asks for that topic."
                    />
                  ) : (
                    sets.map((set) => (
                      <div key={set.id} className="panel panel--plain" style={{ padding: 14 }}>
                        <div className="row row--between">
                          <div className="row row--wrap" style={{ gap: 8 }}>
                            <Layers size={14} style={{ color: 'var(--text-faint)' }} />
                            <span className="section-title" style={{ fontSize: 13 }}>
                              {set.name}
                            </span>
                            <Badge tone="gilt">{usd(set.price * 100) ?? 'Free'}</Badge>
                            <Badge tone="quiet">{set.parts.length} parts</Badge>
                          </div>
                          <Btn
                            size="sm"
                            variant="ghost"
                            onClick={() => writeSets(sets.filter((s) => s.id !== set.id))}
                          >
                            Remove
                          </Btn>
                        </div>
                        <div className="stack stack--sm" style={{ marginTop: 10 }}>
                          {set.parts.map((uuid, i) => (
                            <div key={uuid} className="row" style={{ gap: 9, fontSize: 13 }}>
                              <span className="kbd">{i + 1}</span>
                              <span style={{ minWidth: 0 }}>{nameOfMedia(uuid)}</span>
                              {i === 0 ? (
                                <Badge tone="jade">Opens the set</Badge>
                              ) : (
                                <Badge tone="quiet">Part {i + 1}</Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : view === 'grid' ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(154px, 1fr))',
                    gap: 16,
                  }}
                >
                  {visible.map((item) => {
                    const url = broken.includes(item.uuid) ? null : variantUrl(item, ['thumbnail'])
                    const kind = typeLabel[item.mediaType ?? ''] ?? 'Media'
                    const Icon = typeIcon[item.mediaType ?? ''] ?? Film
                    const title = titleOf(item)
                    return (
                      <div key={item.uuid} className="media">
                        <button
                          type="button"
                          className={url ? 'media__art' : 'media__art grain'}
                          style={{
                            background: art(seedOf(item.uuid)),
                            width: '100%',
                            padding: 0,
                            overflow: 'hidden',
                          }}
                          onClick={() => setOpenId(item.uuid)}
                          aria-label={`Open ${title}`}
                        >
                          {url ? (
                            <img
                              src={url}
                              alt={title}
                              loading="lazy"
                              onError={() => setBroken((b) => [...b, item.uuid])}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                          ) : null}
                          <span className="kind">
                            <Icon size={10} /> {kind}
                          </span>
                        </button>
                        <span className="media__title" title={title}>
                          {title}
                        </span>
                        <div className="media__meta">
                          <span className="meta">{dayLabel(item.createdAt) || 'No date'}</span>
                          <span
                            className="num"
                            style={{
                              color: item.recommendedPrice ? 'var(--gilt)' : 'var(--text-faint)',
                              fontSize: 12.5,
                            }}
                          >
                            {price(item)}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Added</th>
                      <th className="num">Fanvue price</th>
                      <th className="num">Your price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => {
                      const url = broken.includes(item.uuid) ? null : variantUrl(item, ['thumbnail'])
                      const title = titleOf(item)
                      return (
                        <tr
                          key={item.uuid}
                          onClick={() => setOpenId(item.uuid)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setOpenId(item.uuid)
                            }
                          }}
                          tabIndex={0}
                          style={{ cursor: 'pointer' }}
                        >
                          <td>
                            <div className="table__cell">
                              <span
                                className="avatar avatar--sm"
                                style={{
                                  background: url ? `center / cover url("${url}")` : art(seedOf(item.uuid)),
                                  borderRadius: 5,
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div className="table__name">{title}</div>
                                <div className="table__sub mono">{item.uuid.slice(0, 8)}</div>
                              </div>
                            </div>
                          </td>
                          <td className="meta">{typeLabel[item.mediaType ?? ''] ?? 'Media'}</td>
                          <td>
                            <Badge tone={item.status === 'ready' ? 'jade' : 'quiet'}>{item.status}</Badge>
                          </td>
                          <td className="meta">{dayLabel(item.createdAt) || '—'}</td>
                          <td className="num" style={{ color: item.recommendedPrice ? 'var(--gilt)' : undefined }}>
                            {price(item)}
                          </td>
                          <td
                            className="num"
                            style={{
                              color: tagBook[item.uuid]?.price ? 'var(--jade)' : 'var(--text-faint)',
                            }}
                          >
                            {yourPrice(item.uuid)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </Panel>

            {view === 'price' ? (
              <Panel
                title="Price Index"
                hint="What pay-per-view converts at, from published Fanvue benchmarks. These are market figures, not this account."
              >
                <table className="table">
                  <thead>
                    <tr>
                      <th>Price band</th>
                      <th className="num">Unlock rate</th>
                      <th className="num">Per offer</th>
                      <th className="num">Start at</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BANDS.map((band) => (
                      <tr key={band.label}>
                        <td className="table__name">{band.label}</td>
                        <td className="num">{band.unlock}%</td>
                        <td className="num">{usd(band.perOffer * 100)}</td>
                        <td className="num">{band.suggests ? usd(band.suggests * 100) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="hint" style={{ marginTop: 10 }}>
                  Unlock rate is the share of offers a fan accepts. The last band earns the least per offer,
                  so the index stops at $49. Open an item and use a band price in your own book.
                </p>
              </Panel>
            ) : null}
          </div>

          <div className="stack">
            <Panel title="This vault" hint="Media counts come from Fanvue. The books cover this browser.">
              <KV k="Items loaded" v={String(items.length)} />
              <KV k="With tags" v={`${withTags} of ${items.length}`} />
              <KV k="Priced in your book" v={String(pricedCount)} />
              <KV k="Sets" v={String(sets.length)} />
              <KV k="Folders" v={folders.data ? String(names.length) : '—'} />
              <p className="hint" style={{ marginTop: 10 }}>
                Fanvue signs media links for a short time. Reload this screen if an image stops loading.
              </p>
            </Panel>

            <Panel title="Tags" hint="Fanvue tags, plus the tags you added here.">
              {topTags.length === 0 ? (
                <p className="hint" style={{ margin: 0 }}>
                  No tags on the loaded items.
                </p>
              ) : (
                <div className="row row--wrap" style={{ gap: 4 }}>
                  {topTags.map(([tag, count]) => (
                    <Badge key={tag} tone="quiet">
                      {tag} · {count}
                    </Badge>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Types" hint="Separate filters keep photos, clips and voice notes apart.">
              {(['image', 'video', 'audio', 'document'] as const).map((kind) => {
                const Icon = typeIcon[kind] ?? Film
                const count = items.filter((i) => i.mediaType === kind).length
                if (count === 0 && kind === 'document') return null
                return (
                  <div key={kind} className="row row--between" style={{ padding: '7px 0' }}>
                    <span className="row" style={{ gap: 7, fontSize: 13 }}>
                      <Icon size={13} style={{ color: 'var(--text-faint)' }} />
                      {typeLabel[kind]}
                    </span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {count}
                    </span>
                  </div>
                )
              })}
            </Panel>
          </div>
        </div>
      </div>

      <Drawer
        open={!!openItem}
        onClose={() => setOpenId(null)}
        title={openItem ? titleOf(openItem) : 'Item'}
        footer={
          <>
            <Btn variant="primary" onClick={() => setOpenId(null)}>
              Done
            </Btn>
            <span className="spacer" />
            <span className="meta">This screen reads from Fanvue. Edits happen on Fanvue.</span>
          </>
        }
      >
        {openItem ? (
          <div className="stack">
            {(() => {
              const url = broken.includes(openItem.uuid)
                ? null
                : variantUrl(openItem, ['thumbnail_gallery', 'main'])
              const kind = typeLabel[openItem.mediaType ?? ''] ?? 'Media'
              return (
                <div
                  className={url ? 'media__art' : 'media__art grain'}
                  style={{ background: art(seedOf(openItem.uuid)), aspectRatio: '16 / 9', overflow: 'hidden' }}
                >
                  {url ? (
                    <img
                      src={url}
                      alt={titleOf(openItem)}
                      onError={() => setBroken((b) => [...b, openItem.uuid])}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : null}
                  <span className="kind">{kind}</span>
                </div>
              )
            })()}

            <div className="row row--wrap" style={{ gap: 6 }}>
              <Badge tone={openItem.status === 'ready' ? 'jade' : 'quiet'}>{openItem.status}</Badge>
              <Badge>{typeLabel[openItem.mediaType ?? ''] ?? 'Media'}</Badge>
              {openItem.tags?.isNsfw ? <Badge tone="gilt">Marked NSFW</Badge> : null}
              <Badge tone="quiet">
                <span className="mono">{openItem.uuid.slice(0, 8)}</span>
              </Badge>
            </div>

            {openItem.caption || openItem.description ? (
              <div>
                <div className="label" style={{ marginBottom: 4 }}>
                  Description
                </div>
                <p style={{ margin: 0, color: 'var(--text-dim)', fontSize: 13.5 }}>
                  {openItem.caption ?? openItem.description}
                </p>
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>
                Fanvue has no caption or description for this item.
              </p>
            )}

            <div>
              <div className="label" style={{ marginBottom: 6 }}>
                Tags
              </div>
              {allTagsOf(openItem).length === 0 ? (
                <span className="meta">No tags on this item</span>
              ) : (
                <div className="row row--wrap" style={{ gap: 4 }}>
                  {(openItem.tags?.tags ?? []).map((tag) => (
                    <Badge key={tag} tone="quiet">
                      {tag} · Fanvue
                    </Badge>
                  ))}
                  {(tagBook[openItem.uuid]?.tags ?? []).map((tag) => (
                    <span key={tag} className="row" style={{ gap: 4 }}>
                      <Badge tone="jade">{tag} · yours</Badge>
                      <button
                        className="btn btn--ghost btn--icon"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => removeTag(openItem.uuid, tag)}
                        style={{ width: 20, height: 20 }}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="row" style={{ marginTop: 8, gap: 6 }}>
                <input
                  className="input input--sm"
                  placeholder="Add a tag, for example balcony"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addTag(openItem.uuid)
                    }
                  }}
                  maxLength={24}
                  aria-label="New tag"
                />
                <Btn
                  size="sm"
                  variant="line"
                  onClick={() => addTag(openItem.uuid)}
                  disabled={!tagDraft.trim() || (tagBook[openItem.uuid]?.tags.length ?? 0) >= MAX_TAGS}
                >
                  Add
                </Btn>
              </div>
              <p className="hint">
                A tag is how the AI finds this item in a chat. {MAX_TAGS} tags at most. Tags here stay in
                this browser.
              </p>
            </div>

            <div>
              <div className="label" style={{ marginBottom: 6 }}>
                Your price
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  className="input input--sm"
                  type="number"
                  min="0"
                  step="1"
                  style={{ width: 100 }}
                  value={tagBook[openItem.uuid]?.price ?? ''}
                  placeholder="not set"
                  onChange={(e) => setLocalPrice(openItem.uuid, e.target.value === '' ? null : Number(e.target.value))}
                  aria-label="Your price in dollars"
                />
                <span className="meta">US dollars</span>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => setLocalPrice(openItem.uuid, null)}
                  disabled={tagBook[openItem.uuid]?.price === null || tagBook[openItem.uuid]?.price === undefined}
                >
                  Clear
                </Btn>
              </div>
              <div className="row row--wrap" style={{ marginTop: 8, gap: 4 }}>
                <span className="meta">Band price</span>
                {BANDS.filter((band) => band.suggests !== null).map((band) => (
                  <button
                    key={band.label}
                    className="pill"
                    onClick={() => setLocalPrice(openItem.uuid, band.suggests as number)}
                    title={`${band.unlock}% unlock rate`}
                  >
                    {usd((band.suggests as number) * 100)}
                  </button>
                ))}
              </div>
              <p className="hint">
                The AI holds this figure as the lowest price for this item. Fanvue keeps its own price.
              </p>
            </div>

            <div className="panel panel--plain" style={{ padding: '4px 14px' }}>
              <KV k="Recommended price" v={price(openItem)} />
              <KV k="Added" v={dayLabel(openItem.createdAt) || '—'} />
              <KV k="Status" v={openItem.status} />
              <KV k="Media id" v={<span className="mono">{openItem.uuid}</span>} />
              <KV k="Bought by a fan" v={openItem.purchasedByFan ? 'Yes' : 'Not yet'} />
            </div>

            <div className="alert">
              <Tag size={14} />
              <span>
                Tags and prices here are this console's own book, kept in this browser. To change the item on
                Fanvue, set its price, tag it or delete it there.
              </span>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={setOpen}
        onClose={() => setSetOpen(false)}
        title="New set"
        hint="Pick 2 to 5 items in the order a fan unlocks them."
        footer={
          <>
            <Btn onClick={() => setSetOpen(false)}>Cancel</Btn>
            <Btn variant="primary" disabled={!setName.trim() || setParts.length < 2} onClick={createSet}>
              Create set
            </Btn>
          </>
        }
      >
        <div className="stack">
          <div className="grid grid--2">
            <div className="field">
              <label className="field__label" htmlFor="set-name">
                Name
              </label>
              <input
                id="set-name"
                className="input"
                value={setName}
                onChange={(e) => setSetName(e.target.value)}
                placeholder="For example: Balcony, three parts"
                maxLength={48}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="set-price">
                Price, US dollars
              </label>
              <input
                id="set-price"
                className="input"
                type="number"
                min="0"
                step="1"
                value={setPrice}
                onChange={(e) => setSetPrice(e.target.value)}
              />
            </div>
          </div>

          <div>
            <div className="label" style={{ marginBottom: 6 }}>
              Parts, in order
            </div>
            {visible.length === 0 ? (
              <p className="hint" style={{ margin: 0 }}>
                No media is loaded. Sync the vault first.
              </p>
            ) : (
              <div className="stack stack--sm" style={{ maxHeight: 260, overflowY: 'auto' }}>
                {visible.slice(0, 30).map((item) => {
                  const order = setParts.indexOf(item.uuid)
                  return (
                    <button
                      key={item.uuid}
                      className="row row--between"
                      onClick={() => togglePart(item.uuid)}
                      style={{
                        padding: '7px 9px',
                        borderRadius: 6,
                        border: '1px solid var(--line-soft)',
                        background: order >= 0 ? 'var(--ink-750)' : 'transparent',
                        color: 'inherit',
                        font: 'inherit',
                        textAlign: 'left',
                        cursor: 'pointer',
                        gap: 10,
                      }}
                    >
                      <span style={{ fontSize: 13, minWidth: 0 }}>{titleOf(item)}</span>
                      <span className="meta">
                        {order >= 0 ? `Part ${order + 1}` : typeLabel[item.mediaType ?? ''] ?? 'Media'}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <p className="hint" style={{ margin: 0 }}>
            A set is picked by a tag match, and each part unlocks after the one before it. This set stays in
            this browser.
          </p>
        </div>
      </Modal>
    </div>
  )
}
