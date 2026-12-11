import { useState, useCallback, useRef } from 'react'

/**
 * Short messages at the bottom of the screen.
 *
 *   showToast('Saved', 'success')
 *   showToast('Couldn’t save. Try again.', 'error')
 *   showToast('Window removed', '', { action: { label: 'Undo', onClick: restore } })
 *
 * Errors stay up longer than confirmations (they need reading, not just
 * noticing), and a toast with an action stays long enough to reach for it.
 */
const DURATION = { default: 2800, error: 6000, action: 8000 }

export function useToast() {
  const [toasts, setToasts] = useState([])
  const seq = useRef(0)

  const dismiss = useCallback((id) => setToasts(prev => prev.filter(t => t.id !== id)), [])

  const showToast = useCallback((msg, type = '', opts = {}) => {
    const id = ++seq.current
    setToasts(prev => [...prev, { id, msg, type, action: opts.action || null }])
    const ms = opts.duration ?? (opts.action ? DURATION.action : type === 'error' ? DURATION.error : DURATION.default)
    setTimeout(() => dismiss(id), ms)
  }, [dismiss])

  return { toasts, showToast, dismissToast: dismiss }
}

export function ToastContainer({ toasts, onDismiss }) {
  // Only show the most recent toast
  const toast = toasts[toasts.length - 1]
  // The live region is always in the page, so screen readers hear what lands
  // in it; one that appears together with its text is often missed.
  return (
    <div aria-live="polite" aria-atomic="true">
      {toast && (
        <div key={toast.id}
          role={toast.type === 'error' ? 'alert' : undefined}
          className={`toast ${toast.type ? 'toast-' + toast.type : ''}`}>
          {toast.msg}
          {toast.action && (
            <button type="button" className="toast-action"
              onClick={() => { onDismiss?.(toast.id); toast.action.onClick() }}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
