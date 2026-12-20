// =============================================================================
// ADAPTIVE QUALITY — frame-time controller with hysteresis (pure, no React/three)
//
// Walks a ladder of (preset, renderScale) rungs below a ceiling preset:
// resolution first (render scale 1 → 0.85 → 0.7), then effects (lower
// presets), then a last resolution step. It steps down on sustained frame
// pressure and back up on sustained GPU headroom. AdaptiveQualityDriver feeds
// it; the store only applies its output while the quality mode is 'auto', so
// an explicit user choice is never overridden.
// =============================================================================

import type { QualityPreset } from '../store/gameStoreDomainTypes'
import { MIN_RENDER_SCALE, QUALITY_PRESETS_ASCENDING } from './qualityTiers'

export interface AdaptiveRung {
  preset: QualityPreset
  renderScale: number
}

export interface AdaptiveQualityConfig {
  /** Frame budget, ms (60 fps). */
  targetFrameMs: number
  /** Smoothed load above `targetFrameMs * downRatio` is pressure. */
  downRatio: number
  /** Smoothed GPU time below `targetFrameMs * upRatio` is headroom. */
  upRatio: number
  /** With GPU timing: GPU time below `targetFrameMs * cpuBoundRatio` during pressure means CPU-bound; hold. */
  cpuBoundRatio: number
  /** Pressure must last this long before a step down. */
  downSustainMs: number
  /** Headroom must last this long before a step up (GPU timing available). */
  upSustainMs: number
  /** Without GPU timing: steady frames for this long probe one rung up. */
  probeUpMs: number
  /** No decision for this long after any change (and after start): shader compiles hitch. */
  cooldownMs: number
  /** Pressure this soon after a step up marks the step as a failed probe. */
  revertWindowMs: number
  /** Upper bound on the up-delay multiplier after repeated failed probes. */
  maxBackoff: number
  /** Time constant of the frame/GPU moving averages, ms. */
  smoothingMs: number
  /** Samples with a longer delta (tab hidden, debugger, a load hitch) are ignored. */
  maxSampleMs: number
}

export const DEFAULT_ADAPTIVE_CONFIG: Readonly<AdaptiveQualityConfig> = {
  targetFrameMs: 1000 / 60,
  downRatio: 1.12,
  upRatio: 0.7,
  cpuBoundRatio: 0.55,
  downSustainMs: 2000,
  upSustainMs: 4000,
  probeUpMs: 20_000,
  cooldownMs: 3000,
  revertWindowMs: 8000,
  maxBackoff: 8,
  smoothingMs: 400,
  maxSampleMs: 250,
}

/** Render scales tried at the ceiling preset before any effect is dropped. */
const ADAPTIVE_RENDER_SCALES: readonly number[] = [1, 0.85, 0.7]

/**
 * Rungs from best to cheapest for a ceiling preset: every render scale at the
 * ceiling, then each lower preset at the smallest of those scales, then the
 * floor scale on `low`.
 */
export function buildAdaptiveLadder(ceiling: QualityPreset): AdaptiveRung[] {
  const rungs: AdaptiveRung[] = ADAPTIVE_RENDER_SCALES.map((renderScale) => ({ preset: ceiling, renderScale }))
  const reduced = ADAPTIVE_RENDER_SCALES[ADAPTIVE_RENDER_SCALES.length - 1]
  const ceilingIndex = QUALITY_PRESETS_ASCENDING.indexOf(ceiling)
  for (let i = ceilingIndex - 1; i >= 0; i--) {
    rungs.push({ preset: QUALITY_PRESETS_ASCENDING[i], renderScale: reduced })
  }
  rungs.push({ preset: 'low', renderScale: MIN_RENDER_SCALE })
  return rungs
}

export interface AdaptiveSample {
  /** Wall time since the previous frame, ms. */
  dtMs: number
  /** GPU time for a recent frame, ms; null without timestamp queries. */
  gpuMs: number | null
}

export type AdaptiveDecision = 'hold' | 'down' | 'up'

export class AdaptiveQualityController {
  private readonly config: AdaptiveQualityConfig
  private ladder: AdaptiveRung[]
  private index = 0
  private frameEma: number | null = null
  private gpuEma: number | null = null
  private nowMs = 0
  private lastChangeMs = 0
  private lastUpMs = -Infinity
  private pressureMs = 0
  private headroomMs = 0
  private backoff = 1

