/* Live Fanvue data for the console.
   Every call goes to the local API server, which holds the tokens. The
   browser never sees the client secret. A failed call arrives as an
   ApiFailure with a sentence the screen can show as it is. */

import { useCallback, useEffect, useState } from 'react'
import { useAccountEpoch } from './auth'

export type ApiFailure = {
  status: number
  code: string
  message: string
  scope?: string
  url?: string | null
}

export class ApiError extends Error {
  status: number
  code: string
  scope?: string
  url?: string | null

  constructor(failure: ApiFailure) {
    super(failure.message)
    this.status = failure.status
    this.code = failure.code
    this.scope = failure.scope
    this.url = failure.url
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { headers: { accept: 'application/json' } })
  } catch {
    throw new ApiError({
      status: 0,
      code: 'offline',
      message: 'The local API server is not running. Start it with npm run api.',
    })
  }

  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError({
      status: res.status,
      code: body?.error || 'request_failed',
      message: body?.message || `The API server answered with status ${res.status}.`,
      scope: body?.scope,
      url: body?.url,
    })
  }
  return body as T
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError({
      status: 0,
      code: 'offline',
      message: 'The local API server is not running. Start it with npm run api.',
    })
  }

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError({
      status: res.status,
      code: data?.error || 'request_failed',
      message: data?.message || `The API server answered with status ${res.status}.`,
      scope: data?.scope,
      url: data?.url,
    })
  }
  return data as T
}

/* One live read. A null path skips the call, so a screen can wait for the
   connection before it asks for anything.

   An answer is shown only for the path and account it was asked for. Opening
   another chat or switching account never shows the last one's data under the
   new name, while a reload keeps the current rows on screen. */
export function useLive<T>(path: string | null) {
  const account = useAccountEpoch()
  const key = path ? `${account} ${path}` : null
  const [answer, setAnswer] = useState<{ key: string; data: T | null; error: ApiError | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (!path || !key) return
    let live = true
    setBusy(true)
    apiGet<T>(path)
      .then((data) => {
        if (live) setAnswer({ key, data, error: null })
      })
      .catch((err: unknown) => {
        if (!live) return
        const error =
          err instanceof ApiError ? err : new ApiError({ status: 0, code: 'unknown', message: String(err) })
        setAnswer({ key, data: null, error })
      })
      .finally(() => {
        if (live) setBusy(false)
      })
    return () => {
      live = false
    }
  }, [path, key, tick])

  const current = answer && answer.key === key ? answer : null

  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: key !== null && (busy || !current),
    reload,
  }
}

/* ---------------- shapes the Fanvue API returns ---------------- */

export type ChatSummary = {
  createdAt: string
  lastMessageAt: string | null
  isRead: boolean
  isMuted: boolean
  unreadMessagesCount: number
  online: boolean
  lastSeenAt: string | null
  isCreator: boolean
  user: {
    uuid: string
    handle: string
    displayName: string | null
    nickname: string | null
    avatarUrl: string | null
    isTopSpender: boolean
  }
  lastMessage: {
    text: string | null
    type: string
    sentAt: string | null
    hasMedia: boolean | null
    mediaType: string | null
    senderRole: string
  } | null
  customLists?: { uuid: string; name: string }[]
}

export type ChatList = { data: ChatSummary[]; nextCursor: string | null; total: number | null }

export type ChatMessage = {
  uuid: string
  text: string | null
  sentAt: string | null
  type: string
  isRead: boolean
  sender: { uuid: string; handle: string }
  recipient: { uuid: string; handle: string }
  isSubscribed: boolean
  isFollowing: boolean
  gif: { id: string; url: string | null; title: string | null } | null
}

export type MessageList = { data: ChatMessage[] }

export type StoreCounts = {
  chats: number
  messages: number
  media: number
  posts: number
  folders: number
  subscribers?: number
}

export type StoreLocation = {
  file: string
  name: string
  dir: string | null
  defaultFile: string
}

export type StoreSync = {
  syncing: boolean
  lastSync: string | null
  lastError: string | null
  counts: StoreCounts | null
  auto: boolean
  minutes: number
}

export type StoreSummary = {
  file: string
  exists: boolean
  connectedAccount: { uuid?: string | null; name: string | null; handle: string | null } | null
  location?: StoreLocation
  sync?: StoreSync
  current: { name: string | null; handle: string | null; updatedAt: string | null; counts: StoreCounts } | null
  accounts: { name: string | null; handle: string | null; updatedAt: string | null; counts: StoreCounts }[]
}

/* One Fanvue account this install holds. Seat 1 is the one that connected
   first; the active seat is the one every screen reads. */
export type ConnectedAccount = {
  key: string
  uuid: string | null
  name: string | null
  handle: string | null
  addedAt: string | null
  expiresInSeconds: number
  scopes: string[]
  active: boolean
  primary: boolean
}

export type AccountsBody = {
  accounts: ConnectedAccount[]
  activeKey: string | null
  primaryKey: string | null
  count: number
}

export type MediaItem = {
  uuid: string
  status: 'created' | 'processing' | 'ready' | 'error'
  createdAt?: string | null
  name?: string | null
  caption?: string | null
  description?: string | null
  mediaType?: 'image' | 'video' | 'audio' | 'document' | string
  recommendedPrice?: number | null
  purchasedByFan?: boolean
  variants?: { variantType: string; url: string; width: number | null; height: number | null }[]
  tags?: { tags: string[]; isNsfw: boolean; nsfwCategory: string[] }
}

export type MediaList = { data: MediaItem[]; nextCursor: string | null }

export type FolderList = { data: { folderName?: string; name?: string; uuid?: string }[] | string[] }

export type PostItem = {
  uuid: string
  createdAt: string
  text: string | null
  price: number | null
  mediaUuids: string[]
  mediaPreviewUuid: string | null
  audience: string
  publishAt: string | null
  publishedAt: string | null
  isPinned: boolean
  likesCount: number
  commentsCount: number
  tips: { count: number; totalGross: number; totalNet: number }
}

export type PostList = { data: PostItem[]; nextCursor: string | null; total: number | null }

/* ---------------- small formatters ---------------- */

export function clockTime(iso: string | null | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function dayLabel(iso: string | null | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return 'unknown'
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return 'unknown'
  const mins = Math.max(0, Math.round((Date.now() - then) / 60_000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

/* USD cents from Fanvue to a display string. */
export function usd(cents: number | null | undefined) {
  if (cents === null || cents === undefined) return null
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

/* Fanvue media URLs are signed and short lived. Pick the smallest variant
   that is present, and let the caller re-fetch on a 403 or 404. */
export function variantUrl(item: MediaItem, prefer: string[] = ['thumbnail', 'thumbnail_gallery', 'main']) {
  const list = item.variants ?? []
  for (const wanted of prefer) {
    const hit = list.find((v) => v.variantType === wanted)
    if (hit?.url) return hit.url
  }
  return list.find((v) => v.url)?.url ?? null
}
