import { useMemo, useState } from 'react'
import { Film, Image as ImageIcon, Mic, RefreshCw, Search, Tag } from 'lucide-react'
import { Badge, Btn, Drawer, Empty, KV, PageHead, Panel, Pills } from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { art } from '../data'
import { dayLabel, usd, useLive, variantUrl, type FolderList, type MediaItem, type MediaList } from '../live'

type TypeFilter = 'all' | 'image' | 'video' | 'audio'
type View = 'grid' | 'price'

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

export default function Vault() {
  const [view, setView] = useState<View>('grid')
  const [type, setType] = useState<TypeFilter>('all')
  const [folder, setFolder] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [broken, setBroken] = useState<string[]>([])

  const mediaPath = `/api/media?${MEDIA_QUERY}${
    folder === 'all' ? '' : `&folderName=${encodeURIComponent(folder)}`
  }`
  const media = useLive<MediaList>(mediaPath)
  const folders = useLive<FolderList>('/api/vault/folders')

  const items = media.data?.data ?? []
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

  const withTags = items.filter((i) => (i.tags?.tags?.length ?? 0) > 0).length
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
              title={view === 'grid' ? 'Media' : 'Prices'}
              hint={
                view === 'grid'
                  ? 'Newest first, straight from Fanvue. Thumbnail links are short lived and refresh on a reload.'
                  : 'Recommended prices from Fanvue, in US dollars. An item with no price counts as free.'
              }
            >
              {items.length === 0 && !media.loading && !media.error ? (
                <Empty
                  title="No ready media on Fanvue yet"
                  body="Items appear here after Fanvue finishes processing them. Press Sync now to check again."
                />
              ) : visible.length === 0 && !media.loading ? (
                <Empty title="Nothing matches those filters" body="Clear a filter, or search a different word." />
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
                      <th className="num">Price</th>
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
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </Panel>
          </div>

          <div className="stack">
            <Panel title="This vault" hint="Counts come from the media list above.">
              <KV k="Items loaded" v={String(items.length)} />
              <KV k="Ready" v={String(items.length)} />
              <KV k="With tags" v={`${withTags} of ${items.length}`} />
              <KV k="Folders" v={folders.data ? String(names.length) : '—'} />
              <p className="hint" style={{ marginTop: 10 }}>
                Fanvue signs media links for a short time. Reload this screen if an image stops loading.
              </p>
            </Panel>

            <Panel title="Tags" hint="Written on Fanvue. This screen only reads them.">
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
              {(openItem.tags?.tags?.length ?? 0) === 0 ? (
                <span className="meta">No tags on this item</span>
              ) : (
                <div className="row row--wrap" style={{ gap: 4 }}>
                  {openItem.tags?.tags.map((tag) => (
                    <Badge key={tag} tone="quiet">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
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
                This screen reads the vault and changes nothing. To set a price, tag media or delete a file, use
                Fanvue.
              </span>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
