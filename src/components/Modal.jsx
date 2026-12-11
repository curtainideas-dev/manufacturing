import { useEffect, useRef } from 'react'

/**
 * The dark backdrop every modal sits on, and the behaviour they all share.
 *
 * - Escape closes the modal on top (only that one, when one opens another).
 * - Focus moves into the modal when it opens, Tab stays inside it, and focus
 *   goes back to whatever opened it when it closes.
 * - A click on the backdrop closes it, unless something has been typed or
 *   picked inside. Then the click only nudges the modal: one stray click must
 *   never throw away a half-entered window or component. Cancel and Escape
 *   still close it, because those are deliberate.
 * - While closed (some modals stay mounted and just fade out) it is inert, so
 *   Tab can't wander into fields nobody can see.
 *
 * The child `.modal` is marked up as the dialog, named by its `.modal-title`.
 */
const stack = []
let seq = 0

// Where focus has recently been. A field with autoFocus grabs focus while the
// modal is still mounting, before the modal can note who opened it, so the
// opener is looked up here instead of read off document.activeElement.
const recentFocus = []
if (typeof document !== 'undefined') {
  // Presses as well as focus: a page in a background window gets no focus
  // events, and a click still says what opened the modal.
  const note = (e) => {
    const el = e.target?.closest?.('button, a[href], input, select, textarea, [tabindex]') || e.target
    recentFocus.push(el)
    if (recentFocus.length > 20) recentFocus.shift()
  }
  document.addEventListener('focusin', note, true)
  document.addEventListener('pointerdown', note, true)
}
function openerOutside(overlay) {
  if (document.activeElement && !overlay.contains(document.activeElement) && document.activeElement !== document.body) {
    return document.activeElement
  }
  for (let i = recentFocus.length - 1; i >= 0; i--) {
    const el = recentFocus[i]
    if (el && el !== document.body && !overlay.contains(el) && document.contains(el)) return el
  }
  return null
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const FIELDS = 'input:not([disabled]):not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select:not([disabled]), textarea:not([disabled])'

export default function ModalOverlay({ open = true, onClose, children }) {
  const ref = useRef(null)
  const dirty = useRef(false)
  const downOnBackdrop = useRef(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    if (!open) return
    const overlay = ref.current
    const dialog = overlay?.querySelector(':scope > .modal') || overlay
    if (!dialog) return
    dirty.current = false

    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1')
    const title = dialog.querySelector('.modal-title')
    if (title) {
      if (!title.id) title.id = `modal-title-${++seq}`
      dialog.setAttribute('aria-labelledby', title.id)
    }

    const token = {}
    stack.push(token)
    const opener = openerOutside(overlay)

    // A control marked data-autofocus wins (Cancel, on a confirm); otherwise
    // the first field, unless something inside already took focus.
    const preferred = dialog.querySelector('[data-autofocus]')
    if (preferred) preferred.focus({ preventScroll: true })
    else if (!dialog.contains(document.activeElement)) {
      const first = dialog.querySelector(FIELDS)
      ;(first || dialog).focus({ preventScroll: true })
    }

    const onKey = (e) => {
      if (stack[stack.length - 1] !== token) return
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        onCloseRef.current?.()
        return
      }
      if (e.key === 'Tab') {
        const items = [...dialog.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null)
        if (!items.length) { e.preventDefault(); dialog.focus(); return }
        const firstEl = items[0], lastEl = items[items.length - 1]
        if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === dialog)) {
          e.preventDefault(); lastEl.focus()
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault(); firstEl.focus()
        } else if (!dialog.contains(document.activeElement)) {
          e.preventDefault(); firstEl.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)

    return () => {
      document.removeEventListener('keydown', onKey)
      const i = stack.indexOf(token)
      if (i >= 0) stack.splice(i, 1)
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [open])

  const nudge = () => {
    const dialog = ref.current?.querySelector(':scope > .modal')
    if (!dialog) return
    dialog.classList.remove('modal-nudge')
    void dialog.offsetWidth // restart the animation
    dialog.classList.add('modal-nudge')
  }

  return (
    <div ref={ref}
      className={`modal-overlay${open ? ' open' : ''}`}
      inert={!open}
      onInput={() => { dirty.current = true }}
      onMouseDown={e => { downOnBackdrop.current = e.target === e.currentTarget }}
      onClick={e => {
        // Both press and release on the backdrop: a text selection dragged
        // out of a field and let go outside is not a click away.
        if (e.target !== e.currentTarget || !downOnBackdrop.current) return
        if (dirty.current) nudge()
        else onClose?.()
      }}>
      {children}
    </div>
  )
}
