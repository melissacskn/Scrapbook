declare module 'page-flip' {
  export interface FlipEvent {
    data: number | string
    object: PageFlip
  }
  export class PageFlip {
    constructor(element: HTMLElement, settings: Record<string, unknown>)
    loadFromHTML(items: HTMLElement[] | NodeListOf<HTMLElement>): void
    updateFromHtml(items: HTMLElement[] | NodeListOf<HTMLElement>): void
    on(event: 'flip' | 'changeState' | 'changeOrientation' | 'init' | 'update', cb: (e: FlipEvent) => void): PageFlip
    flipNext(corner?: 'top' | 'bottom'): void
    flipPrev(corner?: 'top' | 'bottom'): void
    flip(page: number, corner?: 'top' | 'bottom'): void
    turnToPage(page: number): void
    getCurrentPageIndex(): number
    getPageCount(): number
    getState(): 'user_fold' | 'fold_corner' | 'flipping' | 'read'
    getOrientation(): 'portrait' | 'landscape'
    update(): void
    destroy(): void
  }
}
