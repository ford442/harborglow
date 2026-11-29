import { describe, expect, it } from 'vitest'
import { getCameraPresetById } from '../cameraPresets'
import { DEFAULT_DASHBOARD_VIEWS } from '../dashboard/dashboardLayout'
import {
  HARBOR_CENTER,
  projectToFeed,
  resolveDashboardView,
  resolverForPresetMode,
  type DashboardSceneSnapshot,
  type ResolvedDashboardView,
} from '../dashboard/dashboardTargets'
import { DEFAULT_STORE_DASHBOARD_PRESETS } from '../../store/gameStoreTypes'
import type { DashboardViewEntry, DashboardViewportId } from '../../types/CameraPreset'

function snapshot(overrides: Partial<DashboardSceneSnapshot> = {}): DashboardSceneSnapshot {
  return {
    spreaderPos: { x: 4, y: 12, z: -6 },
    craneHeight: 15.5,
    craneRotation: 0.4,
    currentShipId: 'ship-a',
    timeSeconds: 10,
    ships: [
      {
        id: 'ship-a',
        type: 'cruise',
        name: 'Aurora',
        position: [40, 0, 20],
        length: 120,
        attachmentPoints: [{ partName: 'bow_light', position: [55, 9, 0] }],
      },
      { id: 'ship-b', type: 'tanker', position: [-60, 0, 30], length: 90 },
    ],
    ...overrides,
  }
}

function resolveDefault(viewportId: DashboardViewportId, snap: DashboardSceneSnapshot, patch: Partial<DashboardViewEntry> = {}): ResolvedDashboardView {
  const preset = getCameraPresetById(DEFAULT_STORE_DASHBOARD_PRESETS[viewportId])
  return resolveDashboardView(preset, { ...DEFAULT_DASHBOARD_VIEWS[viewportId], ...patch }, snap)
}

function expectFinite(view: ResolvedDashboardView): void {
  for (const v of [view.anchor, view.position, view.lookAt]) {
    expect(v).toHaveLength(3)
    for (const n of v) expect(Number.isFinite(n)).toBe(true)
  }
  expect(Number.isFinite(view.fov)).toBe(true)
}

