import { useState } from 'react'
import chungusLogo from '../assets/chungus-logo.svg'
import { didItLabel, LOVE_AT } from '../practice/log'
import './did-it.css'

type Props = { count: number; onDone: () => void }

/** Chungus with a pencil at her paw: check off the exercise on screen. */
export function DidIt({ count, onDone }: Props) {
  const [pop, setPop] = useState(0)
  const label = didItLabel(count)
  return (
    <button
      className={'did-it' + (count >= LOVE_AT ? ' loved' : '')}
      onClick={() => {
        onDone()
        setPop((p) => p + 1)
      }}
      title={count ? `Checked off ${count} time${count === 1 ? '' : 's'}` : 'Check this off'}
    >
      <span className="did-art" aria-hidden>
        <img src={chungusLogo} alt="" width={58} height={28} />
        <span className="did-pen">✏️</span>
        <span className={'did-box' + (count ? ' on' : '')} key={pop}>
          {count > 0 && '✓'}
        </span>
      </span>
      <span>{label}</span>
      {count > 0 && <span className="did-count">×{count}</span>}
    </button>
  )
}
