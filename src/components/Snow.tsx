import { useEffect, useState } from 'react'
import './snow.css'

// Snow over the whole app on Christmas Day, by the player's own clock.
// Add ?snow to the address to see it on any other day.

export const isChristmasDay = (d = new Date()) => d.getMonth() === 11 && d.getDate() === 25

const forced = () => new URLSearchParams(location.search).has('snow')

// Fixed pseudo-random spread, so flakes never jump when the app re-renders.
const rand = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const FLAKES = Array.from({ length: 45 }, (_, i) => {
  const size = 4 + rand(i, 1) * 8
  const fall = 15 - size * 0.7 + rand(i, 2) * 3 // seconds; big flakes fall faster
  return {
    flake: {
      left: `${rand(i, 3) * 100}%`,
      width: size,
      height: size,
      animationDuration: `${fall}s`,
      animationDelay: `${-rand(i, 4) * fall}s`, // already mid-fall when the page opens
    },
    sway: { animationDuration: `${2.5 + rand(i, 5) * 2.5}s`, animationDelay: `${-rand(i, 6) * 5}s` },
  }
})

export function Snow() {
  const [on, setOn] = useState(() => forced() || isChristmasDay())
  // a page left open overnight starts and stops snowing at midnight
  useEffect(() => {
    const t = setInterval(() => setOn(forced() || isChristmasDay()), 60_000)
    return () => clearInterval(t)
  }, [])
  if (!on) return null
  return (
    <div className="snow" aria-hidden>
      {FLAKES.map((f, i) => (
        <span key={i} style={f.flake}>
          <i style={f.sway} />
        </span>
      ))}
    </div>
  )
}
