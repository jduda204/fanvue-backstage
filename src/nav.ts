import { useEffect, useState } from 'react'

export const routeKeys = [
  'overview',
  'inbox',
  'fans',
  'posting',
  'vault',
  'storefront',
  'campaigns',
  'links',
  'sales',
  'playground',
  'persona',
  'analytics',
  'settings',
  'coverage',
  'yourai',
  'approvals',
  'rankd',
  'planner',
  'studio',
  'plan',
] as const

export type RouteKey = (typeof routeKeys)[number]

export function go(key: RouteKey) {
  window.location.hash = key
}

export function isRoute(v: string): v is RouteKey {
  return (routeKeys as readonly string[]).includes(v)
}

/** Hash routing, so deep links like #inbox work without a router. */
export function useRoute(): [RouteKey, (k: RouteKey) => void] {
  const read = (): RouteKey => {
    const h = window.location.hash.replace('#', '')
    return isRoute(h) ? h : 'overview'
  }
  const [route, setRoute] = useState<RouteKey>(read)

  useEffect(() => {
    const onHash = () => {
      setRoute(read())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return [route, go]
}