  constructor(ceiling: QualityPreset, config: Partial<AdaptiveQualityConfig> = {}) {
    this.config = { ...DEFAULT_ADAPTIVE_CONFIG, ...config }
    this.ladder = buildAdaptiveLadder(ceiling)
  }

  get rung(): Readonly<AdaptiveRung> {
    return this.ladder[this.index]
  }

  get rungIndex(): number {
    return this.index
  }

  get rungCount(): number {
    return this.ladder.length
  }

  /** Smoothed wall frame time, ms (null before the first sample). */
  get smoothedFrameMs(): number | null {
    return this.frameEma
  }

  /** Restart from the top of a new ceiling's ladder (e.g. the user picked a preset). */
  reset(ceiling: QualityPreset): void {
    this.ladder = buildAdaptiveLadder(ceiling)
    this.index = 0
    this.frameEma = null
    this.gpuEma = null
    this.lastChangeMs = this.nowMs
    this.lastUpMs = -Infinity
    this.pressureMs = 0
    this.headroomMs = 0
    this.backoff = 1
  }

  /** Feeds one frame; returns the new rung when it changed, else null. */
  update(sample: AdaptiveSample): AdaptiveRung | null {
    const c = this.config
    const dt = sample.dtMs
    if (!Number.isFinite(dt) || dt <= 0 || dt > c.maxSampleMs) return null
    this.nowMs += dt

    const k = 1 - Math.exp(-dt / c.smoothingMs)
    this.frameEma = this.frameEma === null ? dt : this.frameEma + (dt - this.frameEma) * k
    const gpu = sample.gpuMs
    if (gpu !== null && Number.isFinite(gpu) && gpu >= 0) {
      this.gpuEma = this.gpuEma === null ? gpu : this.gpuEma + (gpu - this.gpuEma) * k
    }

    const decision = this.classify()
    if (decision === 'down') {
      this.pressureMs += dt
      this.headroomMs = 0
    } else if (decision === 'up') {
      this.headroomMs += dt
      this.pressureMs = 0
    } else {
      this.pressureMs = 0
      this.headroomMs = 0
    }

    if (this.nowMs - this.lastChangeMs < c.cooldownMs) return null

    if (this.pressureMs >= c.downSustainMs && this.index < this.ladder.length - 1) {
      if (this.nowMs - this.lastUpMs < c.revertWindowMs) {
        this.backoff = Math.min(c.maxBackoff, this.backoff * 2)
      }
      return this.step(this.index + 1)
    }

    const upDelay = (this.gpuEma !== null ? c.upSustainMs : c.probeUpMs) * this.backoff
    if (this.headroomMs >= upDelay && this.index > 0) {
      this.lastUpMs = this.nowMs
      return this.step(this.index - 1)
    }

    // An up-step that survived its revert window was not a failed probe.
    if (this.backoff > 1 && this.nowMs - this.lastUpMs > c.revertWindowMs * 4) this.backoff = 1

    return null
  }

  private classify(): AdaptiveDecision {
    const c = this.config
    const frame = this.frameEma ?? 0
    const gpu = this.gpuEma
    const load = Math.max(frame, gpu ?? 0)
    if (load > c.targetFrameMs * c.downRatio) {
      // Dropping pixels or effects cannot fix a CPU-bound frame.
      if (gpu !== null && gpu < c.targetFrameMs * c.cpuBoundRatio) return 'hold'
      return 'down'
    }
    // Wall frame time is vsync-bound, so only GPU time can show headroom; without
    // it, a steady frame rate is treated as headroom and probed (slowly) upward.
    const steady = frame <= c.targetFrameMs * 1.05
    if (!steady) return 'hold'
    if (gpu === null) return 'up'
    return gpu < c.targetFrameMs * c.upRatio ? 'up' : 'hold'
  }

  private step(next: number): AdaptiveRung {
    this.index = next
    this.lastChangeMs = this.nowMs
    this.pressureMs = 0
    this.headroomMs = 0
    return this.ladder[next]
  }
}
