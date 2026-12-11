/**
 * Props that make a row (a div holding several lines of text, and sometimes
 * its own buttons) work like a button: reachable with Tab, opened with Enter
 * or Space, and announced as a button.
 *
 * A real <button> can't hold the buttons some rows carry, so rows use this
 * instead. Keys pressed on something inside the row are left to that thing.
 */
export function clickable(onActivate, extra = {}) {
  return {
    role: 'button',
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onActivate(e)
      }
    },
    ...extra,
  }
}
