import { describe, expect, it } from 'vitest'
import {
  DASHBOARD_JUMP_DISTANCE,
  DASHBOARD_MAX_DT,
  clampFeedDt,
  stepFeedCamera,
} from '../dashboard/dashboardSmoothing'
import type { FeedCamera } from '../dashboard/dashboardTargets'

const cam = (x: number, fov = 60): FeedCamera => ({ position: [x, 10, 0], lookAt: [x, 0, 0], fov })

function expectFinite(c: FeedCamera): void {
  for (const n of [...c.position, ...c.lookAt, c.fov]) expect(Number.isFinite(n)).toBe(true)
}

describe('dashboard feed smoothing', () => {
  it('snaps on the first frame', () => {
    const out = stepFeedCamera(null, cam(5), 1 / 60, 4)
    expect(out.position).toEqual([5, 10, 0])
  })

  it('zero, negative and NaN dt hold the previous pose', () => {
    for (const dt of [0, -1, Number.NaN]) {
      const prev = cam(0)
      const out = stepFeedCamera(prev, cam(10), dt, 4)
      expect(out.position[0]).toBe(0)
      expectFinite(out)
    }
  })

  it('huge dt is clamped: one step never overshoots and stays partial', () => {
    expect(clampFeedDt(1e9)).toBe(DASHBOARD_MAX_DT)
    expect(clampFeedDt(Number.POSITIVE_INFINITY)).toBe(0)
    const out = stepFeedCamera(cam(0), cam(10), 1e9, 4)
    const expected = 10 * (1 - Math.exp(-4 * DASHBOARD_MAX_DT))
    expect(out.position[0]).toBeCloseTo(expected)
    expect(out.position[0]).toBeLessThan(10)
  })

  it('converges monotonically without overshoot', () => {
    let c: FeedCamera = cam(0)
    let last = 0
    for (let i = 0; i < 600; i++) {
      c = stepFeedCamera(c, cam(20, 40), 1 / 60, 3)
      expect(c.position[0]).toBeGreaterThanOrEqual(last)
      expect(c.position[0]).toBeLessThanOrEqual(20)
      last = c.position[0]
    }
    expect(c.position[0]).toBeCloseTo(20, 3)
    expect(c.fov).toBeCloseTo(40, 3)
  })

  it('a target jump beyond the threshold snaps instead of sweeping', () => {
    const out = stepFeedCamera(cam(0), cam(DASHBOARD_JUMP_DISTANCE + 1), 1 / 60, 2)
    expect(out.position[0]).toBe(DASHBOARD_JUMP_DISTANCE + 1)
  })

  it('a non-finite target holds the previous pose; non-finite previous snaps to target', () => {
    const held = stepFeedCamera(cam(3), { position: [Number.NaN, 0, 0], lookAt: [0, 0, 0], fov: 60 }, 1 / 60, 4)
    expect(held.position).toEqual([3, 10, 0])

    const recovered = stepFeedCamera({ position: [Number.NaN, 0, 0], lookAt: [0, 0, 0], fov: 60 }, cam(7), 1 / 60, 4)
    expect(recovered.position).toEqual([7, 10, 0])

    const bothBad = stepFeedCamera(
      { position: [Number.NaN, 0, 0], lookAt: [0, 0, 0], fov: 60 },
      { position: [0, 0, 0], lookAt: [0, Number.NaN, 0], fov: 60 },
      1 / 60,
      4,
    )
    expectFinite(bothBad)
  })

  it('smoothing 0 or NaN snaps', () => {
    expect(stepFeedCamera(cam(0), cam(10), 1 / 60, 0).position[0]).toBe(10)
    expect(stepFeedCamera(cam(0), cam(10), 1 / 60, Number.NaN).position[0]).toBe(10)
  })

  it('reuses the previous object (no per-frame allocation in the panel ref)', () => {
    const prev = cam(0)
    expect(stepFeedCamera(prev, cam(1), 1 / 60, 4)).toBe(prev)
  })
})
