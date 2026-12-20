/**
 * GPU frame timing from Three's timestamp queries (`trackTimestamp`).
 *
 * The renderer records begin/end timestamps per render and compute pass; this
 * module resolves both pools once per frame and keeps a smoothed GPU frame
 * time that FrameBudgetMonitor and the adaptive quality controller read.
 * Resolution is async (buffer map), so values lag the frame by one or two
 * frames; that is fine for budgets measured over seconds.
 */

export interface GpuTimingSnapshot {
  /** True once the renderer has timestamp tracking and at least one value resolved. */
  available: boolean
  /** Last resolved render-pass time for one frame, ms. */
  renderMs: number
  /** Last resolved compute-pass time for one frame, ms (particles, ocean FFT, chores). */
  computeMs: number
  /** Exponential moving average of render + compute, ms. */
  smoothedMs: number
}

const EMPTY: GpuTimingSnapshot = { available: false, renderMs: 0, computeMs: 0, smoothedMs: 0 }

let snapshot: GpuTimingSnapshot = { ...EMPTY }

/** Smoothing weight of each new sample (~0.5 s time constant at 60 fps). */
const GPU_TIMING_EMA = 0.035

export function getGpuTiming(): Readonly<GpuTimingSnapshot> {
  return snapshot
}

export function resetGpuTiming(): void {
  snapshot = { ...EMPTY }
}

/** Folds one resolved frame into the snapshot. Non-finite or negative values are ignored. */
export function recordGpuTiming(renderMs: number | undefined, computeMs: number | undefined): void {
  const r = typeof renderMs === 'number' && Number.isFinite(renderMs) && renderMs >= 0 ? renderMs : null
  const c = typeof computeMs === 'number' && Number.isFinite(computeMs) && computeMs >= 0 ? computeMs : null
  if (r === null && c === null) return
  const renderNext = r ?? snapshot.renderMs
  const computeNext = c ?? snapshot.computeMs
  const total = renderNext + computeNext
  snapshot = {
    available: true,
    renderMs: renderNext,
    computeMs: computeNext,
    smoothedMs: snapshot.available ? snapshot.smoothedMs + (total - snapshot.smoothedMs) * GPU_TIMING_EMA : total,
  }
}

/** The structural slice of WebGPURenderer this module needs. */
export interface TimestampRenderer {
  backend?: { trackTimestamp?: boolean }
  resolveTimestampsAsync?: (type?: 'render' | 'compute') => Promise<number | undefined>
}

export function rendererTracksTimestamps(renderer: unknown): renderer is TimestampRenderer {
  const r = renderer as TimestampRenderer | null
  return !!r && r.backend?.trackTimestamp === true && typeof r.resolveTimestampsAsync === 'function'
}

/**
 * Resolves the render and compute pools once. At most one resolve is in
 * flight per renderer; a call while one is pending is a no-op.
 */
export function createGpuTimestampResolver(renderer: TimestampRenderer): () => void {
  let pending = false
  return () => {
    if (pending || !renderer.resolveTimestampsAsync) return
    pending = true
    Promise.all([
      renderer.resolveTimestampsAsync('render'),
      renderer.resolveTimestampsAsync('compute'),
    ])
      .then(([renderMs, computeMs]) => recordGpuTiming(renderMs, computeMs))
      .catch(() => {
        // A lost device rejects the map; the device-lost path owns that.
      })
      .finally(() => {
        pending = false
      })
  }
}
