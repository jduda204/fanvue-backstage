/* The plan each fan holds on Fanvue, and the level of AI reply it allows.
   Every value comes from the subscriber list on Fanvue. A fan who is not in
   that list is marked "No plan", never given a plan that was not returned.
   The level is this console's rule; it changes nothing on Fanvue. */

import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPost, ApiError, dayLabel, usd } from './live'

export type FanStatus = 'subscriber' | 'expired' | 'follower' | 'not_contactable'

export type Subscription = {
  status: string
  price: number
  amountPaid: number
  intervalMonths: number | null
  currentPeriodStart: string | null
  currentPeriodEnd: string | null
  autoRenewalEnabled: boolean
}

export type Subscriber = {
  uuid: string
  handle: string
  displayName: string | null
  nickname: string | null
  isTopSpender: boolean
  avatarUrl: string | null
  registeredAt: string | null
  firstSubscribedAt: string | null
  subscription: Subscription | null
}

type SubscriberPage = { data: Subscriber[]; nextCursor: string | null }

export type Level = 'Full' | 'Standard' | 'Light' | 'Win back' | 'No plan'

export type Membership = {
  /* the type Fanvue returned, in short words */
  type: string
  /* the facts under it: price, cycle, end date */
  detail: string
  /* what the AI may answer at this level */
  level: Level
  why: string
  /* true only for a plan in good standing with a paid period */
  paid: boolean
}

/* The reply each level allows. Shown on the screen, so the rule is not a
   hidden setting. */
export const LEVELS: { level: Level; plan: string; reply: string }[] = [
  {
    level: 'Full',
    plan: 'Top plan',
    reply: 'The full answer: longer replies, every set, a voice note and offers above the PPV floor.',
  },
  {
    level: 'Standard',
    plan: 'Standard plan',
    reply: 'A full answer with fewer offers. One set when the chat asks for one.',
  },
  {
    level: 'Light',
    plan: 'Entry plan or free trial',
    reply: 'A short answer. One image at most. No bundle and no custom offer.',
  },
  {
    level: 'Win back',
    plan: 'Cancelled, paused or payment pending',
    reply: 'A short answer that points at the plan again. No set above the PPV floor.',
  },
  {
    level: 'No plan',
    plan: 'No subscription on Fanvue',
    reply: 'A short free answer. The AI sells nothing and never names a price.',
  },
]

const NO_PLAN: Membership = {
  type: 'No plan',
  detail: 'Fanvue did not list this fan as a subscriber.',
  level: 'No plan',
  why: 'A fan with no plan gets a short free answer. The AI sells nothing.',
  paid: false,
}

function monthsWord(months: number | null) {
  if (!months) return ''
  if (months === 1) return 'each month'
  return `each ${months} months`
}

/* The status Fanvue returns, turned into a type a person can read. The
   subscriber list holds the plan; the fan status covers a fan without one. */
