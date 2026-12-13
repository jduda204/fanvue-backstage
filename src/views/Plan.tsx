import { useEffect, useState } from 'react'
import { Check, Copy, CreditCard, Users } from 'lucide-react'
import { Badge, Btn, KV, Meter, PageHead, Panel } from '../components/ui'
import { apiGet, type AccountsBody } from '../live'
import { go } from '../nav'

/* What each plan gives. The price is always on Fanvue, so this page never
   shows one: a stale price here would be wrong the moment it changes. */
const TIERS = [
  {
    name: 'Free',
    seats: '1',
    engines: 'Gen 2',
    credits: 'Free replies, then a share of AI sales',
    line: 'Pay only when the AI closes a sale.',
  },
  {
    name: 'Pro',
    seats: '1',
    engines: 'Gen 2, Gen 2 Pro, Gen 3 Ultra',
    credits: 'Monthly credit allowance',
    line: 'One account and the pro engines.',
  },
  {
    name: 'Elite',
    seats: '3',
    engines: 'Gen 2, Gen 2 Pro, Gen 3 Ultra',
    credits: 'Monthly credit allowance',
    line: 'Three accounts in one workspace.',
  },
  {
    name: 'Ultimate',
    seats: '5',
    engines: 'Gen 2, Gen 2 Pro, Gen 3 Ultra',
    credits: 'Monthly credit allowance',
    line: 'Five accounts and the top limits.',
  },
  {
    name: 'Mastermind',
    seats: '5',
    engines: 'All, on your own AI key',
    credits: 'Your key, so no reply credits',
    line: 'Bring your own AI key. Reply credits are not used.',
  },
]

/* Three pools, spent in this order. The figures are an example of a new
   install, not this account's balance. */
const POOLS = [
  {
    name: 'Monthly allowance',
    used: 860,
    total: 1200,
    note: 'Arrives with the plan and is spent first.',
  },
  {
    name: 'Rollover',
    used: 0,
    total: 2400,
    note: 'Unused credits roll over at renewal, up to twice the allowance.',
  },
  {
    name: 'Credit Bank',
    used: 120,
    total: 500,
    note: 'Top-ups and gifts. Spent last, and they never expire.',
  },
]

export default function Plan() {
  const [seats, setSeats] = useState<AccountsBody | null>(null)
  const [seatsError, setSeatsError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let live = true
    apiGet<AccountsBody>('/api/accounts')
      .then((body) => {
        if (!live) return
        setSeats(body)
        setSeatsError(null)
      })
      .catch(() => {
        if (!live) return
        setSeats(null)
        setSeatsError('The API server did not answer, so the seats cannot be counted.')
      })
    return () => {
      live = false
    }
  }, [])

  const left = POOLS.reduce((sum, pool) => sum + (pool.total - pool.used), 0)

  const copyReferral = () => {
    navigator.clipboard?.writeText('').catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="page">
      <PageHead
        title="Plan"
        lede="The plans, the credits and the seats this console knows about. A plan and its credits are bought on Fanvue, not here."
        actions={
          <Badge tone="quiet">
            <CreditCard size={11} /> Billed on Fanvue
          </Badge>
        }
      />

      <div className="stack stack--lg">
        <Panel
          title="Plans"
          hint="The plan decides the seats, the engines and the monthly credits."
          actions={<Badge tone="gilt">Price on Fanvue</Badge>}
          flush
          foot={
            <span>
              Every plan and every top-up is paid on Fanvue. This console never sees a card and charges nothing.
            </span>
          }
        >
          <table className="table">
            <thead>
              <tr>
                <th>Plan</th>
                <th className="num">Seats</th>
                <th>Engines</th>
                <th>Replies</th>
                <th>The difference</th>
              </tr>
            </thead>
            <tbody>
              {TIERS.map((tier) => (
                <tr key={tier.name}>
                  <td>
                    <div className="table__name">{tier.name}</div>
                    <div className="table__sub">Price on Fanvue</div>
                  </td>
                  <td className="num">{tier.seats}</td>
                  <td className="meta">{tier.engines}</td>
                  <td className="meta">{tier.credits}</td>
                  <td className="table__sub">{tier.line}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <div className="split">
          <Panel
            title="Credits"
            hint="Three pools, spent in order. The figures below are an example, not this account."
            actions={<Badge tone="quiet">Example</Badge>}
          >
            <div className="stack">
              {POOLS.map((pool) => {
                const pct = Math.round((pool.used / pool.total) * 100)
                return (
                  <div key={pool.name} className="stack stack--sm">
                    <div className="row row--between">
                      <span className="section-title" style={{ fontSize: 13 }}>
                        {pool.name}
                      </span>
                      <span className="num meta">
                        {pool.total - pool.used} left of {pool.total}
                      </span>
                    </div>
                    <Meter value={pct} tone={pool.name === 'Credit Bank' ? 'gilt' : undefined} />
                    <p className="hint">{pool.note}</p>
                  </div>
                )
              })}
            </div>
            <hr className="rule" />
            <KV k="All pools together" v={`${left} credits`} />
            <p className="hint" style={{ marginTop: 8 }}>
              A reply, a photo the AI reads and a piece of fan memory each use credits. Syncing and browsing are
              free.
            </p>
          </Panel>

          <div className="stack">
            <Panel
              title="Seats"
              hint="Fanvue accounts this install can read"
              actions={
                <Badge tone={seats?.count ? 'jade' : 'quiet'}>
                  <Users size={11} /> {seats?.count ?? 0}
                </Badge>
              }
            >
              {seats?.count ? (
                <div className="stack stack--sm">
                  {seats.accounts.map((a, i) => (
                    <div key={a.key} className="row row--between" style={{ padding: '4px 0' }}>
                      <div>
                        <div style={{ fontSize: 13 }}>{a.name ?? 'Name not returned'}</div>
                        <div className="meta">{a.handle ? `@${a.handle}` : 'Handle not returned'}</div>
                      </div>
                      <Badge tone={a.primary ? 'solid' : 'quiet'}>Seat {i + 1}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="hint" style={{ margin: 0 }}>
                  No Fanvue account is connected. Connect one in Settings to fill seat 1.
                </p>
              )}
              {seatsError ? (
                <p className="hint" style={{ color: 'var(--rouge)', marginTop: 8 }}>
                  {seatsError}
                </p>
              ) : null}
              <div className="row" style={{ marginTop: 12 }}>
                <Btn size="sm" variant="line" onClick={() => go('settings')}>
                  Open Settings
                </Btn>
              </div>
            </Panel>

            <Panel
              title="Referrals"
              hint="Invite another creator and earn from the plans they buy"
              actions={<Badge tone="quiet">Not wired</Badge>}
            >
              <div className="row" style={{ gap: 8 }}>
                <input
                  className="input input--sm"
                  value=""
                  placeholder="Your link appears when accounts exist"
                  readOnly
                  aria-label="Referral link"
                />
                <Btn
                  size="sm"
                  variant="line"
                  icon={copied ? <Check size={12} /> : <Copy size={12} />}
                  onClick={copyReferral}
                  disabled
                >
                  {copied ? 'Copied' : 'Copy'}
                </Btn>
              </div>
              <p className="hint" style={{ marginTop: 8 }}>
                Referral tracking needs an account system on a server. This install is one console on one
                machine, so the button stays off.
              </p>
            </Panel>
          </div>
        </div>

        <p className="hint">
          Credits on this page are an example. The real balance comes from Fanvue, and this console does not
          read it yet.
        </p>
      </div>
    </div>
  )
}
