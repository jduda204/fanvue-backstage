/* The link page: every link the creator shares, with a click count for each.
   The local server keeps the list, serves the page at /l/<slug> and counts
   the taps. Nothing here changes Fanvue. */

import { apiPost } from './live'

export type BioLink = {
  id: string
  label: string
  url: string
  on: boolean
  clicks: number
  lastClickAt: string | null
}

export type LinksBody = {
  page: {
    slug: string
    handle: string | null
    title: string
    bio: string
    url: string | null
  }
  items: BioLink[]
  views: number
  days: { day: string; clicks: number }[]
  clicks: number
}

export type LinkPage = { slug: string; title: string; bio: string }

export function saveLinkPage(page: LinkPage) {
  return apiPost<LinksBody>('/api/links', page)
}

export function saveLinkItems(items: BioLink[]) {
  return apiPost<LinksBody>('/api/links/items', {
    items: items.map(({ id, label, url, on }) => ({ id, label, url, on })),
  })
}

/* A new link before the server gives it an id. */
export function newLink(label: string, url: string): BioLink {
  return { id: '', label, url, on: true, clicks: 0, lastClickAt: null }
}

export function hostOf(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

/* ---------------- Fanvue tracking links ---------------- */

export type TrackingLink = {
  uuid: string
  name: string
  linkUrl: string
  externalSocialPlatform: string | null
  createdAt: string | null
  clicks: number
  engagement: {
    acquiredSubscribers?: number | null
    acquiredFollowers?: number | null
    totalSubscribers?: number | null
    totalFollowers?: number | null
  } | null
  earnings: { totalGross?: number | null; totalNet?: number | null } | null
}

export function trackingRows(body: unknown): TrackingLink[] {
  if (Array.isArray(body)) return body as TrackingLink[]
  const data = (body as { data?: unknown } | null)?.data
  return Array.isArray(data) ? (data as TrackingLink[]) : []
}

/* The shareable address of a Fanvue tracking link: handle plus slug. */
export function trackingUrl(handle: string | null, link: TrackingLink) {
  if (!handle || !link.linkUrl) return null
  return `https://www.fanvue.com/${handle}/${link.linkUrl}`
}

export const PLATFORMS = [
  'instagram',
  'tiktok',
  'twitter',
  'reddit',
  'youtube',
  'snapchat',
  'facebook',
  'other',
] as const
