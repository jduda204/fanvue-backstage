import { useState } from 'react'
import { ArrowUpRight, Info, Trophy } from 'lucide-react'
import {
  Avatar,
  Badge,
  Bars,
  Btn,
  KV,
  Meter,
  PageHead,
  Panel,
  Seg,
  Stat,
} from '../components/ui'
import {
  funnel,
  money,
  num,
  posts,
  revenue,
  revenueDays,
  revenueLabels,
  topFans,
} from '../data'
import { useFanvueAuth } from '../auth'
import { ApiNotice } from '../components/ApiNotice'
import { useLive, usd, type ChatList, type PostList } from '../live'
import { go } from '../nav'

type RangeKey = '7' | '14' | '30'

const RANGES: Record<
  RangeKey,
  {
    gross: number
    momentum: number
    best: string
    bestValue: number
    reversals: number
    reversalValue: number
    pace: number
  }
> = {
  '7': {
    gross: 5_713,
    momentum: 18,
    best: 'Dec 10',
    bestValue: 1_046,
    reversals: 3,
    reversalValue: 126,
    pace: 24_918,
  },
  '14': {
    gross: 9_592,
    momentum: 22,
    best: 'Dec 10',
    bestValue: 1_046,
    reversals: 5,
    reversalValue: 198,
    pace: 24_918,
  },
  '30': {
    gross: 24_918,
    momentum: 31,
    best: 'Dec 6',
    bestValue: 1_284,
    reversals: 9,
    reversalValue: 341,
    pace: 24_918,
  },
}

const FEE_RATE = 0.15

const attribution = [
  { who: 'AI chats', amount: 15_020, note: 'Replies, offers and scripts that ran without you' },
  { who: 'You', amount: 3_880, note: 'Chats you took over by hand' },
  { who: 'Chatters', amount: 2_280, note: 'Chats Nia and Sol answered in the team inbox' },
]

const cancellations = [
  { reason: 'No reason given', count: 10 },
  { reason: 'Price', count: 9 },
  { reason: 'Content came too slowly', count: 7 },
  { reason: 'Found another creator', count: 5 },
]

const postedPosts = posts.filter((p) => p.state === 'posted')

