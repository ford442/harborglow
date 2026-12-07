// Fallback logic for the Stage 2 3D hook feed (docs/systems/DASHBOARD.md): when
// the live PiP canvas has a frame the 2D canvas is cleared and carries only the
// HUD; otherwise the 2D schematic is drawn in the same call, so a feed never
// shows a blank frame. Fake handles
// stand in for the lazy 3D chunk; the canvas is a recording stub.
import { describe, expect, it, vi } from 'vitest'
import { drawFeedFrame } from '../operatorCabin/feedRenderer'
import type { FeedFrame } from '../operatorCabin/canvasDrawers'
import type { PipFeedHandle } from '../../systems/dashboard/dashboardFeed3d'
import { DASHBOARD_VIEWPORT_IDS } from '../../types/CameraPreset'

const W = 320
const H = 240

function stubCtx() {
  const calls: Array<[string, ...unknown[]]> = []
  const gradient = { addColorStop: vi.fn() }
  const record = (name: string, ret?: unknown) => (...args: unknown[]) => { calls.push([name, ...args]); return ret }
  const ctx: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '', globalAlpha: 1,
    measureText: (t: string) => ({ width: t.length * 5 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  }
  for (const m of ['fillRect', 'clearRect', 'strokeRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fill', 'arc', 'closePath', 'ellipse', 'setLineDash', 'fillText']) {
    ctx[m] = record(m)
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}

const frame: FeedFrame = {
  camera: { position: [0, 4, 0], lookAt: [0, -10, 0], fov: 68 },
  view: {
    requested: 'hook', source: 'hook', fallback: false,
    anchor: [0, 10, 0], position: [0, 14, 0], lookAt: [0, 0, 0], fov: 68, shipId: null, label: 'HOOK',
  },
  snapshot: {
    spreaderPos: { x: 0, y: 10, z: 0 }, craneHeight: 30, craneRotation: 0, ships: [], currentShipId: null, timeSeconds: 0,
  },
  installed: new Set(),
  twistlockEngaged: false,
  audio: { bass: 0, mid: 0, treble: 0 },
  accentColor: '#ff9500',
}

function fakePip(over: Partial<PipFeedHandle> = {}): PipFeedHandle & { setCamera: ReturnType<typeof vi.fn>; ready: ReturnType<typeof vi.fn> } {
  return {
    setCamera: vi.fn(),
    ready: vi.fn(() => true),
    setActive: vi.fn(),
    error: () => null,
    dispose: vi.fn(),
    ...over,
  } as never
}

const texts = (calls: Array<[string, ...unknown[]]>) => calls.filter((c) => c[0] === 'fillText').map((c) => c[1])
/** drawHookView's own backdrop: a full-feed fill that the PiP path must not draw over the 3D frame. */
const drewFullBackdrop = (calls: Array<[string, ...unknown[]]>) =>
  calls.some((c) => c[0] === 'fillRect' && c[1] === 0 && c[2] === 0 && c[3] === W && c[4] === H)

describe('drawFeedFrame', () => {
  it('draws the 2D hook feed when there is no 3D handle (the default)', () => {
    const { ctx, calls } = stubCtx()
    expect(drawFeedFrame(ctx, 'hook', W, H, frame, 0, null)).toBe('2d')
    expect(drewFullBackdrop(calls)).toBe(true)
    expect(texts(calls)).not.toContain('LIVE 3D')
    expect(texts(calls).some((t) => String(t).startsWith('TRK '))).toBe(true)
  })

  it('clears the 2D canvas and draws only the HUD when the PiP has a frame', () => {
    const { ctx, calls } = stubCtx()
    const pip = fakePip()
    expect(drawFeedFrame(ctx, 'hook', W, H, frame, 0, pip)).toBe('pip')
    expect(pip.setCamera).toHaveBeenCalledWith(frame.camera)
    expect(calls.some((c) => c[0] === 'clearRect' && c[1] === 0 && c[2] === 0 && c[3] === W && c[4] === H)).toBe(true)
    expect(drewFullBackdrop(calls)).toBe(false)
    expect(texts(calls)).toContain('LIVE 3D')
    expect(texts(calls).some((t) => String(t).startsWith('TRK '))).toBe(true) // telemetry still drawn
  })

  it('falls back to 2D while the PiP has no frame yet, without reporting an error', () => {
    const { ctx, calls } = stubCtx()
    const onError = vi.fn()
    const pip = fakePip({ ready: vi.fn(() => false) })
    expect(drawFeedFrame(ctx, 'hook', W, H, frame, 0, pip, onError)).toBe('2d')
    expect(pip.setCamera).toHaveBeenCalled() // still aimed, so the first frame matches the view
    expect(drewFullBackdrop(calls)).toBe(true)
    expect(texts(calls)).not.toContain('LIVE 3D')
    expect(calls.some((c) => c[0] === 'clearRect')).toBe(false)
    expect(onError).not.toHaveBeenCalled()
  })

  it('falls back to 2D and reports a handle that has failed', () => {
    const { ctx, calls } = stubCtx()
    const onError = vi.fn()
    const boom = new Error('device lost')
    const pip = fakePip({ error: () => boom })
    expect(drawFeedFrame(ctx, 'hook', W, H, frame, 0, pip, onError)).toBe('2d')
    expect(onError).toHaveBeenCalledExactlyOnceWith(boom)
    expect(pip.ready).not.toHaveBeenCalled()
    expect(drewFullBackdrop(calls)).toBe(true)
  })

  it('falls back to 2D and reports when ready() throws', () => {
    const { ctx, calls } = stubCtx()
    const onError = vi.fn()
    const pip = fakePip({ ready: vi.fn(() => { throw new Error('context lost') }) })
    expect(drawFeedFrame(ctx, 'hook', W, H, frame, 0, pip, onError)).toBe('2d')
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0]![0]).toBeInstanceOf(Error)
    expect(drewFullBackdrop(calls)).toBe(true)
    expect(texts(calls)).not.toContain('LIVE 3D')
  })

  it('wraps a non-Error throw', () => {
    const { ctx } = stubCtx()
    const onError = vi.fn()
    const pip = fakePip({ setCamera: vi.fn(() => { throw 'nope' }) })
    expect(drawFeedFrame(ctx, 'hook', W, H, frame, 0, pip, onError)).toBe('2d')
    expect(onError.mock.calls[0]![0]).toEqual(new Error('nope'))
  })

  it('survives a failing handle with no error callback', () => {
    const { ctx } = stubCtx()
    const pip = fakePip({ error: () => new Error('x') })
    expect(() => drawFeedFrame(ctx, 'hook', W, H, frame, 0, pip)).not.toThrow()
  })

  it('never lets any other feed use the 3D handle', () => {
    for (const id of DASHBOARD_VIEWPORT_IDS.filter((v) => v !== 'hook')) {
      const { ctx } = stubCtx()
      const pip = fakePip()
      expect(drawFeedFrame(ctx, id, W, H, frame, 0, pip), id).toBe('2d')
      expect(pip.setCamera, id).not.toHaveBeenCalled()
      expect(pip.ready, id).not.toHaveBeenCalled()
    }
  })

  it('draws every 2D feed without a handle', () => {
    for (const id of DASHBOARD_VIEWPORT_IDS) {
      const { ctx, calls } = stubCtx()
      expect(drawFeedFrame(ctx, id, W, H, frame, 1.5, null), id).toBe('2d')
      expect(calls.length, id).toBeGreaterThan(0)
    }
  })
})
