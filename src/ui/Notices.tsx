import { AlertTriangle, X } from 'lucide-react'
import { useState } from 'react'
import { flush, hideToast, useJournal } from '../state/journalStore'

/** Toast with optional action, plus banners for storage problems. */
export function Notices() {
  const toast = useJournal((s) => s.toast)
  const saveError = useJournal((s) => s.saveError)
  const storage = useJournal((s) => s.storage)
  const [dismissedLevel, setDismissed] = useState<string | null>(null)

  const showStorage = storage && storage.level !== 'ok' && dismissedLevel !== storage.level

  return (
    <div className="sb-notices">
      {saveError && (
        <div className="sb-banner sb-banner-critical" role="alert">
          <AlertTriangle size={18} className="shrink-0" />
          <span>{saveError}</span>
          <button className="sb-banner-btn" onClick={() => void flush()}>
            Retry
          </button>
        </div>
      )}
      {showStorage && !saveError && (
        <div className={`sb-banner ${storage.level === 'critical' ? 'sb-banner-critical' : ''}`} role="status">
          <AlertTriangle size={18} className="shrink-0" />
          <span>{storage.message}</span>
          <button className="sb-banner-x" aria-label="Dismiss" onClick={() => setDismissed(storage.level)}>
            <X size={16} />
          </button>
        </div>
      )}
      {toast && (
        <div className="sb-toast" key={toast.id} role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action!.run()
                hideToast()
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
