import { useEffect } from 'react'
import { EditorOverlay } from './editor/EditorOverlay'
import { Planner } from './planner/Planner'
import { startSnapshotService } from './render/snapshots'
import { COVERS, loadCover } from './covers/designs'
import { initJournal, useBookCover, useJournal } from './state/journalStore'
import { applyBookStyle } from './themes/themes'
import { Notices } from './ui/Notices'

let booted = false

export default function App() {
  const status = useJournal((s) => s.status)
  const error = useJournal((s) => s.error)
  const cover = useBookCover()

  useEffect(() => applyBookStyle(cover), [cover])

  useEffect(() => {
    if (booted) return
    booted = true
    // cover pictures are small; have them all ready for the book and the pickers
    for (const c of COVERS) void loadCover(c.id).catch(() => {})
    void initJournal().then(() => {
      if (useJournal.getState().status === 'ready') void startSnapshotService()
    })
  }, [])

  if (status === 'loading') {
    return (
      <div className="sb-desk sb-loading">
        <div className="sb-loading-label">opening your journal…</div>
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="sb-desk sb-loading">
        <div className="sb-popover static max-w-sm">
          <b>The journal couldn't be opened.</b>
          <p>{error}</p>
          <p className="opacity-70">Nothing has been deleted. Try closing and reopening the app.</p>
        </div>
      </div>
    )
  }
  return (
    <>
      <Planner />
      <EditorOverlay />
      <Notices />
    </>
  )
}
