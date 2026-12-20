import { describe, expect, it } from 'vitest'
import {
  AdaptiveQualityController,
  DEFAULT_ADAPTIVE_CONFIG,
  buildAdaptiveLadder,
  type AdaptiveRung,
} from '../adaptiveQuality'

const FRAME_60 = 1000 / 60

/** Runs `ms` of frames at `dtMs` each; returns every rung change. */
function run(c: AdaptiveQualityController, ms: number, dtMs: number, gpuMs: number | null): AdaptiveRung[] {
  const changes: AdaptiveRung[] = []
  for (let t = 0; t < ms; t += dtMs) {
    const next = c.update({ dtMs, gpuMs })
    if (next) changes.push(next)
  }
  return changes
}

describe('buildAdaptiveLadder', () => {
  it('drops resolution before effects', () => {
    expect(buildAdaptiveLadder('high')).toEqual([
      { preset: 'high', renderScale: 1 },
      { preset: 'high', renderScale: 0.85 },
      { preset: 'high', renderScale: 0.7 },
      { preset: 'medium', renderScale: 0.7 },
      { preset: 'low', renderScale: 0.7 },
      { preset: 'low', renderScale: 0.5 },
    ])
  })

  it('never climbs above its ceiling', () => {
    for (const rung of buildAdaptiveLadder('medium')) expect(rung.preset).not.toBe('high')
    expect(buildAdaptiveLadder('low').every((r) => r.preset === 'low')).toBe(true)
  })
})

describe('AdaptiveQualityController', () => {
  it('holds at 60 fps with a busy but in-budget GPU', () => {
    const c = new AdaptiveQualityController('high')
    expect(run(c, 60_000, FRAME_60, 14)).toEqual([])
    expect(c.rungIndex).toBe(0)
  })

  it('ignores a single hitch (shader compile) and the start-up cooldown', () => {
    const c = new AdaptiveQualityController('high')
    expect(run(c, 1000, 100, 90)).toEqual([]) // 1 s of 10 fps inside the cooldown
    expect(run(c, 200, 200, 190)).toEqual([]) // one long frame after it
    expect(run(c, 10_000, FRAME_60, 12)).toEqual([])
  })

  it('steps resolution down first under sustained GPU pressure', () => {
    const c = new AdaptiveQualityController('high')
    const changes = run(c, 6000, 25, 24)
    expect(changes[0]).toEqual({ preset: 'high', renderScale: 0.85 })
    expect(changes.length).toBeGreaterThanOrEqual(1)
  })

  it('reaches effect steps only after resolution steps are spent', () => {
    const c = new AdaptiveQualityController('high')
    const changes = run(c, 30_000, 33, 32)
    const firstEffect = changes.findIndex((r) => r.preset !== 'high')
    expect(firstEffect).toBe(2)
    expect(c.rung).toEqual({ preset: 'low', renderScale: 0.5 })
  })

  it('does not degrade a CPU-bound frame', () => {
    const c = new AdaptiveQualityController('high')
    expect(run(c, 30_000, 30, 4)).toEqual([])
  })

  it('steps back up on sustained GPU headroom', () => {
    const c = new AdaptiveQualityController('high')
    run(c, 6000, 25, 24)
    const down = c.rungIndex
    expect(down).toBeGreaterThan(0)
    const ups = run(c, 30_000, FRAME_60, 5)
    expect(ups.length).toBeGreaterThan(0)
    expect(c.rungIndex).toBeLessThan(down)
  })

  it('does not oscillate between two rungs with a borderline GPU', () => {
    const c = new AdaptiveQualityController('high')
    // In-band GPU time (between up and down thresholds) at a steady 60 fps.
    const mid = FRAME_60 * ((DEFAULT_ADAPTIVE_CONFIG.upRatio + 1) / 2)
    run(c, 6000, 25, 24)
    const settled = c.rungIndex
    expect(run(c, 120_000, FRAME_60, mid)).toEqual([])
    expect(c.rungIndex).toBe(settled)
  })

  it('without GPU timing, probes up slowly and backs off after a failed probe', () => {
    const c = new AdaptiveQualityController('high')
    run(c, 6000, 25, null)
    const down = c.rungIndex
    expect(down).toBeGreaterThan(0)

    // Steady frames: nothing for well under the probe interval…
    expect(run(c, DEFAULT_ADAPTIVE_CONFIG.probeUpMs - 1000, FRAME_60, null)).toEqual([])
    // …then one rung up.
    const probe = run(c, 2000, FRAME_60, null)
    expect(probe).toHaveLength(1)

    // The probe fails (pressure right away) → one rung back down, and the next probe waits longer.
    expect(run(c, 4000, 25, null)).toHaveLength(1)
    expect(c.rungIndex).toBe(down)
    expect(run(c, DEFAULT_ADAPTIVE_CONFIG.probeUpMs + 2000, FRAME_60, null)).toEqual([])
  })

  it('reset() restarts from the top of a new ceiling', () => {
    const c = new AdaptiveQualityController('high')
    run(c, 6000, 25, 24)
    c.reset('medium')
    expect(c.rung).toEqual({ preset: 'medium', renderScale: 1 })
  })
})
