/* A setting that is kept in this browser. It reads like useState. A stored
   value of the wrong shape is ignored, so an old save cannot break a screen. */

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

function sameShape(value: unknown, like: unknown) {
  if (Array.isArray(like)) return Array.isArray(value)
  if (like === null) return true
  return typeof value === typeof like && value !== null && !Array.isArray(value)
}

export function useStoredState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const text = localStorage.getItem(key)
      if (text === null) return initial
      const saved: unknown = JSON.parse(text)
      return sameShape(saved, initial) ? (saved as T) : initial
    } catch {
      return initial
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* the choice still holds for this window */
    }
  }, [key, value])

  return [value, setValue]
}
