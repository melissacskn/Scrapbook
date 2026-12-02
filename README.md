# Scrapbook — digital junk journal (iPad + iPhone)
<img width="2752" height="2064" alt="Simulator Screenshot - iPad Pro 13-inch (M5) - 2026-12-02 at 15 43 04" src="https://github.com/user-attachments/assets/1a29f849-d294-4ddd-9448-21af63c5e42c" />
<img width="2752" height="2064" alt="Simulator Screenshot - iPad Pro 13-inch (M5) - 2026-12-02 at 15 44 30" src="https://github.com/user-attachments/assets/d32a16d3-5b67-4a21-953d-16619a9693a4" />
<img width="2752" height="2064" alt="Simulator Screenshot - iPad Pro 13-inch (M5) - 2026-12-02 at 15 52 02" src="https://github.com/user-attachments/assets/a2ee4cff-81ab-4f00-adbd-9a7cb769628d" />
<img width="2064" height="2752" alt="Simulator Screenshot - iPad Pro 13-inch (M5) - 2026-12-02 at 15 52 13" src="https://github.com/user-attachments/assets/e03affec-80a1-481c-bfa9-22748ed2b644" />

A ring-bound planner you flip through and decorate with photos, handwriting
and notes. React + TypeScript + Vite + Tailwind, Konva for the editor,
StPageFlip for page turns, wrapped as a native iOS app with Capacitor.

## Run it on your iPad

Requirements: a Mac with Xcode 16+, Node 20+, an iPad (or iPhone) with a USB cable.

```bash
npm install
npm run ios          # builds the web app, syncs it into ios/, opens Xcode
```

In Xcode:

1. Select the **App** project → **Signing & Capabilities** → choose your Team
   (a free Apple ID works for running on your own device).
2. If Xcode says the bundle id is taken, change `com.scrapbook.journal` to
   something unique (also in `capacitor.config.ts`).
3. Pick your iPad as the run destination and press ▶︎.
4. First run only: on the iPad, Settings › General › VPN & Device Management →
   trust your developer certificate.

After changing web code: `npm run ios:sync` and press ▶︎ again.

Quick browser preview (same engine as iPad Safari): `npm run dev -- --host`,
then open the printed network URL on the iPad.

## How it works

| Area | Where |
| --- | --- |
| Data model (page units, sync-ready records) | `src/model/` |
| Storage seam (`JournalRepository`) | `src/storage/repository.ts` |
| iOS storage: JSON + image files in the app's Library folder | `src/storage/nativeRepository.ts` |
| Browser storage: IndexedDB (Dexie) | `src/storage/webRepository.ts` |
| Storage safety: `persist()`, quota / free-space warnings | `src/storage/storageSafety.ts`, `ios/App/App/DiskSpacePlugin.swift` |
| Undo / redo (one entry per action, whole gestures = one step) | `src/state/history.ts` |
| Flip book (snapshot images + StPageFlip) | `src/planner/FlipBook.tsx` |
| Editor overlay + zoom transition | `src/editor/EditorOverlay.tsx` |
| Konva page (paper, header, elements) | `src/editor/PageStage.tsx`, `src/editor/PaperLayer.tsx`, `src/editor/nodes/` |
| Touch: pinch/rotate, long-press | `src/editor/gestures/` |
| Page snapshots (offscreen render of the same component) | `src/render/snapshots.tsx` |

Key decisions

- **Every coordinate is in page units** (1000 × 1414, A5 ratio). Screens only
  scale, so a page looks identical on iPhone, iPad and in exports.
- **Flip mode and edit mode never share touch handling.** The flip book shows
  rendered snapshots that have nothing draggable; tapping a page zooms it into
  a separate editor where page turning is off. Dragging a photo can't turn a
  page.
- **Native storage is plain files**, which iOS doesn't clear, instead of WebView
  IndexedDB, which iOS can clear when storage is low.
- **Cloud-sync ready:** UUIDs, `updatedAt`, `rev`, soft-delete tombstones,
  fractional page ordering; add a `CloudRepository` behind the same interface.

## Stickers

- **Built-in packs** live in `src/stickers/library/<NN-pack-name>/`. Drop a `.png`, `.svg` or `.webp`
  into a folder and it shows up in the sticker drawer — no code changes. The number prefix sets the
  tab order (`01-sweet-things`, `02-basics`, …).
- **My stickers**: in the app, Stickers › My stickers › *Import a sticker sheet* cuts every sticker
  out of a photo or screenshot (`src/stickers/cutout.ts`) and saves them to your own library.

## Debugging on device

Safari › Develop › [your iPad] › Scrapbook. `window.__scrapbook` exposes the
stores (`useJournal`, `useEditor`, `useHistory`).

## Covers

Every picture in `src/covers/images` is a cover choice. The number at the start
sets the order and the rest is its id: `4-pink-dots.jpg` → "pink-dots".
Cut pictures to the page shape (about 1000 × 1414, portrait) with the spine on
the left; the back cover shows the same picture mirrored. The colours of the
binder, rings and ribbons for each cover are in `src/themes/themes.ts`
(covers without an entry there get the pink-dots colours).
