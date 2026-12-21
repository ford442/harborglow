// =============================================================================
// GRAB METRICS — counters for one crane grab (magnet → bind → install)
//
// The grab flow's faults (#287: self-cancelling bind, pose pops, frame-rate-
// dependent magnet) were invisible in play. These counters make them visible:
// the headless scenario runner (grabScenario.ts) snapshots them in tests, and
// the dev overlay shows them live. In production no probe is installed and the
// controller's `probe?.x()` calls cost one null check.
// =============================================================================

import { SIM_DT } from '../sim/SimContext'

/**
 * Speed no continuous hook motion reaches: joystick 10·√2 ≈ 14 m/s, winch 8 m/s,
 * the bind glide peaks at 1.5 · installDistance / bindDuration = 20 m/s at the
 * defaults. Displacement in one frame beyond this speed is a pop, not motion.
 */
export const HOOK_SNAP_SPEED_LIMIT = 25

export interface GrabMetrics {
  /** Sim seconds from reset to the first lock cue; null if never locked. */
  timeToLockS: number | null
  /** Sim seconds from reset to the first successful install; null if none. */
  timeToInstallS: number | null
  /** Lock cues fired (sound + shake + sway settle). One per clean grab. */
  lockCues: number
  binds: number
  /** Binds that ended without installing. */
  bindCancels: number
  installs: number
  /** Largest per-frame hook displacement beyond HOOK_SNAP_SPEED_LIMIT, metres. */
  maxHookSnapM: number
}

function emptyGrabMetrics(): GrabMetrics {
  return {
    timeToLockS: null,
    timeToInstallS: null,
    lockCues: 0,
    binds: 0,
    bindCancels: 0,
    installs: 0,
    maxHookSnapM: 0,
  }
}

/** Hooks the grab controller calls. All optional; absent probe = no cost. */
export interface GrabProbe {
  lockCue(): void
  bindStart(): void
  bindCancel(): void
  install(): void
  /** End of a render frame: `dt` render seconds, pose after every writer ran. */
  endFrame(dt: number, pos: { x: number; y: number; z: number }): void
}

export class GrabMetricsRecorder implements GrabProbe {
  metrics: GrabMetrics = emptyGrabMetrics()
  private time = 0
  private prev: { x: number; y: number; z: number } | null = null

  reset(): void {
    this.metrics = emptyGrabMetrics()
    this.time = 0
    this.prev = null
  }

  lockCue(): void {
    this.metrics.lockCues++
    if (this.metrics.timeToLockS === null) this.metrics.timeToLockS = this.time
  }

  bindStart(): void {
    this.metrics.binds++
  }

  bindCancel(): void {
    this.metrics.bindCancels++
  }

  install(): void {
    this.metrics.installs++
    if (this.metrics.timeToInstallS === null) this.metrics.timeToInstallS = this.time
  }

  endFrame(dt: number, pos: { x: number; y: number; z: number }): void {
    this.time += dt
    if (this.prev) {
      const d = Math.hypot(pos.x - this.prev.x, pos.y - this.prev.y, pos.z - this.prev.z)
      // max(dt, SIM_DT): at > 60 fps a frame can carry a whole 1/60 s sim tick.
      const excess = d - HOOK_SNAP_SPEED_LIMIT * Math.max(dt, SIM_DT)
      if (excess > this.metrics.maxHookSnapM) this.metrics.maxHookSnapM = excess
    }
    this.prev = { x: pos.x, y: pos.y, z: pos.z }
  }
}

/** Live probe for the dev overlay. Null (no recording) unless something installs one. */
let liveProbe: GrabMetricsRecorder | null = null

export function getLiveGrabProbe(): GrabMetricsRecorder | null {
  return liveProbe
}

export function setLiveGrabProbe(probe: GrabMetricsRecorder | null): void {
  liveProbe = probe
}
