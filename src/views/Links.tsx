/* Links: one page that holds every link the creator shares, with a click
   count for each. The local server serves the page at /l/<slug> and counts
   the taps. Fanvue's own tracking links show next to it, read only. */

import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import {
  Badge,
  Bars,
  Btn,
  Empty,
  Field,
  KV,
  Modal,
  PageHead,
  Panel,
  Switch,
} from '../components/ui'
import { ApiNotice } from '../components/ApiNotice'
import { timeAgo, useLive, usd } from '../live'
import {
  hostOf,
  newLink,
  saveLinkItems,
  saveLinkPage,
  trackingRows,
  trackingUrl,
  type BioLink,
  type LinkPage,
  type LinksBody,
} from '../links'

type Notice = { tone: 'ok' | 'bad'; text: string }

export default function Links() {
  const links = useLive<LinksBody>('/api/links')
  const tracking = useLive<unknown>('/api/tracking-links')

  const [page, setPage] = useState<LinkPage>({ slug: '', title: '', bio: '' })
  const [items, setItems] = useState<BioLink[]>([])
  const [saving, setSaving] = useState<'page' | 'items' | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [copied, setCopied] = useState(false)
  const [draft, setDraft] = useState({ label: '', url: '' })
  const [editing, setEditing] = useState<BioLink | null>(null)
  const [editDraft, setEditDraft] = useState({ label: '', url: '' })

  /* The server copy fills the fields once, and again after every save. */
  const synced = useRef('')
  useEffect(() => {
    if (!links.data) return
    const stamp = JSON.stringify(links.data)
    if (stamp === synced.current) return
    synced.current = stamp
    setPage({
      slug: links.data.page.slug,
      title: links.data.page.title,
      bio: links.data.page.bio,
    })
    setItems(links.data.items)
  }, [links.data])

  const fail = (error: unknown) =>
    setNotice({ tone: 'bad', text: error instanceof Error ? error.message : String(error) })

  const persistItems = (next: BioLink[]) => {
    setItems(next)
    setSaving('items')
    setNotice(null)
    saveLinkItems(next)
      .then((body) => {
        synced.current = ''
        links.reload()
        setItems(body.items)
        setNotice({ tone: 'ok', text: 'The link list is saved.' })
      })
      .catch(fail)
      .finally(() => setSaving(null))
  }

  const persistPage = () => {
    setSaving('page')
    setNotice(null)
    saveLinkPage(page)
      .then((body) => {
        synced.current = ''
        links.reload()
        setPage({ slug: body.page.slug, title: body.page.title, bio: body.page.bio })
        setNotice({ tone: 'ok', text: 'The page is saved.' })
      })
      .catch(fail)
      .finally(() => setSaving(null))
  }

  const add = () => {
    const url = draft.url.trim()
    const label = draft.label.trim()
    if (!/^https?:\/\//i.test(url)) {
      setNotice({ tone: 'bad', text: 'A link needs an address that starts with http:// or https://.' })
      return
    }
    persistItems([...items, newLink(label || hostOf(url), url)])
    setDraft({ label: '', url: '' })
  }

  const move = (index: number, by: number) => {
    const next = [...items]
    const to = index + by
    if (to < 0 || to >= next.length) return
    ;[next[index], next[to]] = [next[to], next[index]]
    persistItems(next)
  }

  const url = links.data?.page.url ?? null

  const copy = () => {
    if (!url) return
    navigator.clipboard?.writeText(url).then(
      () => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      },
      () => setNotice({ tone: 'bad', text: 'The browser did not copy. Select the address and copy it.' }),
    )
  }

  const rows = trackingRows(tracking.data)
  const missingScope = tracking.error?.code === 'missing_scope'
  const totalItems = items.reduce((n, item) => n + item.clicks, 0)
  const best = [...items].sort((a, b) => b.clicks - a.clicks)[0] ?? null
  const today = links.data?.days?.[links.data.days.length - 1]?.clicks ?? 0

  return (
    <div className="page">
      <PageHead
        title="Links"
        lede="One page holds every link you share. Each link counts its own clicks. Nothing here changes Fanvue."
        actions={
          <>
            <Btn
              variant="line"
              icon={<RefreshCw size={14} />}
              onClick={() => {
                links.reload()
                tracking.reload()
              }}
            >
              Refresh
            </Btn>
            {url ? (
              <Btn variant="primary" icon={<ExternalLink size={14} />} onClick={() => window.open(url, '_blank')}>
                Open the page
              </Btn>
            ) : null}
          </>
        }
      />

      {notice ? (
        <p className="hint" style={{ color: notice.tone === 'ok' ? 'var(--jade)' : 'var(--rouge-bright)' }}>
          {notice.text}
        </p>
      ) : null}

      <div className="split">
        <div className="stack stack--lg">
          <Panel
            title="Your link page"
            hint="The name, the words and the address a fan sees."
            actions={<Badge tone={url ? 'jade' : 'quiet'}>{url ? 'Live on this machine' : 'No address'}</Badge>}
          >
            <div className="stack">
              <Field label="Page title" hint="The name at the top of the page.">
                <input
                  className="input"
                  value={page.title}
                  placeholder="Your creator name"
                  onChange={(e) => setPage({ ...page, title: e.target.value })}
                />
              </Field>
              <Field label="One line about you" hint="Up to 300 characters. Leave it empty to hide it.">
                <textarea
                  className="input"
                  rows={2}
                  value={page.bio}
                  onChange={(e) => setPage({ ...page, bio: e.target.value })}
                />
              </Field>
              <Field
                label="Address"
                hint="Letters, numbers and dashes. The page opens at /l/ plus this word."
              >
                <div className="row">
                  <span className="meta">/l/</span>
                  <input
                    className="input"
                    value={page.slug}
                    placeholder={links.data?.page.handle ?? 'my-links'}
                    onChange={(e) => setPage({ ...page, slug: e.target.value })}
                  />
                </div>
              </Field>
              {url ? (
                <div className="row row--between" style={{ gap: 8 }}>
                  <span className="mono" style={{ fontSize: 12, wordBreak: 'break-all' }}>
                    {url}
                  </span>
                  <Btn size="sm" variant="line" icon={<Copy size={13} />} onClick={copy}>
                    {copied ? 'Copied' : 'Copy'}
                  </Btn>
                </div>
              ) : null}
              <div className="row">
                <Btn variant="primary" onClick={persistPage} disabled={saving === 'page'}>
                  {saving === 'page' ? 'Saving…' : 'Save the page'}
                </Btn>
              </div>
            </div>
          </Panel>

          <Panel
            title={`Links on the page: ${items.length}`}
            hint="A fan taps one link and lands on the address it holds. The tap is counted here."
            actions={<Badge tone="quiet">{totalItems} taps</Badge>}
          >
            <ApiNotice loading={links.loading} error={links.error} reload={links.reload} what="the link page" />

            {items.length === 0 ? (
              <Empty
                title="No link yet"
                body="Add your Fanvue page, your socials, or a free trial link. Each one gets its own count."
              />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Link</th>
                    <th>Taps</th>
                    <th>Last tap</th>
                    <th>On</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id || `${item.url}-${index}`}>
                      <td>
                        <div className="table__cell">
                          <div>
                            <div className="table__name">{item.label || hostOf(item.url)}</div>
                            <div className="table__sub" style={{ wordBreak: 'break-all' }}>
                              {item.url}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="table__name">{item.clicks}</td>
                      <td className="table__sub">{item.lastClickAt ? timeAgo(item.lastClickAt) : 'no tap yet'}</td>
                      <td>
                        <Switch
                          checked={item.on}
                          onChange={(on) =>
                            persistItems(items.map((entry) => (entry.id === item.id ? { ...entry, on } : entry)))
                          }
                        />
                      </td>
                      <td>
                        <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          <button
                            className="btn btn--ghost btn--icon"
                            aria-label="Move up"
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            className="btn btn--ghost btn--icon"
                            aria-label="Move down"
                            disabled={index === items.length - 1}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            className="btn btn--ghost btn--icon"
                            aria-label="Edit link"
                            onClick={() => {
                              setEditing(item)
                              setEditDraft({ label: item.label, url: item.url })
                            }}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            className="btn btn--ghost btn--icon btn--danger"
                            aria-label="Delete link"
                            onClick={() => persistItems(items.filter((entry) => entry.id !== item.id))}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div className="row" style={{ marginTop: 12, gap: 8 }}>
              <input
                className="input"
                placeholder="Label, for example Fanvue page"
                aria-label="Link label"
                value={draft.label}
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              />
              <input
                className="input"
                placeholder="https://"
                aria-label="Link address"
                value={draft.url}
                onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') add()
                }}
              />
              <Btn
                variant="line"
                icon={<Plus size={14} />}
                onClick={add}
                disabled={saving === 'items' || !draft.url.trim()}
              >
                Add
              </Btn>
            </div>
            <p className="hint" style={{ marginTop: 8 }}>
              A page holds up to 25 links.
            </p>
          </Panel>

          <Panel title="How the page looks" hint="A plain preview. The real page fills the screen of a phone.">
            <div
              style={{
                maxWidth: 360,
                margin: '0 auto',
                padding: 18,
                borderRadius: 16,
                border: '1px solid var(--line-soft)',
                background: 'var(--ink-750)',
              }}
            >
              <div className="section-title" style={{ fontSize: 17, marginBottom: 4 }}>
                {page.title || links.data?.page.handle || 'Your name'}
              </div>
              {page.bio ? (
                <p className="hint" style={{ marginTop: 0, whiteSpace: 'pre-wrap' }}>
                  {page.bio}
                </p>
              ) : null}
              <div className="stack stack--sm" style={{ marginTop: 12 }}>
                {items.filter((item) => item.on).length === 0 ? (
                  <p className="hint" style={{ margin: 0 }}>
                    No link is on the page yet.
                  </p>
                ) : (
                  items
                    .filter((item) => item.on)
                    .map((item) => (
                      <div
                        key={item.id || item.url}
                        style={{
                          padding: '10px 13px',
                          borderRadius: 10,
                          background: 'var(--rouge-wash)',
                          border: '1px solid var(--line-soft)',
                          fontSize: 13,
                          fontWeight: 500,
                        }}
                      >
                        {item.label || hostOf(item.url)}
                      </div>
                    ))
                )}
              </div>
            </div>
          </Panel>
        </div>

        <div className="stack stack--lg">
          <Panel
            title="Taps, last 7 days"
            hint="Taps on your links. Page visits are counted apart."
            actions={<Badge tone="jade">{today} today</Badge>}
          >
            <Bars
              data={(links.data?.days ?? []).map((d) => d.clicks)}
              labels={(links.data?.days ?? []).map((d) => d.day.slice(5))}
              accentLast
              height={84}
            />
            <div style={{ marginTop: 12 }}>
              <KV k="Taps on links" v={totalItems} />
              <KV k="Visits to the page" v={links.data?.views ?? 0} />
              <KV k="Best link" v={best && best.clicks > 0 ? `${best.label} · ${best.clicks}` : 'no tap yet'} />
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              A visit to the page does not count as a tap. Open the page from here and the visit count goes up.
            </p>
          </Panel>

          <Panel
            title="Fanvue tracking links"
            hint="Made on Fanvue. This console reads the clicks and the fans each link brought."
            actions={<Badge tone={rows.length ? 'jade' : 'quiet'}>{rows.length} links</Badge>}
          >
            {missingScope ? null : (
              <ApiNotice
                loading={tracking.loading}
                error={tracking.error}
                reload={tracking.reload}
                what="Fanvue tracking links"
              />
            )}

            {missingScope ? (
              <p className="hint" style={{ color: 'var(--gilt)' }}>
                Add <span className="mono">read:tracking_links</span> to <span className="mono">.env</span>, allow
                it on the Fanvue app, then connect again. The link page above keeps working meanwhile.
              </p>
            ) : null}

            {!tracking.error && rows.length === 0 ? (
              <Empty
                title="No tracking link on Fanvue yet"
                body="Make one on Fanvue for each place you post. Fanvue then shows which place brings fans, and this panel reads it."
              />
            ) : null}

            {rows.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Link</th>
                    <th>Taps</th>
                    <th>New fans</th>
                    <th>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const share = trackingUrl(links.data?.page.handle ?? null, row)
                    return (
                      <tr key={row.uuid}>
                        <td>
                          <div className="table__cell">
                            <Link2 size={13} />
                            <div>
                              <div className="table__name">{row.name}</div>
                              <div className="table__sub">
                                {row.externalSocialPlatform ?? 'other'} ·{' '}
                                {share ? (
                                  <a href={share} target="_blank" rel="noreferrer">
                                    {row.linkUrl}
                                  </a>
                                ) : (
                                  row.linkUrl
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="table__name">{row.clicks}</td>
                        <td className="table__sub">
                          {row.engagement?.acquiredSubscribers ?? 0} subscribers ·{' '}
                          {row.engagement?.acquiredFollowers ?? 0} followers
                        </td>
                        <td className="table__sub">{usd(row.earnings?.totalNet ?? null) ?? '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : null}
          </Panel>

          <Panel title="How to use the link system" hint="Three rules that keep the numbers honest.">
            <div className="stack stack--sm">
              <KV k="One link for each place" v="Instagram bio, TikTok teaser, a shoutout. Then you see which one works." />
              <KV k="Keep Fanvue out of the caption" v="Post the link page in your bio, not a bare Fanvue link." />
              <KV k="Read taps, then fans" v="A tap is interest. A fan is money. Compare the two." />
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              This page lives on this machine only. To share it with fans, the app must run on a public address.
            </p>
          </Panel>
        </div>
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit link"
        hint="The label is what the fan reads. The address is where the tap goes."
        footer={
          <>
            <Btn onClick={() => setEditing(null)}>Cancel</Btn>
            <Btn
              variant="primary"
              onClick={() => {
                if (!editing) return
                if (!/^https?:\/\//i.test(editDraft.url.trim())) {
                  setNotice({ tone: 'bad', text: 'A link needs an address that starts with http:// or https://.' })
                  return
                }
                persistItems(
                  items.map((entry) =>
                    entry.id === editing.id
                      ? { ...entry, label: editDraft.label.trim(), url: editDraft.url.trim() }
                      : entry,
                  ),
                )
                setEditing(null)
              }}
            >
              Save link
            </Btn>
          </>
        }
      >
        <div className="stack">
          <Field label="Label">
            <input
              className="input"
              value={editDraft.label}
              onChange={(e) => setEditDraft({ ...editDraft, label: e.target.value })}
            />
          </Field>
          <Field label="Address">
            <input
              className="input"
              value={editDraft.url}
              onChange={(e) => setEditDraft({ ...editDraft, url: e.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
