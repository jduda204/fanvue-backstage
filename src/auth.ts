/* The only network call in the app: asks the local API server what the
   Fanvue connection looks like. If the server is not running, the UI says so
   instead of pretending to be connected. */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

export const DEFAULT_SCOPES = [
  'read:self',
  'read:creator',
  'read:chat',
  'write:chat',
  'read:fan',
  'read:media',
  'write:media',
  'read:post',
  'write:post',
  'read:insights',
]

export type FanvueAuth = {
  appType: 'api_only' | 'off_platform'
  web?: boolean
  configured: boolean
  connected: boolean
  redirectUri: string
  requested: string[]
  scopes: string[]
  expiresInSeconds: number
  profile: { uuid?: string | null; name: string | null; handle: string | null } | null
  lastError?: string | null
  localAi?: boolean
  canSend?: boolean
  canPost?: boolean
  sentToday?: number
  sendLimit?: number
}

/* The seat in use changed. Every hook that shows the account listens, so the
   rail and the top bar follow the switch at once. */
const ACCOUNT_EVENT = 'backstage:account'

/* Counts the switches, so a read can tell which account its answer is for. */
let accountEpoch = 0

export function announceAccountChange() {
  accountEpoch += 1
  window.dispatchEvent(new Event(ACCOUNT_EVENT))
}

function onAccountChange(listener: () => void) {
  window.addEventListener(ACCOUNT_EVENT, listener)
  return () => window.removeEventListener(ACCOUNT_EVENT, listener)
}

export function useAccountEpoch() {
  return useSyncExternalStore(
    onAccountChange,
    () => accountEpoch,
    () => accountEpoch,
  )
}

export function useFanvueAuth() {
  const [state, setState] = useState<FanvueAuth | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as FanvueAuth
      setState(data)
      setError(null)
      return data
    } catch {
      setState(null)
      setError('The API server is not running.')
      return null
    }
  }, [])

  useEffect(() => {
    void reload()
    /* The server renews the token by itself. This only keeps the screen in
       step, so "min left" falls instead of freezing at the value from load. */
    const timer = setInterval(() => void reload(), 60_000)
    const onAccount = () => void reload()
    window.addEventListener(ACCOUNT_EVENT, onAccount)
    return () => {
      clearInterval(timer)
      window.removeEventListener(ACCOUNT_EVENT, onAccount)
    }
  }, [reload])

  return { state, error, reload }
}
