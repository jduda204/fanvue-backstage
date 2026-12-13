/* The AI behaviour this console keeps for itself.
   These are the switches VueMate also has: auto-reply, approval, sleep hours,
   language, PPV floor, per-fan budget, reply speed, memory, voice notes, the
   per-chat overrides and the if/then rules.

   Nothing here is sent to Fanvue. It is saved in this browser, so a fresh
   install starts from the defaults. Sending is not wired yet, so a change here
   shows what the AI would do; it does not put words in a real chat. */

import { useSyncExternalStore } from 'react'

export type ChatAi = {
  auto?: boolean
  approval?: boolean
  ppv?: boolean
  voice?: boolean
  steer?: string
}

export type IfThen = {
  id: string
  when: string
  then: string
  on: boolean
}

export type AiSettings = {
  /* master switch: off pauses drafting for every chat */
  enabled: boolean
  approval: 'off' | 'vip' | 'all'
  /* day and night cycle, local time */
  sleepFrom: string
  sleepTo: string
  /* 'match' answers in the fan's language; a code pins one language */
  language: string
  swear: boolean
  /* dollars. The AI never offers below this figure. */
  ppvFloor: number
  /* credits a fan may cost in a day before the polite sign-off */
  fanDailyBudget: number
  replySpeed: 'instant' | 'human' | 'tiered'
  typing: boolean
  voiceNotes: boolean
  fanMemory: boolean
  vision: boolean
  autoTag: boolean
  orderedSets: boolean
  greetings: boolean
  perChat: Record<string, ChatAi>
  rules: IfThen[]
  log: { at: string; text: string }[]
  updatedAt: string
}

export const DEFAULT_RULES: IfThen[] = [
  { id: 'r1', when: 'A fan asks to meet', then: 'Decline once, then pause the chat for me.', on: true },
  { id: 'r2', when: 'A fan asks for a free custom', then: 'Offer the cheapest matching set.', on: true },
  { id: 'r3', when: 'A fan mentions payment outside Fanvue', then: 'Say no and hold the chat. Never send a link.', on: true },
  { id: 'r4', when: 'A fan sends a photo', then: 'Read it and answer what is in it.', on: true },
  { id: 'r5', when: 'A fan is quiet for 3 days', then: 'Send one re-engagement line, then stop.', on: false },
]

const DEFAULTS: AiSettings = {
  enabled: true,
  approval: 'vip',
  sleepFrom: '23:30',
  sleepTo: '08:00',
  language: 'match',
  swear: true,
  ppvFloor: 12,
  fanDailyBudget: 40,
  replySpeed: 'tiered',
  typing: true,
  voiceNotes: false,
  fanMemory: true,
  vision: true,
  autoTag: true,
  orderedSets: true,
  greetings: true,
  perChat: {},
  rules: DEFAULT_RULES,
  log: [],
  updatedAt: new Date(0).toISOString(),
}

const KEY = 'backstage.ai'
const listeners = new Set<() => void>()
const history: AiSettings[] = []

function clean(value: unknown): AiSettings {
  const saved = (value ?? {}) as Partial<AiSettings>
  return {
    ...DEFAULTS,
    ...saved,
    perChat: saved.perChat && typeof saved.perChat === 'object' ? saved.perChat : {},
    /* An empty list is a choice: removing every rule must stay removed. */
    rules: Array.isArray(saved.rules) ? saved.rules : DEFAULT_RULES,
    log: Array.isArray(saved.log) ? saved.log.slice(0, 20) : [],
  }
}

function load(): AiSettings {
  try {
    const text = localStorage.getItem(KEY)
    return text ? clean(JSON.parse(text)) : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

let current: AiSettings = load()

function emit() {
  for (const listener of listeners) listener()
}

function save(next: AiSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* the change still holds for this window */
  }
}

/* Every change keeps the last snapshot, so one click can undo it. */
function apply(patch: Partial<AiSettings>, note: string) {
  history.push(current)
  if (history.length > 10) history.shift()
  const at = new Date().toISOString()
  current = {
    ...current,
    ...patch,
    log: [{ at, text: note }, ...current.log].slice(0, 20),
    updatedAt: at,
  }
  save(current)
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useAiSettings() {
  const settings = useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  )

  return {
    settings,
    update: (patch: Partial<AiSettings>, note: string) => apply(patch, note),
    setChat: (chatUuid: string, patch: ChatAi, note: string) => {
      const before = current.perChat[chatUuid] ?? {}
      apply({ perChat: { ...current.perChat, [chatUuid]: { ...before, ...patch } } }, note)
    },
    chat: (chatUuid: string): ChatAi => current.perChat[chatUuid] ?? {},
    undo: () => {
      const previous = history.pop()
      if (!previous) return
      current = previous
      save(current)
      emit()
    },
    reset: () => {
      history.length = 0
      current = { ...DEFAULTS, log: [], updatedAt: new Date().toISOString() }
      save(current)
      emit()
    },
    canUndo: history.length > 0,
  }
}

/* Does a reply in this chat wait for a person? The chat's own switch wins
   over the general mode. */
export function needsApproval(settings: AiSettings, chat: ChatAi, isTopSpender: boolean) {
  return chat.approval ?? (settings.approval === 'all' || (settings.approval === 'vip' && isTopSpender))
}

/* One sentence about what the AI does at this moment. */
export function aiSummary(settings: AiSettings) {
  if (!settings.enabled) return 'Off. The AI drafts nothing until you switch it back on.'
  if (settings.approval === 'all') return 'On. Every reply waits for you in Approvals.'
  if (settings.approval === 'vip') return 'On. Replies to top fans wait for you. The rest go out.'
  return 'On. Replies go out without a review.'
}

/* True while the day and night cycle holds new replies. */
export function inQuietHours(settings: AiSettings, at = new Date()) {
  const minutes = (value: string) => {
    const [h, m] = value.split(':').map(Number)
    return (h || 0) * 60 + (m || 0)
  }
  const now = at.getHours() * 60 + at.getMinutes()
  const from = minutes(settings.sleepFrom)
  const to = minutes(settings.sleepTo)
  if (from === to) return false
  return from < to ? now >= from && now < to : now >= from || now < to
}
