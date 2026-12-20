/**
 * Rolling frame-time / GPU stats for dev overlay.
 */

export interface FrameBudgetSnapshot {
  frameMs: number
  /** 95th-percentile frame time over the rolling window. */
  frameMsP95: number
  frameMsMax: number
  drawCalls: number
  triangles: number
  heapDeltaMb: number
  /** JS heap bytes allocated per second (sum of positive heap growth between samples; approximate). */
  allocMbPerSec: number
  /** Heap drops >= the tracker threshold per second (proxy for GC cycles). */
  gcPerSec: number
  /** React commits per second per <CommitProfiler id>. Only fires in dev / profiling React builds. */
  commitsPerSec: Record<string, number>
  /** GPU particle ring capacity currently mounted (0 = engine off). */
  particles: number
  /** GPU time per frame from timestamp queries (render + compute, smoothed); null when unavailable. */
  gpuMs: number | null
  gpuRenderMs: number | null
  gpuComputeMs: number | null
}

const empty: FrameBudgetSnapshot = {
  frameMs: 0,
  frameMsP95: 0,
  frameMsMax: 0,
  drawCalls: 0,
  triangles: 0,
  heapDeltaMb: 0,
  allocMbPerSec: 0,
  gcPerSec: 0,
  commitsPerSec: {},
  particles: 0,
  gpuMs: null,
  gpuRenderMs: null,
  gpuComputeMs: null,
}

let snapshot: FrameBudgetSnapshot = { ...empty }
const listeners = new Set<() => void>()

export function getFrameBudgetSnapshot(): Readonly<FrameBudgetSnapshot> {
  return snapshot
}

export function updateFrameBudgetSnapshot(partial: Partial<FrameBudgetSnapshot>): void {
  snapshot = { ...snapshot, ...partial }
  listeners.forEach((fn) => fn())
}

export function subscribeFrameBudget(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

let particleCapacity = 0

/** Called by the GPU particle layer on mount (capacity) and unmount (0). */
export function setFrameBudgetParticles(capacity: number): void {
  particleCapacity = capacity
}

export function getFrameBudgetParticles(): number {
  return particleCapacity
}

/** p-th percentile (0..1) of `values[0..count)`, sorting into `scratch` (no allocation). */
export function percentile(values: ArrayLike<number>, count: number, p: number, scratch: Float64Array): number {
  const n = Math.min(count, values.length, scratch.length)
  if (n === 0) return 0
  for (let i = 0; i < n; i++) scratch[i] = values[i]
  const view = scratch.subarray(0, n).sort()
  return view[Math.min(n - 1, Math.floor(p * n))]
}

export function resetFrameBudgetSnapshot(): void {
  snapshot = { ...empty }
  listeners.forEach((fn) => fn())
}

/**
 * Heap churn from successive `performance.memory.usedJSHeapSize` samples: growth is treated as
 * allocation, a drop of at least `gcThresholdBytes` as a GC. Chrome quantises this counter, so
 * treat the numbers as relative (before/after), not absolute.
 */
export function createHeapChurnTracker(gcThresholdBytes = 256 * 1024) {
  let last: number | null = null
  let allocatedBytes = 0
  let gcEvents = 0
  return {
    sample(heapBytes: number | undefined): void {
      if (heapBytes == null) return
      if (last != null) {
        const d = heapBytes - last
        if (d > 0) allocatedBytes += d
        else if (-d >= gcThresholdBytes) gcEvents++
      }
      last = heapBytes
    },
    /** Returns totals since the previous drain and resets them. */
    drain(): { allocatedBytes: number; gcEvents: number } {
      const out = { allocatedBytes, gcEvents }
      allocatedBytes = 0
      gcEvents = 0
      return out
    },
  }
}

const commitCounts = new Map<string, number>()

export function recordCommit(id: string): void {
  commitCounts.set(id, (commitCounts.get(id) ?? 0) + 1)
}

export function getCommitCounts(): ReadonlyMap<string, number> {
  return commitCounts
}

export function resetCommitCounts(): void {
  commitCounts.clear()
}
