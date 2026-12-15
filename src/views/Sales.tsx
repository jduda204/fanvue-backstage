import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Info,
  Plus,
  Sparkles,
  Ticket,
  Wand2,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Btn,
  Drawer,
  Field,
  KV,
  Meter,
  PageHead,
  Panel,
  Pills,
  Seg,
  Switch,
  Tabs,
} from '../components/ui'
import { art, drops, fans, money, num, offers, vaultItems, type Offer } from '../data'
import { go } from '../nav'

type Tab = 'offers' | 'drops' | 'menu'
type Layout = 'full' | 'compact'

const strategies: { key: string; label: string; note: string }[] = [
  {
    key: 'adaptive',
    label: 'Adaptive',
    note: 'Reads the last four messages before it decides. Slow chats get a teaser, quick replies get the price.',
  },
  {
    key: 'balanced',
    label: 'Balanced',
    note: 'Two warm messages, then one offer. Used by default on fans in the Building stage.',
  },
  {
    key: 'warm',
    label: 'Warm then pitch',
    note: 'Four messages before any offer, longer than most fans wait. Highest unlock rate, fewest offers.',
  },
  {
    key: 'revenue',
    label: 'Intelligent revenue',
    note: 'Picks the item with the best record for fans at this spend level. Ignores chats that went quiet.',
  },
  {
    key: 'desire',
    label: 'Build desire',
    note: 'Holds the offer back until the fan asks twice. Works on VIP fans, stalls on new ones.',
  },
  {
    key: 'focused',
    label: 'Revenue focused',
    note: 'Shortest path to the offer. Good for a launch week, tiring over a month.',
  },
  {
    key: 'engagement',
    label: 'Engagement only',
    note: 'No offers at all. Keeps chats warm while you are away.',
  },
  {
    key: 'custom',
    label: 'Custom',
    note: 'Your own rules. The pitch rules on the persona page still apply.',
  },
]

const funnels = [
  {
    name: 'New subscriber to first buy',
    steps: ['Teaser frame', 'Free voice note', 'Kitchen set $22', 'Balcony clip $34'],
    paid: 41,
    revenue: 1_204,
  },
  {
    name: 'Lapsed fan return',
    steps: ['Opener', 'Archive drop $18', 'Studio set $40'],
    paid: 12,
    revenue: 480,
  },
  {
    name: 'VIP weekend',
    steps: ['Message', 'Pool clip $55', 'Dinner set $44'],
    paid: 9,
    revenue: 811,
  },
]

const fanPrice = (base: number, spend: number) => {
  const factor = spend >= 1_000 ? 1.2 : spend >= 300 ? 1.05 : spend > 0 ? 0.95 : 0.8
  return Math.round(base * factor)
}