export default function Analytics() {
  const [range, setRange] = useState<RangeKey>('14')
  const { state: fanvue } = useFanvueAuth()

  const r = RANGES[range]
  const fees = Math.round(r.gross * FEE_RATE)
  const net = r.gross - fees
  const netRevenue = revenue.net
  const cancelTotal = cancellations.reduce((sum, c) => sum + c.count, 0)
  const topSpend = topFans.reduce((sum, f) => sum + f.spend, 0)

  /* The live side of this page reads only what Fanvue returns. The post tips
     are cents, so usd() turns them into dollars. */
  const livePosts = useLive<PostList>('/api/posts?size=50')
  const liveChats = useLive<ChatList>('/api/chats?size=50')
  const tipped = (livePosts.data?.data ?? []).filter((p) => (p.tips?.totalGross ?? 0) > 0)
  const tipTotal = tipped.reduce((sum, p) => sum + (p.tips?.totalGross ?? 0), 0)
  const topLive = (liveChats.data?.data ?? []).filter((c) => c.user.isTopSpender).slice(0, 5)

  return (
    <div className="page">
      <PageHead
        title="Analytics"
        lede="Net revenue after Fanvue fees, counted by this app. An unlock counts within 1 day of a send, a repurchase within 14 days, and assisted revenue within 7 days."
        actions={
          <>
            <Seg
              value={range}
              onChange={setRange}
              options={[
                { value: '7', label: '7d' },
                { value: '14', label: '14d' },
                { value: '30', label: '30d' },
              ]}
            />
            {fanvue?.connected ? (
              <Badge tone="jade">
                {fanvue.profile?.name ?? fanvue.profile?.handle ?? 'Connected account'}
              </Badge>
            ) : (
              <Badge tone="quiet">No account connected</Badge>
            )}
          </>
        }
      />

      <div className="stack stack--lg">
        <section className="panel">
          <div className="statgrid">
            <Stat
              label={`Gross, last ${range} days`}
              value={money(r.gross, true)}
              note={
                <>
                  <ArrowUpRight size={12} /> <b>+{r.momentum}%</b> vs the week before
                </>
              }
            />
            <Stat label="Fanvue fees" value={money(fees, true)} note="15% of gross" />
            <Stat label="Net" value={money(net, true)} note="What reached the account" />
            <Stat
              label="Reversals"
              value={num(r.reversals)}
              note={`${money(r.reversalValue)} refunded or charged back`}
            />
          </div>
        </section>

        <div className="grid grid--4">
          <Panel>
            <Stat label="Best day" small value={money(r.bestValue, true)} note={r.best} />
          </Panel>
          <Panel>
            <Stat label="30 day pace" small value={money(r.pace, true)} note="At this rate to Dec 31" />
          </Panel>
          <Panel>
            <Stat
              label="Unlock rate"
              small
              value={`${revenue.unlockRate}%`}
              note={`${num(revenue.ppvSales)} paid unlocks`}
            />
          </Panel>
          <Panel>
            <Stat
              label="AI impact"
              small
              value={`${Math.round(revenue.aiShare * 100)}%`}
              note="Share of net revenue from AI chats"
            />
          </Panel>
        </div>

        <Panel
          title="Impact from Fanvue"
          hint="What Fanvue reports for posts, and the fans it marks as top spenders"
          actions={
            <Badge tone={fanvue?.connected ? 'jade' : 'quiet'}>
              {fanvue?.connected ? 'Live' : 'Not connected'}
            </Badge>
          }
          foot={
            <span>
              Per-message attribution needs a revenue figure on each message. Fanvue does not return one, so
              this panel stays empty instead of showing a guess.
            </span>
          }
        >
          <ApiNotice
            loading={livePosts.loading}
            error={livePosts.error}
            reload={livePosts.reload}
            what="post tips"
          />

          <div className="statgrid">
            <Stat
              label="Tips on posts"
              value={tipTotal ? (usd(tipTotal) ?? '—') : 'none returned'}
              note="From Fanvue, all returned posts"
            />
            <Stat
              label="Posts with tips"
              value={num(tipped.length)}
              note={`${num(livePosts.data?.data?.length ?? 0)} posts returned`}
            />
            <Stat label="Per message" value="not returned" note="No revenue field on a message" />
          </div>

          {tipped.length ? (
            <table className="table" style={{ marginTop: 12 }}>
              <thead>
                <tr>
                  <th>Post</th>
                  <th className="num">Tips</th>
                  <th className="num">Gross</th>
                </tr>
              </thead>
              <tbody>
                {tipped.slice(0, 6).map((p) => (
                  <tr key={p.uuid}>
                    <td>
                      <div className="table__name">
                        {p.text?.slice(0, 70) || 'Post without text'}
                      </div>
                      <div className="table__sub">
                        {p.createdAt
                          ? new Date(p.createdAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })
                          : 'date not returned'}
                      </div>
                    </td>
                    <td className="num">{num(p.tips.count)}</td>
                    <td className="num" style={{ color: 'var(--gilt)' }}>
                      {usd(p.tips.totalGross) ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="hint" style={{ marginTop: 12 }}>
              No post has a tip in the answer from Fanvue. Nothing is listed until one does.
            </p>
          )}

          <hr className="rule" />
          <div className="row row--between" style={{ marginBottom: 6 }}>
            <span className="section-title" style={{ fontSize: 13 }}>
              Top spenders, from live chats
            </span>
            <Btn size="sm" variant="line" onClick={() => go('fans')}>
              Open Fans
            </Btn>
          </div>
          <ApiNotice
            loading={liveChats.loading}
            error={liveChats.error}
            reload={liveChats.reload}
            what="fans"
          />
          {topLive.length ? (
            topLive.map((c) => {
              const name = c.user.displayName || c.user.nickname || c.user.handle
              return (
                <div key={c.user.uuid} className="row row--between" style={{ padding: '5px 0' }}>
                  <div className="row" style={{ gap: 8 }}>
                    <Avatar name={name} size="sm" />
                    <div>
                      <div style={{ fontSize: 13 }}>{name}</div>
                      <div className="meta">@{c.user.handle}</div>
                    </div>
                  </div>
                  <Badge tone="jade">Top spender</Badge>
                </div>
              )
            })
          ) : (
            <p className="hint">Fanvue marks no fan as a top spender right now.</p>
          )}
        </Panel>

        <div className="split">
          <Panel
            title="Revenue, 14 days"
            hint="Daily gross. The chart stays on 14 days; the figures above follow the range you pick."
            actions={<Badge tone="gilt">Today {money(revenue.today, true)}</Badge>}
            foot={
              <>
                <span>Nov 27 comes in at {money(412)}</span>
                <span className="spacer" />
                <span>Every bar is a day of gross revenue</span>
              </>
            }
          >
            <Bars
              data={revenueDays}
              labels={revenueLabels}
              accentLast
              height={150}
              format={(n) => money(n)}
            />
            <div className="row" style={{ marginTop: 14, gap: 18 }}>
              <span className="meta">Best day in the fortnight: {money(1_046)} on Dec 10</span>
              <span className="meta">Average {money(685)} a day</span>
            </div>
          </Panel>

          <Panel
            title="Who earned it"
            hint="Net revenue, last 30 days"
            foot={
              <span>
                <Info size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                Counted by the app from chat activity, not by Fanvue.
              </span>
            }
          >
            <div className="stack">
              {attribution.map((a) => {
                const pct = Math.round((a.amount / netRevenue) * 100)
                return (
                  <div key={a.who} className="stack stack--sm">
                    <div className="row row--between">
                      <span className="section-title" style={{ fontSize: 13 }}>
                        {a.who}
                      </span>
                      <span className="num" style={{ color: 'var(--gilt)' }}>
                        {money(a.amount, true)} · {pct}%
                      </span>
                    </div>
                    <Meter value={pct} tone={a.who === 'AI chats' ? undefined : 'gilt'} />
                    <p className="hint">{a.note}</p>
                  </div>
                )
              })}
            </div>
            <hr className="rule" />
            <KV k="Net total" v={money(netRevenue, true)} />
            <KV k="AI cost of that revenue" v="$61.40" />
            <KV k="Return per AI dollar" v="244x" />
          </Panel>
        </div>

        <div className="split">
          <Panel
            title="Where fans drop off"
            hint="Mass DM and chat funnel, last 30 days"
            actions={<Badge tone="jade">{num(funnel[3].value)} paid</Badge>}
          >
            <table className="table">
              <thead>
                <tr>
                  <th>Stage</th>
                  <th className="num">Fans</th>
                  <th className="num">From the step before</th>
                  <th style={{ width: '30%' }}>Reach</th>
                </tr>
              </thead>
              <tbody>
                {funnel.map((f, i) => {
                  const pct = i === 0 ? 100 : (f.value / funnel[i - 1].value) * 100
                  return (
                    <tr key={f.stage}>
                      <td className="table__name">{f.stage}</td>
                      <td className="num">{num(f.value)}</td>
                      <td className="num" style={{ color: 'var(--text-faint)' }}>
                        {i === 0 ? 'start' : `${pct.toFixed(1)}%`}
                      </td>
                      <td>
                        <Meter value={(f.value / funnel[0].value) * 100} tone={i === 3 ? 'gilt' : 'jade'} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="hint" style={{ marginTop: 12 }}>
              6.3% of fans who got a DM bought something. The biggest loss is between the reply and the
              first offer, where 60.6% stop.
            </p>
          </Panel>

          <Panel
            title="Why subscribers left"
            hint={`${cancelTotal} cancellations in November and December`}
            foot={
              <>
                <span>Renewal rate 87.4%</span>
                <span className="spacer" />
                <span>Fanvue sends the reason fans pick</span>
              </>
            }
          >
            <div className="stack">
              {cancellations.map((c) => (
                <div key={c.reason} className="stack stack--sm">
                  <div className="row row--between">
                    <span style={{ fontSize: 13 }}>{c.reason}</span>
                    <span className="num meta">
                      {c.count} · {Math.round((c.count / cancelTotal) * 100)}%
                    </span>
                  </div>
                  <Meter value={(c.count / cancelTotal) * 100} tone="gilt" />
                </div>
              ))}
            </div>
            <p className="hint" style={{ marginTop: 12 }}>
              Price is the reason you can act on. The three fans who left over price had all been offered
              a $48 or higher bundle first.
            </p>
          </Panel>
        </div>

        <Panel
          title="Posts"
          hint="Every post that went out in December, with what it earned"
          actions={<Btn size="sm" variant="line" onClick={() => go('posting')}>Open calendar</Btn>}
          flush
        >
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Post</th>
                <th>Audience</th>
                <th className="num">Likes</th>
                <th className="num">Comments</th>
                <th className="num">Revenue</th>
                <th>Tariff</th>
              </tr>
            </thead>
            <tbody>
              {postedPosts.map((p) => (
                <tr key={p.id}>
                  <td className="num" style={{ color: 'var(--text-faint)' }}>
                    Dec {p.day} · {p.time}
                  </td>
                  <td>
                    <div className="row">
                      <span className="table__name">{p.title}</span>
                      {p.byAI ? <Badge tone="quiet">AI</Badge> : null}
                    </div>
                  </td>
                  <td className="meta">{p.audience}</td>
                  <td className="num">{num(p.likes ?? 0)}</td>
                  <td className="num">{num(p.comments ?? 0)}</td>
                  <td className="num">{p.revenue ? money(p.revenue) : '—'}</td>
                  <td className="meta">{p.price ? `${money(p.price)} PPV` : 'Free'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <div className="split">
          <Panel
            title="Top fans"
            hint="By gross spend this month"
            flush
            foot={<span>{money(topSpend)} from these five. 34% of the month came from 1.6% of fans.</span>}
          >
            <table className="table">
              <thead>
                <tr>
                  <th>Fan</th>
                  <th className="num">Spend</th>
                  <th className="num">Messages</th>
                  <th className="num">Per message</th>
                </tr>
              </thead>
              <tbody>
                {topFans.map((f) => (
                  <tr key={f.name}>
                    <td>
                      <div className="table__cell">
                        <Avatar name={f.name} size="sm" />
                        <span className="table__name">{f.name}</span>
                      </div>
                    </td>
                    <td className="num">{money(f.spend)}</td>
                    <td className="num">{num(f.messages)}</td>
                    <td className="num" style={{ color: 'var(--text-faint)' }}>
                      {money(f.spend / f.messages)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel
            title="Not on this page"
            hint="Two numbers need something this install cannot have"
            actions={<Trophy size={14} style={{ color: 'var(--text-faint)' }} />}
          >
            <div className="stack">
              <div>
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Creator league leaderboard</span>
                  <Badge tone="quiet">Out of scope</Badge>
                </div>
                <p className="hint">
                  Ranking you against other creators needs one shared service with everyone signed in. A
                  single install can only see your own numbers.
                </p>
              </div>
              <hr className="rule" />
              <div>
                <div className="row row--between">
                  <span style={{ fontSize: 13 }}>Vault price index</span>
                  <Badge tone="quiet">Out of scope</Badge>
                </div>
                <p className="hint">
                  Market price by tag needs sales from many creators. Here it would only repeat your own
                  sales, so it is left out.
                </p>
              </div>
              <Btn size="sm" variant="line" onClick={() => go('coverage')}>
                See the full feature map
              </Btn>
            </div>
          </Panel>
        </div>

        <p className="hint">
          All figures are mock data for the prototype. The numbers do not come from Fanvue.
        </p>
      </div>
    </div>
  )
}
