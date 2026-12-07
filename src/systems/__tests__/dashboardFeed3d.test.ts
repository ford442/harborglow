import { describe, expect, it } from 'vitest'
import {
  DASH3D_HEIGHT,
  DASH3D_MAX_FPS,
  DASH3D_VIEWPORTS,
  DASH3D_WIDTH,
  decideFeedRenderer,
  hasWebgpuSurface,
  isDash3dFlagEnabled,
  pipFrameDue,
  type Feed3dInput,
} from '../dashboard/dashboardFeed3d'
import { DASHBOARD_VIEWPORT_IDS } from '../../types/CameraPreset'

const ok: Feed3dInput = { flag: true, viewportId: 'hook', narrow: false, lowQuality: false, webgpu: true, failed: false }

describe('isDash3dFlagEnabled', () => {
  it('is on only for dash3d=1', () => {
    expect(isDash3dFlagEnabled('?dash3d=1')).toBe(true)
    expect(isDash3dFlagEnabled('dash3d=1')).toBe(true)
    expect(isDash3dFlagEnabled('?wireframe=0&screenshot=1&dash3d=1')).toBe(true)
  })

  it('defaults to off', () => {
    expect(isDash3dFlagEnabled('')).toBe(false)
    expect(isDash3dFlagEnabled(undefined)).toBe(false)
    expect(isDash3dFlagEnabled(null)).toBe(false)
    expect(isDash3dFlagEnabled('?wireframe=0')).toBe(false)
  })

  it('rejects every other value', () => {
    for (const v of ['0', 'true', 'yes', '', '2', '01', ' 1', '1 ']) {
      expect(isDash3dFlagEnabled(`?dash3d=${encodeURIComponent(v)}`), JSON.stringify(v)).toBe(false)
    }
    expect(isDash3dFlagEnabled('?dash3d')).toBe(false)
    expect(isDash3dFlagEnabled('?xdash3d=1')).toBe(false)
  })
})

describe('decideFeedRenderer', () => {
  it('uses 3D only when every condition holds', () => {
    expect(decideFeedRenderer(ok)).toEqual({ use3d: true, reason: 'enabled' })
  })

  it('stays 2D with the flag off, whatever else is true', () => {
    expect(decideFeedRenderer({ ...ok, flag: false })).toEqual({ use3d: false, reason: 'flag-off' })
  })

  it('only the hook feed is eligible', () => {
    expect(DASH3D_VIEWPORTS).toEqual(['hook'])
    for (const id of DASHBOARD_VIEWPORT_IDS) {
      const d = decideFeedRenderer({ ...ok, viewportId: id })
      expect(d.use3d, id).toBe(id === 'hook')
      if (id !== 'hook') expect(d.reason).toBe('not-3d-feed')
    }
  })

  it('falls back on a narrow viewport', () => {
    expect(decideFeedRenderer({ ...ok, narrow: true })).toEqual({ use3d: false, reason: 'narrow' })
  })

  it('falls back at low quality (no RenderPipeline, shared frame-buffer target would thrash)', () => {
    expect(decideFeedRenderer({ ...ok, lowQuality: true })).toEqual({ use3d: false, reason: 'low-quality' })
  })

  it('falls back without WebGPU', () => {
    expect(decideFeedRenderer({ ...ok, webgpu: false })).toEqual({ use3d: false, reason: 'no-webgpu' })
  })

  it('falls back after an error', () => {
    expect(decideFeedRenderer({ ...ok, failed: true })).toEqual({ use3d: false, reason: 'error' })
  })

  it('reports the first reason in precedence order when several apply', () => {
    const all = { flag: false, viewportId: 'crane' as const, narrow: true, lowQuality: true, webgpu: false, failed: true }
    expect(decideFeedRenderer(all).reason).toBe('flag-off')
    expect(decideFeedRenderer({ ...all, flag: true }).reason).toBe('not-3d-feed')
    expect(decideFeedRenderer({ ...all, flag: true, viewportId: 'hook' }).reason).toBe('narrow')
    expect(decideFeedRenderer({ ...all, flag: true, viewportId: 'hook', narrow: false }).reason).toBe('low-quality')
    expect(decideFeedRenderer({ ...all, flag: true, viewportId: 'hook', narrow: false, lowQuality: false }).reason).toBe('no-webgpu')
    expect(decideFeedRenderer({ ...all, flag: true, viewportId: 'hook', narrow: false, lowQuality: false, webgpu: true }).reason).toBe('error')
  })

  it('never selects 3D for any input combination that has a blocker', () => {
    const bools = [false, true]
    for (const flag of bools) for (const narrow of bools) for (const lowQuality of bools) for (const webgpu of bools) for (const failed of bools) {
      for (const viewportId of DASHBOARD_VIEWPORT_IDS) {
        const d = decideFeedRenderer({ flag, viewportId, narrow, lowQuality, webgpu, failed })
        const allClear = flag && viewportId === 'hook' && !narrow && !lowQuality && webgpu && !failed
        expect(d.use3d).toBe(allClear)
      }
    }
  })
})

