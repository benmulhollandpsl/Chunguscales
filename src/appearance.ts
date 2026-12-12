// Light / dark / auto. Auto follows the device setting. The choice is kept in
// this browser and set on <html data-theme> before the app first draws.
import { useEffect, useState } from 'react'

export type Appearance = 'auto' | 'light' | 'dark'
const KEY = 'chunguscales:appearance'

export const loadAppearance = (): Appearance => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export const applyAppearance = (a: Appearance) => {
  const root = document.documentElement
  if (a === 'auto') delete root.dataset.theme
  else root.dataset.theme = a
}

export function useAppearance() {
  const [a, setA] = useState<Appearance>(loadAppearance)
  useEffect(() => {
    applyAppearance(a)
    try {
      localStorage.setItem(KEY, a)
    } catch {
      /* storage unavailable */
    }
  }, [a])
  return [a, setA] as const
}
