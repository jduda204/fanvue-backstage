/* Colour themes for the console.
   The theme is a value on <html data-theme>, and the palette lives in
   styles.css. The choice is saved in this browser. */

import { useEffect, useState } from 'react'

export type ThemeId = 'noir' | 'ivory' | 'rouge' | 'jade' | 'gilt'

export type Theme = {
  id: ThemeId
  name: string
  note: string
  light: boolean
  /* canvas, text, accent — only for the picker swatch */
  swatch: [string, string, string]
}

export const THEMES: Theme[] = [
  {
    id: 'noir',
    name: 'Noir',
    note: 'Plum ink, rouge accent',
    light: false,
    swatch: ['#100d14', '#f1ebe6', '#e4696f'],
  },
  {
    id: 'ivory',
    name: 'Ivory',
    note: 'Paper white, warm ink',
    light: true,
    swatch: ['#f2eeec', '#1d1622', '#c84450'],
  },
  {
    id: 'rouge',
    name: 'Rouge',
    note: 'Wine dark, bright red',
    light: false,
    swatch: ['#160b0f', '#f6ecea', '#f0727a'],
  },
  {
    id: 'jade',
    name: 'Jade',
    note: 'Forest dark, green light',
    light: false,
    swatch: ['#0b1411', '#eaf3ee', '#8fd6b4'],
  },
  {
    id: 'gilt',
    name: 'Gilt',
    note: 'Sepia dark, gold light',
    light: false,
    swatch: ['#15110b', '#f5eee0', '#e6c581'],
  },
]

const KEY = 'backstage.theme'
const OLD: Record<string, ThemeId> = { dark: 'noir', light: 'ivory' }

export const isTheme = (value: string): value is ThemeId => THEMES.some((t) => t.id === value)

function readTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(KEY) ?? ''
    if (isTheme(saved)) return saved
    if (OLD[saved]) return OLD[saved]
  } catch {
    /* no storage: keep the default */
  }
  return 'noir'
}

function paint(id: ThemeId) {
  document.documentElement.dataset.theme = id
  const light = THEMES.find((t) => t.id === id)?.light ?? false
  document.documentElement.style.colorScheme = light ? 'light' : 'dark'
}

let current: ThemeId = readTheme()
const listeners = new Set<(id: ThemeId) => void>()

paint(current)

export function setTheme(id: ThemeId) {
  current = id
  paint(id)
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* the theme still applies for this session */
  }
  for (const listener of listeners) listener(id)
}

export function useTheme() {
  const [theme, setLocal] = useState<ThemeId>(current)

  useEffect(() => {
    listeners.add(setLocal)
    return () => {
      listeners.delete(setLocal)
    }
  }, [])

  const light = THEMES.find((t) => t.id === theme)?.light ?? false
  return { theme, setTheme, light }
}
