import { BOOK_SOON, BOOK_URL } from '../site'

// Rainbow, 1990s PC-game style button for the method book. Grayed out until
// BOOK_URL is set in src/site.ts.
export function BookButton() {
  const inner = (
    <>
      <span className="book-title" data-text="CHUNGUSCALES THE BOOK!!">
        CHUNGUSCALES THE BOOK!!
      </span>
      <small>{BOOK_URL ? 'Get the horn method book' : BOOK_SOON}</small>
    </>
  )
  return BOOK_URL ? (
    <a className="book-btn" href={BOOK_URL} target="_blank" rel="noopener">
      {inner}
    </a>
  ) : (
    <span className="book-btn soon" role="link" aria-disabled="true" title={BOOK_SOON}>
      {inner}
    </span>
  )
}
