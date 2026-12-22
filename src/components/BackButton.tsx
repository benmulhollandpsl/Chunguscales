/** "Back to scales" button at the top of each sub-page. */
export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button className="back" onClick={onBack}>
      <span className="back-arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </span>
      Back to scales
    </button>
  )
}