export function membershipOf(
  uuid: string,
  byUuid: Map<string, Subscriber>,
  statuses?: Map<string, FanStatus>,
): Membership {
  const fan = byUuid.get(uuid)
  if (!fan) {
    const status = statuses?.get(uuid)
    if (status === 'expired') {
      return {
        type: 'Expired',
        detail: 'Fanvue: a plan that ended. No plan now.',
        level: 'Win back',
        why: 'The plan ended. The AI keeps the answer short and points at the plan again.',
        paid: false,
      }
    }
    if (status === 'follower') {
      return {
        type: 'Follower',
        detail: 'Fanvue: follows the account, holds no plan.',
        level: 'No plan',
        why: 'A follower gets a short free answer. The AI sells nothing until a plan starts.',
        paid: false,
      }
    }
    if (status === 'subscriber') {
      return {
        type: 'Paid plan',
        detail: 'Fanvue lists this fan as a subscriber. The plan price is not in the first 200 rows.',
        level: 'Standard',
        why: 'A paid fan gets a full answer. Read the plan again to see the price and the cycle.',
        paid: true,
      }
    }
    return status === 'not_contactable'
      ? {
          type: 'No plan now',
          detail: 'Fanvue: wrote in or paid before, holds no plan now.',
          level: 'Win back',
          why: 'The fan wrote in or paid before. The AI keeps the answer short and points at the plan.',
          paid: false,
        }
      : NO_PLAN
  }

  const plan = fan.subscription
  if (!plan) {
    return {
      type: 'No plan',
      detail: 'Listed as a subscriber, but Fanvue sent no plan with it.',
      level: 'No plan',
      why: 'No plan was returned, so the AI keeps the answer short and sells nothing.',
      paid: false,
    }
  }

  const price = usd(plan.price) ?? 'price not returned'
  const cycle = monthsWord(plan.intervalMonths)
  const ends = plan.currentPeriodEnd ? dayLabel(plan.currentPeriodEnd) : ''

  /* A free trial has no paid period yet: Fanvue sends a zero amount and no
     whole-month cycle. */
  const trial = plan.amountPaid === 0 && !plan.intervalMonths

  if (plan.status === 'active' && trial) {
    return {
      type: 'Free trial',
      detail: `Plan price ${price}. No charge yet.`,
      level: 'Light',
      why: 'A free trial gets a short answer, so the paid plan still has something to show.',
      paid: false,
    }
  }

  if (plan.status === 'active') {
    const level: Level = plan.price >= 2500 ? 'Full' : plan.price >= 1000 ? 'Standard' : 'Light'
    const why =
      level === 'Full'
        ? 'A top plan gets the full answer, every set and the voice notes.'
        : level === 'Standard'
          ? 'A standard plan gets a full answer with one offer when the chat asks for one.'
          : 'An entry plan gets a short answer with one image at most.'
    return {
      type: 'Paid plan',
      detail: `${price} ${cycle || 'each period'}. ${plan.autoRenewalEnabled ? 'Renews' : 'Ends'} ${ends || 'date not returned'}.`,
      level,
      why,
      paid: true,
    }
  }

  if (plan.status === 'cancelled') {
    return {
      type: 'Cancelled',
      detail: `Paid ${price} ${cycle || 'each period'}. Access to ${ends || 'date not returned'}.`,
      level: 'Win back',
      why: 'The plan is cancelled. The AI keeps the answer short and points at the plan again.',
      paid: false,
    }
  }

  if (plan.status === 'paused') {
    return {
      type: 'Paused',
      detail: `Paid ${price} ${cycle || 'each period'}. Paused by the fan.`,
      level: 'Win back',
      why: 'The plan is paused. The AI keeps the answer short and offers nothing above the PPV floor.',
      paid: false,
    }
  }

  if (plan.status === 'pending_confirmation') {
    return {
      type: 'Payment pending',
      detail: `Paid ${price} ${cycle || 'each period'}. Fanvue waits for the payment.`,
      level: 'Win back',
      why: 'The payment is not through. The AI keeps the answer short until Fanvue confirms it.',
      paid: false,
    }
  }

  return {
    type: plan.status || 'Not set',
    detail: `${price} ${cycle || 'each period'}.`,
    level: 'Light',
    why: 'The plan has a status this console does not know, so the AI keeps the answer short.',
    paid: false,
  }
}

/* The subscriber list is paged. Four pages hold 200 fans, enough for the 50
   chats every screen reads. A longer list is marked as a part. */
const MAX_PAGES = 4

type Batch = Record<string, { status?: FanStatus } | { error?: string }>

/* The plan of every fan on screen. `uuids` is the fan list the screen holds;
   it fills the status of a fan who is not in the subscriber list. */
export function useMemberships(uuids: string[] = []) {
  const [byUuid, setByUuid] = useState<Map<string, Subscriber>>(() => new Map())
  const [statuses, setStatuses] = useState<Map<string, FanStatus>>(() => new Map())
  const [partial, setPartial] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((n) => n + 1), [])

  /* One string, so a new array of the same fans does not start a new read. */
  const key = uuids.length ? [...uuids].sort().join(',') : ''

  useEffect(() => {
    let live = true
    setLoading(true)
    ;(async () => {
      const map = new Map<string, Subscriber>()
      let cursor: string | null = null
      let pages = 0
      try {
        do {
          const path: string = `/api/subscribers?size=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
          const page: SubscriberPage = await apiGet<SubscriberPage>(path)
          for (const fan of page.data ?? []) map.set(fan.uuid, fan)
          cursor = page.nextCursor ?? null
          pages += 1
        } while (cursor && pages < MAX_PAGES)
        if (!live) return
        setByUuid(map)
        setPartial(Boolean(cursor))
        setError(null)
      } catch (err) {
        if (!live) return
        setByUuid(map)
        setPartial(false)
        setError(
          err instanceof ApiError ? err : new ApiError({ status: 0, code: 'unknown', message: String(err) }),
        )
      } finally {
        if (live) setLoading(false)
      }

      /* The status of each fan on screen, in one call. A failed call leaves
         the column as the subscriber list showed it. */
      if (!key) {
        if (live) setStatuses(new Map())
        return
      }
      try {
        const batch = await apiPost<Batch>('/api/insights/fans', { userUuids: key.split(',') })
        if (!live) return
        const next = new Map<string, FanStatus>()
        for (const [uuid, answer] of Object.entries(batch ?? {})) {
          const status = (answer as { status?: FanStatus }).status
          if (status) next.set(uuid, status)
        }
        setStatuses(next)
      } catch {
        if (live) setStatuses(new Map())
      }
    })()
    return () => {
      live = false
    }
  }, [tick, key])

  return { byUuid, statuses, partial, error, loading, reload }
}
