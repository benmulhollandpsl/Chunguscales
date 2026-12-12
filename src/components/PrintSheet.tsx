import type { ReactNode } from 'react'
import chungusLogo from '../assets/chungus-logo.svg'
import { APP_NAME } from '../config'
import './print.css'

// Branding for printed pages (Ben, 2026-12-11): the Chungus logo, the
// exercise title, and "Printed from Chunguscales" with the copyright line.
export const PRINT_OWNER = 'Benjamin Mulholland LLC'

type Props = { title: string; subtitle: string; children: ReactNode }

/** Wraps the sheet music; on paper only this part shows, with a branded header and footer. */
export function PrintSheet({ title, subtitle, children }: Props) {
  const year = Math.max(2026, new Date().getFullYear())
  const href = typeof location !== 'undefined' && /^https?:/.test(location.protocol) && !/claude\.ai|claudeusercontent/.test(location.host)
    ? location.host + location.pathname.replace(/\/$/, '')
    : ''
  return (
    <div className="print-area">
      <header className="print-only print-head">
        <img src={chungusLogo} alt="" width={120} height={58} />
        <div>
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>
      </header>
      {children}
      <footer className="print-only print-foot">
        <img src={chungusLogo} alt="" width={36} height={17} />
        <span>
          Printed from {APP_NAME}
          {href && ` · ${href}`} · © {year} {PRINT_OWNER}. All rights reserved.
        </span>
      </footer>
    </div>
  )
}

/**
 * Print just the sheet: copy the branded sheet into a top-level holder that
 * is the only thing shown on paper, give the SVG a viewBox so it scales to
 * the page, print, then tidy up.
 */
export function printSheet() {
  const src = document.querySelector('.print-area')
  if (!src) return
  document.getElementById('print-root')?.remove()
  const root = document.createElement('div')
  root.id = 'print-root'
  root.appendChild(src.cloneNode(true))
  root.querySelectorAll<SVGSVGElement>('.sheet svg').forEach((svg) => {
    if (!svg.getAttribute('viewBox')) {
      const w = parseFloat(svg.getAttribute('width') ?? '') || svg.clientWidth
      const h = parseFloat(svg.getAttribute('height') ?? '') || svg.clientHeight
      if (w && h) svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    }
    svg.querySelectorAll('.playing').forEach((el) => el.classList.remove('playing'))
  })
  document.body.appendChild(root)
  const done = () => {
    root.remove()
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}
