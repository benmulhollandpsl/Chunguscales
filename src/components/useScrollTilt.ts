import { useEffect, useRef } from 'react'

/**
 * Tips an element a little in 3D as it scrolls past: the top edge leans away
 * when it sits low on the screen and toward you when it sits high. Sets
 * --tilt and --lift on the element; off when the reader asks for less motion.
 */
export function useScrollTilt<T extends HTMLElement>(maxDeg = 9) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const t = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2)))
      el.style.setProperty('--tilt', `${(t * maxDeg).toFixed(2)}deg`)
      el.style.setProperty('--lift', `${(-t * 8).toFixed(1)}px`)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [maxDeg])
  return ref
}
