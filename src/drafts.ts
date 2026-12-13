/* Drafts waiting for the creator. Kept in this browser. Approving one copies it:
   nothing here, or anywhere in the app, sends a message to a fan. */

import { useSyncExternalStore } from 'react'
import { apiPost } from './live'
import type { AiSettings, ChatAi } from './autopilot'
import type { Membership } from './membership'
import { persona as sample } from './data'

export type Draft = {
  id: string
  account: string
  chatUuid: string
  fanName: string
  fanHandle: string
  /* the fan message it answers; null for a follow-up */
  replyingTo: string | null
  text: string
  /* why the model left this chat to the creator, instead of a draft */
  hold: string | null
  model: string
  at: string
}

const KEY = 'backstage.drafts'
const MAX = 50
const listeners = new Set<() => void>()

function load(): Draft[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((d) => d?.id && d?.chatUuid && d?.account) : []
  } catch {
    return []
  }
}

let current: Draft[] = load()

function put(next: Draft[]) {
  current = next.slice(0, MAX)
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* the drafts still hold for this window */
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useDrafts(account: string | null | undefined) {
  const all = useSyncExternalStore(subscribe, () => current)
  const key = account?.toLowerCase()
  return all.filter((draft) => draft.account === key)
}

export const editDraft = (id: string, text: string) => put(current.map((d) => (d.id === id ? { ...d, text } : d)))
export const removeDraft = (id: string) => put(current.filter((d) => d.id !== id))
export const clearDrafts = () => put([])
export const removeAccountDrafts = (account: string) => put(current.filter((d) => d.account !== account.toLowerCase()))

/* A value is the creator's own once it differs from the sample on the Persona
   screen. The sample character must never write as a real account. */
function stored(name: string, sampleValue?: unknown) {
  try {
    const text = localStorage.getItem(name)
    if (text === null) return undefined
    const value = JSON.parse(text) as unknown
    return JSON.stringify(value) === JSON.stringify(sampleValue) ? undefined : value
  } catch {
    return undefined
  }
}

function writingStyle(ai: AiSettings) {
  const own = (field: string, sampleValue?: unknown) => stored(`backstage.persona.${field}`, sampleValue)
  const setting = (field: string) => stored(`backstage.settings.${field}`)
  return {
    persona: {
      name: own('name', sample.name),
      age: own('age', String(sample.age)),
      location: own('location', sample.location),
      job: own('job', sample.job),
      bio: own('bio', sample.bio),
      traits: own('traits', sample.traits),
      examples: own('examples', sample.examples),
      rules: own('rules', sample.rules.join('\n')),
      memory: own('memory', sample.memory),
      tone: own('tone'),
      energy: own('energy'),
      caps: own('caps'),
      emoji: own('emoji'),
      length: own('length'),
    },
    replyLength: setting('replyLength'),
    temperature: Number(setting('temp') ?? 0.7),
    language: ai.language,
    swear: ai.swear,
    ppvFloor: ai.ppvFloor,
    ifThen: ai.rules.filter((rule) => rule.on).map(({ when, then }) => ({ when, then })),
  }
}

type Answer = {
  draft: string | null
  hold: string | null
  account: string
  model: string
  replyingTo: string | null
}

/* Asks for a draft and files it. One waiting draft for each chat: a new one
   replaces the old. */
export async function requestDraft(input: {
  chatUuid: string
  fanName: string
  fanHandle: string
  topSpender: boolean
  plan: Membership | null
  chat: ChatAi
  ai: AiSettings
}) {
  const answer = await apiPost<Answer>('/api/ai/draft', {
    chatUuid: input.chatUuid,
    style: writingStyle(input.ai),
    fan: {
      level: input.plan?.level,
      topSpender: input.topSpender,
      ppv: input.chat.ppv ?? true,
      steer: input.chat.steer,
    },
  })
  const draft: Draft = {
    id: `d${Date.now()}`,
    account: answer.account,
    chatUuid: input.chatUuid,
    fanName: input.fanName,
    fanHandle: input.fanHandle,
    replyingTo: answer.replyingTo,
    text: answer.draft ?? '',
    hold: answer.hold,
    model: answer.model,
    at: new Date().toISOString(),
  }
  put([draft, ...current.filter((d) => !(d.account === draft.account && d.chatUuid === draft.chatUuid))])
  return draft
}