export default function Sales() {
  const [tab, setTab] = useState<Tab>('offers')
  const [strategy, setStrategy] = useState('adaptive')
  const [editing, setEditing] = useState<Offer | null>(null)
  const [live, setLive] = useState<Record<string, boolean>>(
    Object.fromEntries(offers.map((o) => [o.id, o.state === 'Live'])),
  )
  const [tips, setTips] = useState(true)
  const [perFan, setPerFan] = useState(true)
  const [quoteFlat, setQuoteFlat] = useState('35')
  const [quoteMinute, setQuoteMinute] = useState('4')
  const [quoteMinimum, setQuoteMinimum] = useState('5')

  const current = strategies.find((s) => s.key === strategy) ?? strategies[0]
  const revenue = offers.reduce((sum, o) => sum + o.revenue, 0)
  const sold = offers.reduce((sum, o) => sum + o.sold, 0)
  const liveCount = Object.values(live).filter(Boolean).length
  const menuItems = vaultItems.filter((i) => i.price !== null).slice(0, 3)

  return (
    <div className="page">
      <PageHead
        title="Offers"
        lede="What the AI is allowed to sell while you sleep, and the rules it follows. Every price is in US dollars and set per fan."
        actions={
          <>
            <Btn variant="line" icon={<ArrowUpRight size={14} />} onClick={() => go('storefront')}>
              Storefront
            </Btn>
            <Btn variant="primary" icon={<Plus size={14} />} onClick={() => setEditing(offers[0])}>
              New offer
            </Btn>
          </>
        }
      />

      <div className="row row--between" style={{ marginBottom: 16 }}>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'offers', label: 'Offers', count: offers.length },
            { value: 'drops', label: 'Drops', count: drops.length },
            { value: 'menu', label: 'Price menu' },
          ]}
        />
        <span className="meta">
          {liveCount} of {offers.length} offers live · offers above $20 need your approval
        </span>
      </div>

      {tab === 'offers' ? (
        <div className="stack">
          <div className="panel">
            <div className="statgrid">
              <div className="stat">
                <span className="stat__label">Offer revenue, 30 days</span>
                <span className="stat__value">{money(revenue, true)}</span>
                <span className="stat__note">
                  <b>+18%</b> on last month
                </span>
              </div>
              <div className="stat">
                <span className="stat__label">Items sold</span>
                <span className="stat__value">{num(sold)}</span>
                <span className="stat__note">average {money(revenue / sold)} each</span>
              </div>
              <div className="stat">
                <span className="stat__label">Average unlock rate</span>
                <span className="stat__value">31%</span>
                <span className="stat__note">of fans who saw an offer</span>
              </div>
              <div className="stat">
                <span className="stat__label">Best seller</span>
                <span className="stat__value stat__value--sm">The Balcony Clip</span>
                <span className="stat__note">38 unlocked, 41% rate</span>
              </div>
            </div>
          </div>

          <div className="split">
            <div className="stack">
              <Panel
                title="Sales strategy"
                hint={`Current: ${current.label}. Applies to every chat without its own override.`}
              >
                <div className="stack stack--sm">
                  <Pills
                    value={strategy}
                    onChange={setStrategy}
                    options={strategies.map((s) => ({ value: s.key, label: s.label }))}
                  />
                  <p className="lede" style={{ fontSize: 13 }}>
                    {current.note}
                  </p>
                </div>
              </Panel>

              <Panel
                title="Offer templates"
                hint="Each one holds its own media and pitch. Edit a row to change the price or the teaser."
                actions={<Btn size="sm" variant="ghost" icon={<Wand2 size={13} />}>Auto-build</Btn>}
                flush
              >
                <table className="table">
                  <thead>
                    <tr>
                      <th>Offer</th>
                      <th className="num">Price</th>
                      <th className="num">Sold</th>
                      <th className="num">Revenue</th>
                      <th>Unlock rate</th>
                      <th>Live</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offers.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => setEditing(o)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <div className="table__cell">
                            <span
                              className="media__art grain"
                              style={{
                                background: art(Number(o.id.slice(2)) + 2),
                                width: 34,
                                height: 40,
                                borderRadius: 5,
                                flex: 'none',
                              }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div className="table__name">{o.name}</div>
                              <div className="table__sub">
                                {o.media} {o.media === 1 ? 'file' : 'files'} · {o.folder}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="num">{money(o.price)}</td>
                        <td className="num">{o.sold}</td>
                        <td className="num">{money(o.revenue, true)}</td>
                        <td style={{ minWidth: 116 }}>
                          <div className="row" style={{ gap: 7 }}>
                            <div style={{ width: 58 }}>
                              <Meter value={o.unlockRate} tone={o.unlockRate > 35 ? 'jade' : undefined} />
                            </div>
                            <span className="meta num">{o.unlockRate}%</span>
                          </div>
                        </td>
                        <td>
                          <span onClick={(e) => e.stopPropagation()}>
                            <Switch
                              checked={live[o.id]}
                              onChange={(v) => setLive({ ...live, [o.id]: v })}
                            />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>

              <div className="alert">
                <Info size={15} />
                <div>
                  Three offers are capped by the interest rule: the AI will not send locked media
                  until the fan asks for it. Two unlocked the balcony clip this week only after they
                  asked twice.
                </div>
              </div>
            </div>

            <div className="stack">
              <Panel
                title="Funnels"
                hint="Ordered media paths. Cheapest step first, one offer per step."
                actions={<Btn size="sm" variant="ghost">Edit</Btn>}
              >
                <div className="stack" style={{ gap: 18 }}>
                  {funnels.map((f) => (
                    <div key={f.name}>
                      <div className="row row--between" style={{ marginBottom: 7 }}>
                        <span style={{ fontSize: 13, fontWeight: 500 }}>{f.name}</span>
                        <Badge tone="quiet">{f.paid} paid</Badge>
                      </div>
                      <div className="stack" style={{ gap: 5 }}>
                        {f.steps.map((s, i) => (
                          <div className="row" key={s} style={{ gap: 8 }}>
                            <span className="kbd">{i + 1}</span>
                            <span style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>{s}</span>
                          </div>
                        ))}
                      </div>
                      <div className="meta" style={{ marginTop: 6 }}>
                        {money(f.revenue)} from {f.steps.length} steps
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel title="Per-fan pricing" hint="The same item costs more to a fan with a longer history.">
                <div className="stack stack--sm">
                  <Switch
                    checked={perFan}
                    onChange={setPerFan}
                    label="Adjust price by fan history"
                  />
                  <KV k="Never bought" v="80% of base" />
                  <KV k="Under $300 spent" v="95% of base" />
                  <KV k="Over $1,000 spent" v="120% of base" />
                  <p className="hint">
                    Starter pricing is capped at a $3 floor. Fans never see another fan's price.
                  </p>
                </div>
              </Panel>

              <Panel title="Ask for a tip" hint="Sent after a purchase, never before.">
                <div className="stack stack--sm">
                  <Switch checked={tips} onChange={setTips} label="Ask for a tip after a purchase" />
                  <p className="hint">
                    One ask per fan per 7 days, and only after a second purchase. $1,412 in tips this
                    month.
                  </p>
                </div>
              </Panel>

              <Panel title="Custom requests" hint="A quote for a request that no vault set matches">
                <div className="grid grid--2">
                  <Field label="Flat quote">
                    <div className="row" style={{ gap: 6 }}>
                      <span className="meta">$</span>
                      <input
                        className="input input--sm"
                        type="number"
                        min="3"
                        value={quoteFlat}
                        onChange={(e) => setQuoteFlat(e.target.value)}
                        aria-label="Flat quote in dollars"
                      />
                    </div>
                  </Field>
                  <Field label="Per minute">
                    <div className="row" style={{ gap: 6 }}>
                      <span className="meta">$</span>
                      <input
                        className="input input--sm"
                        type="number"
                        min="1"
                        value={quoteMinute}
                        onChange={(e) => setQuoteMinute(e.target.value)}
                        aria-label="Price per minute in dollars"
                      />
                    </div>
                  </Field>
                </div>
                <div className="row row--between" style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 13 }}>Shortest clip it will quote</span>
                  <div className="row" style={{ gap: 6 }}>
                    <input
                      className="input input--sm"
                      type="number"
                      min="1"
                      max="60"
                      style={{ width: 70 }}
                      value={quoteMinimum}
                      onChange={(e) => setQuoteMinimum(e.target.value)}
                      aria-label="Minimum minutes"
                    />
                    <span className="meta">minutes</span>
                  </div>
                </div>
                <p className="hint">
                  The quote is the flat figure, or the rate times the minutes agreed. Below the lowest
                  price in Settings the AI declines and moves the chat to you.
                </p>
              </Panel>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'drops' ? (
        <div className="split">
          <div className="stack">
            {drops.map((d, i) => (
              <Panel
                key={d.id}
                title={d.name}
                hint={d.audience}
                actions={<Badge tone={d.sent ? 'jade' : 'gilt'}>{d.sent ? 'Sent' : 'Queued'}</Badge>}
              >
                <div className="row row--top" style={{ gap: 16 }}>
                  <div
                    className="media__art grain"
                    style={{ background: art(i + 3), width: 92, height: 112, flex: 'none' }}
                  />
                  <div className="stack stack--sm" style={{ flex: 1 }}>
                    <div className="row" style={{ gap: 6 }}>
                      {[0, 1, 2].map((n) => (
                        <span
                          key={n}
                          style={{
                            width: 26,
                            height: 32,
                            borderRadius: 3,
                            background: art(i + n + 5),
                            border: '1px solid var(--line-soft)',
                          }}
                        />
                      ))}
                      <span className="meta">+{Math.max(0, d.items - 3)} more</span>
                    </div>
                    <KV k="Files in the drop" v={d.items} />
                    <KV k="Queued for" v={d.queued} />
                    <KV k="Fans reached" v={d.sent} />
                    <KV k="Revenue" v={money(d.revenue)} />
                  </div>
                </div>
              </Panel>
            ))}
          </div>

          <Stack>
            <Panel title="Why a drop is not sending" hint="Checked each time the rule runs.">
              <div className="stack stack--sm">
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Audience is empty</span>
                  <Badge tone="gilt">Waiting</Badge>
                </div>
                <p className="hint">
                  The VIP list has 22 fans, but 21 bought the year end set already. Never re-pitch
                  bought items.
                </p>
                <hr className="rule" />
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Minimum price not met</span>
                  <Badge tone="gilt">Blocked</Badge>
                </div>
                <p className="hint">
                  Offer is $2.50, below the $3.00 paid floor. Raise it or make it a free teaser.
                </p>
                <hr className="rule" />
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Ran once this cycle</span>
                  <Badge tone="quiet">Done</Badge>
                </div>
                <p className="hint">
                  December archive sent at 20:00 to 41 fans. Next cycle starts on Dec 21.
                </p>
              </div>
            </Panel>

            <Panel title="Drop rules" hint="One cycle, one reach.">
              <div className="stack stack--sm">
                <KV k="Engaged fans only" v="On" />
                <KV k="Minimum price" v="$3.00" />
                <KV k="Reach per cycle" v="150 fans" />
                <KV k="Run once" v="On" />
                <Btn variant="line" size="sm" icon={<Sparkles size={13} />}>
                  Build from vault
                </Btn>
              </div>
            </Panel>
          </Stack>
        </div>
      ) : null}

      {tab === 'menu' ? <PriceMenu items={menuItems} /> : null}

      {editing ? <OfferEditor offer={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

/* ------------------------------ price menu ------------------------------ */

function PriceMenu({ items }: { items: typeof vaultItems }) {
  const [fanId, setFanId] = useState(fans[0].id)
  const [layout, setLayout] = useState<Layout>('full')
  const fan = fans.find((f) => f.id === fanId) ?? fans[0]

  return (
    <div className="split">
      <div className="stack">
        <Panel
          title="What the fan sees"
          hint="Built from the vault, with this fan's own price on each item."
          actions={
            <Seg
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'full', label: 'Full' },
                { value: 'compact', label: 'Compact' },
              ]}
            />
          }
        >
          <div className="stack">
            <div
              className="msg msg--ai"
              style={{ alignSelf: 'flex-start', maxWidth: '88%', background: 'var(--ink-700)', borderColor: 'var(--line)' }}
            >
              here is what I have right now. say the word and I will send it over.
            </div>

            <div className="stack stack--sm">
              {items.map((item, i) => (
                <div
                  key={item.id}
                  className="row"
                  style={{
                    gap: 11,
                    padding: layout === 'full' ? 10 : 6,
                    border: '1px solid var(--line-soft)',
                    borderRadius: 8,
                    background: 'var(--ink-750)',
                  }}
                >
                  <span
                    className="media__art grain"
                    style={{
                      background: art(i + 1),
                      width: layout === 'full' ? 46 : 30,
                      height: layout === 'full' ? 54 : 36,
                      flex: 'none',
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{item.title}</div>
                    {layout === 'full' ? (
                      <div className="table__sub">{item.description.slice(0, 62)}…</div>
                    ) : null}
                  </div>
                  <span className="num" style={{ fontWeight: 500 }}>
                    {money(fanPrice(item.price ?? 0, fan.spend))}
                  </span>
                </div>
              ))}
            </div>

            <div className="row row--between">
              <span className="meta">
                Prices shown to {fan.name}. He spent {money(fan.spend)} so far.
              </span>
              <Btn size="sm" variant="primary">
                Send menu
              </Btn>
            </div>
          </div>
        </Panel>

        <Panel title="When it is sent" hint="Never on its own schedule.">
          <div className="stack stack--sm">
            <div className="row row--between">
              <span style={{ fontSize: 13 }}>Fan asks what is on offer</span>
              <Badge tone="live">Auto</Badge>
            </div>
            <p className="hint">
              The AI recognises a price question, or the phrase “what do you have”. It sends the menu
              once per chat per day.
            </p>
            <hr className="rule" />
            <div className="row row--between">
              <span style={{ fontSize: 13 }}>You send it by hand</span>
              <Badge tone="quiet">From the inbox</Badge>
            </div>
            <p className="hint">
              Manual sends skip the daily limit. The fan still pays on Fanvue, never in the chat.
            </p>
          </div>
        </Panel>
      </div>

      <div className="stack">
        <Panel title="Price check" hint="Base price and what this fan pays.">
          <div className="stack stack--sm">
            <Field label="Fan" htmlFor="menu-fan">
              <select
                id="menu-fan"
                className="select"
                value={fanId}
                onChange={(e) => setFanId(e.target.value)}
              >
                {fans.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {money(f.spend)} spent
                  </option>
                ))}
              </select>
            </Field>
            <div className="row" style={{ gap: 8 }}>
              <Avatar name={fan.name} size="sm" />
              <span className="meta">
                {fan.status} · {fan.stage} stage · {fan.messages} messages
              </span>
            </div>
            <KV k="Fan has bought" v={fan.spend > 0 ? 'Yes' : 'Never'} />
            <KV k="Starter price applies" v={fan.spend === 0 ? 'Yes, 80%' : 'No'} />
            <KV
              k="Menu total"
              v={money(items.reduce((s, i) => s + fanPrice(i.price ?? 0, fan.spend), 0))}
            />
          </div>
        </Panel>

        <Panel title="Layout" hint="Full shows a line of description. Compact shows the title and price.">
          <div className="stack stack--sm">
            <div className="row" style={{ gap: 8 }}>
              <Ticket size={14} style={{ color: 'var(--text-faint)' }} />
              <span className="meta">3 items maximum, cheapest first.</span>
            </div>
            <p className="hint">
              The menu never shows a file the fan already bought. If they bought everything, the AI
              says so and offers nothing.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  )
}

function Stack({ children }: { children: React.ReactNode }) {
  return <div className="stack">{children}</div>
}

/* ------------------------------ offer editor ------------------------------ */

function OfferEditor({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const [name, setName] = useState(offer.name)
  const [price, setPrice] = useState(offer.price)
  const [teaser, setTeaser] = useState(offer.teaser)
  const [interest, setInterest] = useState(true)
  const [noResend, setNoResend] = useState(true)
  const [starter, setStarter] = useState(false)
  const [cooldown, setCooldown] = useState('24 hours')
  const [media, setMedia] = useState<string[]>(
    vaultItems
      .filter((i) => i.folder === offer.folder)
      .slice(0, Math.max(1, offer.media))
      .map((i) => i.id),
  )

  const toggle = (id: string) =>
    setMedia((m) => (m.includes(id) ? m.filter((x) => x !== id) : m.length >= 12 ? m : [...m, id]))

  const priceOk = price >= 3 && price <= 500

  return (
    <Drawer
      open
      onClose={onClose}
      title="Edit offer"
      footer={
        <>
          <Btn variant="primary" onClick={onClose} disabled={!priceOk || media.length === 0}>
            Save offer
          </Btn>
          <Btn variant="line" onClick={onClose}>
            Pause
          </Btn>
          <span className="meta" style={{ marginLeft: 'auto', alignSelf: 'center' }}>
            {media.length} of 12 files
          </span>
        </>
      }
    >
      <div className="stack">
        <div className="row" style={{ gap: 10 }}>
          <span
            className="media__art grain"
            style={{ background: art(3), width: 54, height: 66, borderRadius: 6, flex: 'none' }}
          />
          <div>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{offer.name}</div>
            <div className="meta">
              {offer.sold} sold · {money(offer.revenue)} · {offer.unlockRate}% unlock
            </div>
          </div>
        </div>

        <hr className="rule" />

        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>

        <Field
          label="Price"
          hint={
            priceOk
              ? 'Paid items start at $3.00. Fans who never bought can get a starter price.'
              : 'Enter a price between $3 and $500.'
          }
        >
          <div className="row" style={{ gap: 8 }}>
            <span className="meta">$</span>
            <input
              className="input"
              type="number"
              min={3}
              max={500}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              style={{ maxWidth: 120 }}
            />
            <span className="meta">USD, paid on Fanvue</span>
          </div>
        </Field>

        <Field label="Teaser" hint="What the fan sees before paying. Leave empty for VIP-only offers.">
          <input className="input" value={teaser} onChange={(e) => setTeaser(e.target.value)} />
        </Field>

        <div>
          <div className="row row--between" style={{ marginBottom: 7 }}>
            <span className="field__label">Media in this offer</span>
            <span className="meta">up to 12 folders worth</span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            {vaultItems.slice(0, 12).map((item, i) => {
              const on = media.includes(item.id)
              return (
                <button
                  key={item.id}
                  className={`media${on ? ' is-selected' : ''}`}
                  onClick={() => toggle(item.id)}
                  aria-pressed={on}
                  aria-label={item.title}
                >
                  <span
                    className="media__art grain"
                    style={{ background: art(i + 1), aspectRatio: '1 / 1' }}
                  >
                    {on ? (
                      <span className="media__check">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    ) : null}
                    <span className="kind">{item.level}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <hr className="rule" />

        <div>
          <h3 className="section-title" style={{ marginBottom: 8 }}>
            Gating
          </h3>
          <div className="stack stack--sm">
            <Field label="Fan must have spent" hint="0 means any fan can buy this offer.">
              <select className="select" defaultValue="$0">
                <option>$0</option>
                <option>$20</option>
                <option>$50</option>
                <option>$100</option>
              </select>
            </Field>
            <div className="row row--between">
              <span style={{ fontSize: 13 }}>Require a folder first</span>
              <Badge tone="quiet">Off</Badge>
            </div>
            <div className="row row--between">
              <span style={{ fontSize: 13 }}>Require a tip first</span>
              <Badge tone="quiet">Off</Badge>
            </div>
          </div>
        </div>

        <hr className="rule" />

        <div>
          <h3 className="section-title" style={{ marginBottom: 8 }}>
            Safety limits
          </h3>
          <div className="stack stack--sm">
            <Switch
              checked={interest}
              onChange={setInterest}
              label="Require interest before locked media"
            />
            <Switch
              checked={noResend}
              onChange={setNoResend}
              label="Never resend content the fan bought"
            />
            <Field label="Cooldown after a refusal">
              <select className="select" value={cooldown} onChange={(e) => setCooldown(e.target.value)}>
                <option>12 hours</option>
                <option>24 hours</option>
                <option>3 days</option>
                <option>7 days</option>
              </select>
            </Field>
            <Switch checked={starter} onChange={setStarter} label="Starter price for fans who never bought" />
          </div>
        </div>

        <div className="alert">
          <Info size={15} />
          <div>
            This offer is above the $20 approval threshold. The AI can draft it in a chat, but it
            waits for you before it sends.
          </div>
        </div>
      </div>
    </Drawer>
  )
}
