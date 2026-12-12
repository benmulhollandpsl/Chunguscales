// Light / dark / auto. Light (the aqua look) is the default, even on a phone
// in dark mode (Ben, 2026-12-11). Auto follows the device setting. The choice is kept in
// this browser and set on <html data-theme> before the app first draws.
import { useEffect, useState } from 'react'

export type Appearance = 'auto' | 'light' | 'dark'
// New key: the old one saved 'auto' for everyone, before Light was the default.
const KEY = 'chunguscales:appearance-v2'

export const loadAppearance = (): Appearance => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'auto' || v === 'dark' ? v : 'light'
  } catch {
    return 'light'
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
