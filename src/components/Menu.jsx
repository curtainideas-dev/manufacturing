import { useEffect, useRef } from 'react'

/**
 * A drop-down of actions on a <details>, so it opens and shuts with no state.
 *
 * Closes on a pick, on Escape (focus goes back to the button) and on a click
 * anywhere else, like any menu.
 */
export default function Menu({ label, className = 'btn btn-sm btn-on-dark', ariaLabel, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const onDown = (e) => {
      const el = ref.current
      if (el?.open && !el.contains(e.target)) el.open = false
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])

  return (
    <details ref={ref} className="menu"
      onClick={e => { if (e.target.closest('.menu-item')) e.currentTarget.open = false }}
      onKeyDown={e => {
        if (e.key === 'Escape' && e.currentTarget.open) {
          e.preventDefault()
          e.currentTarget.open = false
          e.currentTarget.querySelector('summary')?.focus()
        }
      }}>
      <summary className={className} aria-label={ariaLabel}>{label}</summary>
      <div className="menu-list" role="menu">{children}</div>
    </details>
  )
}