describe('hasWebgpuSurface', () => {
  it('reads navigator.gpu', () => {
    expect(hasWebgpuSurface({ gpu: {} })).toBe(true)
    expect(hasWebgpuSurface({})).toBe(false)
    expect(hasWebgpuSurface({ gpu: undefined })).toBe(false)
    expect(hasWebgpuSurface(null)).toBe(false)
    expect(hasWebgpuSurface(undefined as never)).toBe(hasWebgpuSurface())
  })
})

describe('pipFrameDue', () => {
  it('renders the first frame', () => {
    expect(pipFrameDue(1000, null, false)).toBe(true)
  })

  it('never renders while a readback is in flight', () => {
    expect(pipFrameDue(1000, null, true)).toBe(false)
    expect(pipFrameDue(5000, 0, true)).toBe(false)
  })

  it('caps the rate at DASH3D_MAX_FPS with slack for rAF jitter', () => {
    expect(DASH3D_MAX_FPS).toBe(30)
    expect(pipFrameDue(1010, 1000, false)).toBe(false)
    expect(pipFrameDue(1016.7, 1000, false)).toBe(false) // one 60 Hz tick later
    expect(pipFrameDue(1033.4, 1000, false)).toBe(true) // two ticks later
    expect(pipFrameDue(1032.4, 1000, false)).toBe(true) // jitter slack
  })

  it('a 60 Hz display really gets 30 fps', () => {
    let last: number | null = null
    let rendered = 0
    for (let i = 0; i < 600; i++) {
      const now = i * (1000 / 60)
      if (pipFrameDue(now, last, false)) { last = now; rendered++ }
    }
    expect(rendered).toBe(300)
  })

  it('honours a custom cap', () => {
    expect(pipFrameDue(1060, 1000, false, 15)).toBe(false)
    expect(pipFrameDue(1066, 1000, false, 15)).toBe(true)
  })

  it('survives bad input', () => {
    expect(pipFrameDue(NaN, 0, false)).toBe(false)
    expect(pipFrameDue(1000, NaN, false)).toBe(true)
    expect(pipFrameDue(100, 5000, false)).toBe(true) // clock went backwards
    expect(pipFrameDue(1040, 1000, false, 0)).toBe(true) // bad cap → default
    expect(pipFrameDue(1010, 1000, false, NaN)).toBe(false)
  })
})

describe('PiP canvas size', () => {
  it('is a positive whole 4:3 size, matching the panel canvas', () => {
    expect(Number.isInteger(DASH3D_WIDTH) && DASH3D_WIDTH > 0).toBe(true)
    expect(Number.isInteger(DASH3D_HEIGHT) && DASH3D_HEIGHT > 0).toBe(true)
    expect(DASH3D_WIDTH * 3).toBe(DASH3D_HEIGHT * 4)
  })
})
