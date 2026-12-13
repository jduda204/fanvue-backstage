/* The only network call in the app: asks the local API server what the
   Fanvue connection looks like. If the server is not running, the UI says so
   instead of pretending to be connected. */

import { useCallback, useEffect, useState } from 'react'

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
  appType: 'api_only'
  configured: boolean
  connected: boolean
  redirectUri: string
  requested: string[]
  scopes: string[]
  expiresInSeconds: number
  profile: { uuid?: string | null; name: string | null; handle: string | null } | null
  lastError?: string | null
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
    return () => clearInterval(timer)
  }, [reload])

  return { state, error, reload }
}
