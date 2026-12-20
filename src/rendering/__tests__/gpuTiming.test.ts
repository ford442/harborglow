import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createGpuTimestampResolver,
  getGpuTiming,
  recordGpuTiming,
  rendererTracksTimestamps,
  resetGpuTiming,
} from '../gpuTiming'

afterEach(() => resetGpuTiming())

describe('gpuTiming', () => {
  it('starts unavailable and seeds the average with the first frame', () => {
    expect(getGpuTiming().available).toBe(false)
    recordGpuTiming(6, 2)
    expect(getGpuTiming()).toMatchObject({ available: true, renderMs: 6, computeMs: 2, smoothedMs: 8 })
    recordGpuTiming(16, 2)
    const t = getGpuTiming()
    expect(t.smoothedMs).toBeGreaterThan(8)
    expect(t.smoothedMs).toBeLessThan(18)
  })

  it('ignores empty or invalid resolves (pool had no queries)', () => {
    recordGpuTiming(undefined, undefined)
    recordGpuTiming(Number.NaN, -1)
    expect(getGpuTiming().available).toBe(false)
  })

  it('only treats renderers with an active timestamp backend as timed', () => {
    const resolveTimestampsAsync = vi.fn()
    expect(rendererTracksTimestamps({ backend: { trackTimestamp: true }, resolveTimestampsAsync })).toBe(true)
    expect(rendererTracksTimestamps({ backend: { trackTimestamp: false }, resolveTimestampsAsync })).toBe(false)
    expect(rendererTracksTimestamps({})).toBe(false)
  })

  it('resolves render and compute pools, one resolve in flight at a time', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => {
      release = r
    })
    const resolveTimestampsAsync = vi.fn(async (type?: 'render' | 'compute') => {
      await gate
      return type === 'render' ? 5 : 1
    })
    const resolve = createGpuTimestampResolver({ backend: { trackTimestamp: true }, resolveTimestampsAsync })
    resolve()
    resolve()
    expect(resolveTimestampsAsync).toHaveBeenCalledTimes(2)
    release()
    await gate
    await new Promise((r) => setTimeout(r, 0))
    expect(getGpuTiming()).toMatchObject({ renderMs: 5, computeMs: 1 })
    resolve()
    expect(resolveTimestampsAsync).toHaveBeenCalledTimes(4)
  })
})