describe('dashboard target resolvers', () => {
  it('default feeds resolve through distinct resolvers to distinct targets for the same state', () => {
    const snap = snapshot()
    const views = (['crane', 'hook', 'drone', 'underwater'] as const).map((id) => resolveDefault(id, snap))

    expect(views.map((v) => v.source)).toEqual(['crane', 'hook', 'orbit', 'ship'])
    for (const v of views) {
      expectFinite(v)
      expect(v.fallback).toBe(false)
    }
    // Pairwise distinct anchors or camera positions.
    for (let i = 0; i < views.length; i++) {
      for (let j = i + 1; j < views.length; j++) {
        const same = views[i].position.every((n, k) => Math.abs(n - views[j].position[k]) < 1e-6)
          && views[i].lookAt.every((n, k) => Math.abs(n - views[j].lookAt[k]) < 1e-6)
        expect(same, `${views[i].source} vs ${views[j].source}`).toBe(false)
      }
    }
  })

  it('hook tracks the spreader, ship tracks the ship, install-point tracks the part in world space', () => {
    const snap = snapshot()
    expect(resolveDefault('hook', snap).anchor).toEqual([4, 12, -6])
    expect(resolveDefault('underwater', snap).anchor).toEqual([40, 0, 20])
    const install = resolveDefault('drone', snap, { resolver: 'install-point', shipId: 'ship-a', partName: 'bow_light' })
    expect(install.source).toBe('install-point')
    expect(install.anchor).toEqual([95, 9, 20])
    expect(install.label).toContain('bow_light')
  })

  it('ship resolver follows entry.shipId over the current ship', () => {
    const view = resolveDefault('underwater', snapshot(), { shipId: 'ship-b' })
    expect(view.shipId).toBe('ship-b')
    expect(view.anchor).toEqual([-60, 0, 30])
  })

  it('crane resolver rotates its offset with the crane', () => {
    const a = resolveDefault('crane', snapshot({ craneRotation: 0 }), { offset: [10, 20, 0] })
    const b = resolveDefault('crane', snapshot({ craneRotation: Math.PI / 2 }), { offset: [10, 20, 0] })
    expect(a.anchor).toEqual(b.anchor)
    expect(a.position[0]).toBeCloseTo(14)
    expect(b.position[2]).toBeCloseTo(-16)
  })

  it('missing ship falls back to a finite harbor view, never null', () => {
    const snap = snapshot({ currentShipId: 'gone', ships: [] })
    const ship = resolveDefault('underwater', snap)
    expect(ship.fallback).toBe(true)
    expect(ship.source).toBe('free')
    expect(ship.anchor).toEqual(HARBOR_CENTER)
    expect(ship.label).toContain('NO TARGET')
    expectFinite(ship)

    const named = resolveDefault('drone', snap, { shipId: 'gone' })
    expect(named.fallback).toBe(true)
    expectFinite(named)
  })

  it('stale install point falls back to its ship, then to the hook', () => {
    const snap = snapshot()
    const noPart = resolveDefault('drone', snap, { resolver: 'install-point', shipId: 'ship-a', partName: 'removed' })
    expect(noPart.fallback).toBe(true)
    expect(noPart.source).toBe('ship')
    expect(noPart.anchor).toEqual([40, 0, 20])

    const noShip = resolveDefault('drone', snap, { resolver: 'install-point', shipId: 'sailed-away', partName: 'bow_light' })
    expect(noShip.fallback).toBe(true)
    expect(noShip.source).toBe('hook')
    expect(noShip.anchor).toEqual([4, 12, -6])
  })

  it('non-finite inputs never leak NaN into the camera', () => {
    const snap = snapshot({
      spreaderPos: { x: Number.NaN, y: Number.POSITIVE_INFINITY, z: 0 },
      craneRotation: Number.NaN,
      timeSeconds: Number.NaN,
      ships: [{ id: 'ship-a', type: 'cruise', position: [Number.NaN, 0, 0], length: Number.NaN }],
    })
    for (const id of ['crane', 'hook', 'drone', 'underwater'] as const) expectFinite(resolveDefault(id, snap))
    expectFinite(resolveDefault('hook', snap, { fov: Number.NaN, offset: [Number.NaN, 1, 2] }))
  })

  it('clamps fov', () => {
    expect(resolveDefault('hook', snapshot(), { fov: 500 }).fov).toBe(120)
    expect(resolveDefault('hook', snapshot(), { fov: 1 }).fov).toBe(10)
  })

  it('maps every preset mode to a resolver', () => {
    expect(resolverForPresetMode('spreader-relative')).toBe('hook')
    expect(resolverForPresetMode('crane-relative')).toBe('crane')
    expect(resolverForPresetMode('ship-relative')).toBe('ship')
    expect(resolverForPresetMode('drone-orbit')).toBe('orbit')
    expect(resolverForPresetMode('world-static')).toBe('free')
    expect(resolverForPresetMode('tug-relative')).toBe('free')
  })
})

describe('projectToFeed', () => {
  const cam = { position: [0, 0, 10] as [number, number, number], lookAt: [0, 0, 0] as [number, number, number], fov: 60 }

  it('puts the look-at point in the centre and rejects points behind the camera', () => {
    const c = projectToFeed([0, 0, 0], cam, 320, 240)
    expect(c?.x).toBeCloseTo(160)
    expect(c?.y).toBeCloseTo(120)
    expect(projectToFeed([0, 0, 20], cam, 320, 240)).toBeNull()
  })

  it('maps +X right and +Y up', () => {
    const p = projectToFeed([1, 1, 0], cam, 320, 240)!
    expect(p.x).toBeGreaterThan(160)
    expect(p.y).toBeLessThan(120)
  })

  it('handles a straight-down camera (hook / gantry presets)', () => {
    const down = { position: [0, 20, 0] as [number, number, number], lookAt: [0, 0, 0] as [number, number, number], fov: 60 }
    const p = projectToFeed([5, 0, 0], down, 320, 240)
    expect(p).not.toBeNull()
    expect(Number.isFinite(p!.x) && Number.isFinite(p!.y)).toBe(true)
  })

  it('returns null for a degenerate camera', () => {
    expect(projectToFeed([1, 1, 1], { position: [0, 0, 0], lookAt: [0, 0, 0], fov: 60 }, 320, 240)).toBeNull()
  })
})
