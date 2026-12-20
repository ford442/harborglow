import { fxNowMs } from '../../utils/fx'
// =============================================================================
// FEED TICKER — one requestAnimationFrame loop shared by every CameraPanel.
//
// Before this, each panel ran its own rAF loop and restarted it whenever crane
// or ship state changed (its effect depended on that state). Now panels
// subscribe once on mount; the loop runs only while at least one panel is
// subscribed and passes a single dt / clock to all of them, so smoothing in
// every feed advances by the same step. UI-side wall clock (performance.now),
// never sim time.
// =============================================================================

export type FeedFrameCallback = (dtSeconds: number, nowSeconds: number) => void

const subscribers = new Set<FeedFrameCallback>()
let rafId: number | null = null
let lastMs: number | null = null

function nowMs(): number {
  return typeof performance !== 'undefined' ? fxNowMs() : 0
}

function tick(): void {
  const now = nowMs()
  const dt = lastMs === null ? 0 : (now - lastMs) / 1000
  lastMs = now
  const seconds = now / 1000
  for (const cb of subscribers) cb(dt, seconds)
  rafId = subscribers.size > 0 ? requestAnimationFrame(tick) : null
}

export function subscribeFeedFrame(cb: FeedFrameCallback): () => void {
  subscribers.add(cb)
  if (rafId === null && typeof requestAnimationFrame === 'function') {
    lastMs = null
    rafId = requestAnimationFrame(tick)
  }
  return () => {
    subscribers.delete(cb)
    if (subscribers.size === 0 && rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
      lastMs = null
    }
  }
}

/** Test hook: number of live subscribers. */
export function feedSubscriberCount(): number {
  return subscribers.size
}
