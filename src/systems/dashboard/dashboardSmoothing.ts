// =============================================================================
// DASHBOARD SMOOTHING — NaN-safe exponential follow for feed cameras.
//
// Per-frame state lives in the caller (a ref in CameraPanel), never in Zustand.
// Guarantees: the output is always finite; dt is clamped so a backgrounded tab
// (huge dt) or a stalled frame (dt 0 / NaN) cannot overshoot or diverge; a
// target jump beyond DASHBOARD_JUMP_DISTANCE (ship teleport, retarget,
// promotion) snaps instead of sweeping across the harbor.
// =============================================================================

import type { FeedCamera, Vec3 } from './dashboardTargets'

/** Largest step the smoother integrates, seconds. */
export const DASHBOARD_MAX_DT = 0.1
/** Position or look-at moving further than this in one step snaps (world units). */
export const DASHBOARD_JUMP_DISTANCE = 60

function isFiniteVec(v: Vec3 | null | undefined): v is Vec3 {
  return !!v && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2])
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function copyInto(out: FeedCamera, src: FeedCamera): FeedCamera {
  out.position[0] = src.position[0]; out.position[1] = src.position[1]; out.position[2] = src.position[2]
  out.lookAt[0] = src.lookAt[0]; out.lookAt[1] = src.lookAt[1]; out.lookAt[2] = src.lookAt[2]
  out.fov = src.fov
  return out
}

export function clampFeedDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0
  return Math.min(dt, DASHBOARD_MAX_DT)
}

/**
 * Advance `prev` towards `target`. Returns a camera object (reuses `prev` when
 * given, so a ref can hold it without per-frame allocation).
 *
 * - `prev` null or non-finite → snap to target.
 * - `target` non-finite → hold `prev`; with no usable `prev` either, a fixed
 *   harbor overview (resolveDashboardView never emits NaN, so this is a guard).
 * - `smoothing` ≤ 0 or non-finite → snap.
 */
export function stepFeedCamera(
  prev: FeedCamera | null,
  target: FeedCamera,
  dt: number,
  smoothing: number,
): FeedCamera {
  const targetOk = isFiniteVec(target.position) && isFiniteVec(target.lookAt) && Number.isFinite(target.fov)
  const prevOk = !!prev && isFiniteVec(prev.position) && isFiniteVec(prev.lookAt) && Number.isFinite(prev.fov)

  if (!targetOk) {
    if (prevOk) return prev as FeedCamera
    // Neither side usable: a fixed harbor overview keeps the drawer finite.
    const safe: FeedCamera = { position: [30, 20, 30], lookAt: [0, 0, 0], fov: 50 }
    return prev ? copyInto(prev, safe) : safe
  }

  if (!prevOk) {
    const fresh: FeedCamera = prev ?? { position: [0, 0, 0], lookAt: [0, 0, 0], fov: target.fov }
    return copyInto(fresh, target)
  }

  const out = prev as FeedCamera
  const rate = Number.isFinite(smoothing) ? smoothing : 0
  if (rate <= 0
    || dist(out.position, target.position) > DASHBOARD_JUMP_DISTANCE
    || dist(out.lookAt, target.lookAt) > DASHBOARD_JUMP_DISTANCE) {
    return copyInto(out, target)
  }

  const step = clampFeedDt(dt)
  if (step === 0) return out
  const alpha = 1 - Math.exp(-rate * step)
  for (let i = 0; i < 3; i++) {
    out.position[i] += (target.position[i] - out.position[i]) * alpha
    out.lookAt[i] += (target.lookAt[i] - out.lookAt[i]) * alpha
  }
  out.fov += (target.fov - out.fov) * alpha
  return out
}
