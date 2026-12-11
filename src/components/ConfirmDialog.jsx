/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useState } from 'react'
import ModalOverlay from './Modal'

/**
 * "Are you sure?" in the app's own look, in place of the browser's
 * window.confirm.
 *
 *   const confirm = useConfirm()
 *   if (!await confirm({
 *     title: 'Delete supplier?',
 *     message: 'Components linked to it will be unlinked.',
 *     confirmLabel: 'Delete supplier',
 *   })) return
 *
 * The button says what it does ("Delete supplier", not "OK"), and Cancel is
 * where focus starts, so a stray Enter never deletes anything. Kept for
 * permanent, destructive steps; things that can be put back use an Undo
 * toast instead.
 *
 * For a notice with nothing to decide, pass cancelLabel: null and
 * danger: false: one button, which just closes it.
 */
const ConfirmContext = createContext(null)

export function ConfirmProvider({ children }) {
  const [ask, setAsk] = useState(null) // { title, message, confirmLabel, cancelLabel, danger, resolve }

  const confirm = useCallback((opts) => new Promise(resolve => {
    setAsk({ danger: true, cancelLabel: 'Cancel', ...opts, resolve })
  }), [])

  const answer = (ok) => {
    ask?.resolve(ok)
    setAsk(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {ask && (
        <ModalOverlay onClose={() => answer(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <div className="modal-title">{ask.title}</div>
            </div>
            {ask.message && (
              <div className="modal-body">
                <p className="confirm-message">{ask.message}</p>
              </div>
            )}
            <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
              {/* Cancel first in the DOM, so it is what the dialog focuses. */}
              {ask.cancelLabel !== null && (
                <button type="button" className="btn btn-secondary" data-autofocus onClick={() => answer(false)}>
                  {ask.cancelLabel}
                </button>
              )}
              <button type="button" className={`btn ${ask.danger ? 'btn-danger-solid' : 'btn-primary'}`}
                data-autofocus={ask.cancelLabel === null ? true : undefined} onClick={() => answer(true)}>
                {ask.confirmLabel}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </ConfirmContext.Provider>
  )
}

/** Returns confirm(opts) → Promise<boolean>. Falls back to the browser's own dialog outside the provider. */
export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  return ctx || (async (opts) => window.confirm([opts.title, opts.message].filter(Boolean).join('\n\n')))
}
