/* Small saved settings for this browser. No server call, no account data. */

import { useEffect, useState } from 'react'

const STORE_KEY = 'backstage.storeUrl'
const listeners = new Set<(value: string) => void>()

export function readStoreUrl(): string {
  try {
    return localStorage.getItem(STORE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveStoreUrl(value: string) {
  const clean = value.trim()
  try {
    localStorage.setItem(STORE_KEY, clean)
  } catch {
    /* the link still works for this session */
  }
  for (const listener of listeners) listener(clean)
}

/* A clear sentence when the link cannot be used, or null when it is fine. */
export function checkStoreUrl(value: string): string | null {
  const text = value.trim()
  if (!text) return null
  if (/\s/.test(text)) return 'The link cannot contain a space.'
  if (!/^https?:\/\//i.test(text)) return 'Start the link with http:// or https://.'
  try {
    const url = new URL(text)
    if (!url.hostname.includes('.')) return 'That is not a full web address.'
  } catch {
    return 'That is not a full web address.'
  }
  return null
}

export function useStoreUrl() {
  const [url, setLocal] = useState(readStoreUrl)

  useEffect(() => {
    listeners.add(setLocal)
    return () => {
      listeners.delete(setLocal)
    }
  }, [])

  return { url, setUrl: saveStoreUrl }
}
