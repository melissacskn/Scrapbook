import { HardDrive, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { fmtBytes } from '../storage/storageSafety'
import { refreshStorageStatus, useJournal } from '../state/journalStore'
import { IconButton } from './IconButton'

/** Small status button: is the journal safe from eviction, and how full is storage? */
export function StorageIndicator() {
  const st = useJournal((s) => s.storage)
  const [open, setOpen] = useState(false)
  if (!st) return null
  const warn = st.level !== 'ok' || st.persisted === false
  return (
    <div className="relative">
      <IconButton
        label="Storage status"
        onClick={() => {
          setOpen((o) => !o)
          void refreshStorageStatus()
        }}
        className={warn ? 'text-[#b5476a]' : ''}
      >
        {warn ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
      </IconButton>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="sb-popover right-0 top-12 w-72">
            <div className="flex items-center gap-2 font-semibold">
              <HardDrive size={16} /> Storage
            </div>
            {st.platform === 'native' ? (
              <p>Your journal is saved as files inside the app. iOS won't clear it.</p>
            ) : st.persisted ? (
              <p>Persistent storage is on: the browser won't clear your journal automatically.</p>
            ) : (
              <p>
                The browser hasn't granted persistent storage, so it <b>may clear the journal</b> if your device
                runs low on space. Install the app for guaranteed safe storage.
              </p>
            )}
            {st.usedBytes !== undefined && (
              <p className="opacity-75">
                Using {fmtBytes(st.usedBytes)} of {fmtBytes(st.quotaBytes)}.
              </p>
            )}
            {st.freeBytes !== undefined && <p className="opacity-75">{fmtBytes(st.freeBytes)} free on this device.</p>}
            {st.message && <p className="text-[#b5476a]">{st.message}</p>}
          </div>
        </>
      )}
    </div>
  )
}
