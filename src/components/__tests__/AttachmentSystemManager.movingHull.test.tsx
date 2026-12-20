// The grab → magnet → bind → install flow against a hull that MOVES while it is
// being grabbed. 426e73d pinned this flow for a static hull; here the point's
// world position changes after the magnet / bind acquired it:
//   - "drift": the store's ship.position changes (what a host patch or a
//     physics-synced hull does);
//   - "pose": a live hull pose is published (heave / roll / departure slide,
//     which never reach the store). See attachmentSystemHullPose.ts.
// Harness is the same as AttachmentSystemManager.test.tsx: useFrame is captured
// and driven by hand, the component rendered once with react-dom/server.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type FrameCb = (state: { clock: { elapsedTime: number } }, delta: number) => void
const frameCallbacks: FrameCb[] = []

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: FrameCb) => { frameCallbacks.push(cb) },
  useThree: () => ({ camera: { position: { x: 0, y: 20, z: 50 } } }),
}))
vi.mock('../../rendering/CommitProfiler', () => ({
  CommitProfiler: ({ children }: { children?: unknown }) => children ?? null,
}))
vi.mock('../MagicalInstallFlash', () => ({ default: () => null }))
vi.mock('../InstallationFeedback', () => ({ default: () => null }))
vi.mock('../../systems/soundEffects', () => ({
  playSound: vi.fn(),
  playInstallationCelebration: vi.fn(),
}))
vi.mock('../../systems/craneSoundSystem', () => ({ playInstallationLock: vi.fn() }))
vi.mock('../../scenes/particles/fxBus', () => ({ triggerEmitter: vi.fn() }))
vi.mock('../../systems/economySystem', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../systems/economySystem')>()),
  economySystem: { recordInstallation: vi.fn(() => ({})) },
}))
vi.mock('../../systems/trainingSystem', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../systems/trainingSystem')>()),
  trainingSystem: { recordInstallation: vi.fn() },
}))

import { useGameStore, type Ship } from '../../store/useGameStore'
import { craneKinematics, getCraneKinematics } from '../../systems/crane/craneKinematics'
import { swaySystem } from '../../systems/swaySystem'
import { DEFAULT_ATTACHMENT_CONFIG } from '../../systems/attachmentSystem'
import { getAttachPointWorldPosition, resetHullPoses, setHullPose } from '../../systems/attachmentSystemHullPose'
import { playInstallationLock } from '../../systems/craneSoundSystem'
import AttachmentSystemManager from '../AttachmentSystemManager'

const DT = 1 / 60
const POINT: [number, number, number] = [10, 10, 0]

function makeShip(): Ship {
  return {
    id: 'ship-1',
    type: 'cruise',
    modelName: 'test',
    position: [0, 0, 0],
    length: 100,
    attachmentPoints: [{ partName: 'funnel1', position: POINT, rotation: [0, 0, 0] }],
  } as Ship
}

let clock = 0
let frame: FrameCb

function mount(): void {
  frameCallbacks.length = 0
  renderToStaticMarkup(createElement(AttachmentSystemManager))
  expect(frameCallbacks).toHaveLength(1)
  frame = frameCallbacks[0]
}

function tick(dt: number, player?: () => void): void {
  player?.()
  clock += dt
  frame({ clock: { elapsedTime: clock } }, dt)
}

const pos = () => getCraneKinematics().spreaderPos
const installed = () => useGameStore.getState().installedUpgrades
const ship = () => useGameStore.getState().ships[0]

/** Live world position of the test point, however the hull is moving. */
const livePoint = () => getAttachPointWorldPosition(ship(), ship().attachmentPoints[0])

function dist(a: { x: number; y: number; z: number }, b: [number, number, number]): number {
  return Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2])
}

function setShipPosition(x: number, y: number, z: number): void {
  useGameStore.setState((s) => ({ ships: s.ships.map((sh) => ({ ...sh, position: [x, y, z] })) }))
}

/**
 * Run until the point is installed (or `max` frames). Returns the hook-to-point
 * distance on the very frame the install registered, or null if it never did.
 */
function runUntilInstalled(max: number, player?: () => void): number | null {
  for (let i = 0; i < max; i++) {
    tick(DT, player)
    if (installed().length > 0) return dist(pos(), livePoint())
  }
  return null
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  clock = 0
  resetHullPoses()
  craneKinematics.getState().reset()
  swaySystem.clearMagneticGuidance()
  useGameStore.setState({
    ships: [makeShip()],
    installedUpgrades: [],
    craneUpgrades: [],
    twistlockEngaged: false,
    attachmentSystemConfig: { ...DEFAULT_ATTACHMENT_CONFIG },
    joystickLeft: { x: 0, y: 0 },
    joystickRight: { x: 0, y: 0 },
  })
  mount()
})

describe('magnet on a drifting hull (store position changes)', () => {
  it('tracks the point where it IS, not where it was when the magnet grabbed it', () => {
    getCraneKinematics().setSpreaderPos({ x: 7, y: 10, z: 0 })
    let hullX = 0
    for (let i = 0; i < 180; i++) {
      tick(DT, () => { hullX += 2 / 60; setShipPosition(hullX, 0, 0) }) // 2 m/s for 3 s = 6 m
    }
    // A spring tracking a 2 m/s ramp lags ~2ζ/ω·v ≈ 0.14 m; anything near 6 m means it chased a ghost.
    expect(Math.abs(pos().x - (hullX + POINT[0]))).toBeLessThan(0.4)
  })

  it('does not overshoot the point once the hull stops drifting', () => {
    getCraneKinematics().setSpreaderPos({ x: 7, y: 10, z: 0 })
    let hullX = 0
    for (let i = 0; i < 120; i++) tick(DT, () => { hullX += 2 / 60; setShipPosition(hullX, 0, 0) })
    let overshoot = 0
    for (let i = 0; i < 120; i++) {
      tick(DT)
      overshoot = Math.max(overshoot, pos().x - (hullX + POINT[0]))
    }
    expect(overshoot).toBeLessThan(0.3)
    expect(Math.abs(pos().x - (hullX + POINT[0]))).toBeLessThan(0.1)
  })
})

describe('bind → install on a moving hull', () => {
  it('glides onto the live point: the install lands on it, not on where it was 150 ms ago', () => {
    useGameStore.setState({ twistlockEngaged: true })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 1.5 })
    let hullZ = 0
    const d = runUntilInstalled(60, () => { hullZ += 3 / 60; setShipPosition(0, 0, hullZ) }) // 3 m/s drift
    expect(d).not.toBeNull()
    expect(d!).toBeLessThan(0.01)
    expect(playInstallationLock).toHaveBeenCalledTimes(1)
  })

  it('refuses a hull sliding THROUGH a stationary hook (relative speed 8 m/s > captureVelocity)', () => {
    useGameStore.setState({
      twistlockEngaged: true,
      attachmentSystemConfig: { ...DEFAULT_ATTACHMENT_CONFIG, magneticEnabled: false },
    })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 0 })
    let hullZ = -4
    for (let i = 0; i < 60; i++) tick(DT, () => { hullZ += 8 / 60; setShipPosition(0, 0, hullZ) })
    expect(installed()).toHaveLength(0)
    expect(playInstallationLock).not.toHaveBeenCalled()
  })

  it('still grabs when the operator matches a fast hull (relative speed ~0, absolute 8 m/s)', () => {
    useGameStore.setState({
      twistlockEngaged: true,
      attachmentSystemConfig: { ...DEFAULT_ATTACHMENT_CONFIG, magneticEnabled: false },
    })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 1.5 })
    let hullZ = 0
    const step = 8 / 60
    const d = runUntilInstalled(60, () => {
      hullZ += step
      setShipPosition(0, 0, hullZ)
      getCraneKinematics().setSpreaderPos({ ...pos(), z: pos().z + step })
    })
    expect(d).not.toBeNull()
    expect(d!).toBeLessThan(0.01)
  })
})

describe('bind → install on a hull whose motion is NOT in the store (published pose)', () => {
  it('follows crane-mode heave: lands on the lifted point, not the berth', () => {
    useGameStore.setState({ twistlockEngaged: true })
    // 0.8 m heave at 0.5 Hz, ~0.77 m up when the glide finishes.
    const heave = () => setHullPose('ship-1', 0, 0.8 * Math.sin(2 * Math.PI * 0.5 * (clock + DT + 0.25)), 0)
    heave()
    getCraneKinematics().setSpreaderPos({ x: 10, y: livePoint()[1], z: 1.5 })
    const d = runUntilInstalled(60, heave)
    expect(d).not.toBeNull()
    expect(d!).toBeLessThan(0.01)
    // ... and that is genuinely off the berth point, so this test cannot pass by accident.
    expect(Math.abs(pos().y - POINT[1])).toBeGreaterThan(0.5)
  })

  it('installs on the live point of a rolling hull, with a single lock cue', () => {
    useGameStore.setState({ twistlockEngaged: true })
    // ±5° roll at 0.25 Hz (peak point speed ~1.9 m/s at this lever arm), starting rolled over.
    const roll = () => {
      const a = 0.087 * Math.sin(2 * Math.PI * 0.25 * (clock + DT) + Math.PI / 2)
      setHullPose('ship-1', 0, 0, 0, 0, 0, Math.sin(a / 2), Math.cos(a / 2))
    }
    roll()
    const p = livePoint()
    getCraneKinematics().setSpreaderPos({ x: p[0], y: p[1], z: p[2] + 1.5 })
    const d = runUntilInstalled(60, roll)
    expect(d).not.toBeNull()
    expect(d!).toBeLessThan(0.01)
    expect(playInstallationLock).toHaveBeenCalledTimes(1)
  })

  it('refuses a hull departing at 20 m/s past a stationary hook', () => {
    useGameStore.setState({
      twistlockEngaged: true,
      attachmentSystemConfig: { ...DEFAULT_ATTACHMENT_CONFIG, magneticEnabled: false },
    })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 0 })
    let z = -10
    for (let i = 0; i < 60; i++) tick(DT, () => { z += 20 / 60; setHullPose('ship-1', 0, 0, z) })
    expect(installed()).toHaveLength(0)
  })
})

describe('regression guard for the relative-speed gate (static hull)', () => {
  // The gate now counts the magnet's own pull (it must, to let it track a hull). It must
  // not bring back 426e73d's self-cancelling bind: from any approach inside the snap
  // radius (the magnet pulls XZ only, so vertical offsets start inside installDistance)
  // the pull -> bind -> install is one lock cue, one install.
  it.each([0.5, 1.5, 2.5, 3.5, 4.5])('static hull, grab from %f m: one bind, one lock cue', (d) => {
    useGameStore.setState({ twistlockEngaged: true })
    getCraneKinematics().setSpreaderPos({ x: 10 + d, y: 10, z: 0 })
    expect(runUntilInstalled(240)).not.toBeNull()
    expect(playInstallationLock).toHaveBeenCalledTimes(1)
  })

  it.each([['1.8 m above', 0, 1.8, 0], ['4 m along z', 0, 0, 4], ['diagonal', 3, 1, 3]])(
    'static hull, grab from %s: one bind, one lock cue',
    (_n, dx, dy, dz) => {
      useGameStore.setState({ twistlockEngaged: true })
      getCraneKinematics().setSpreaderPos({ x: 10 + dx, y: 10 + dy, z: dz })
      expect(runUntilInstalled(240)).not.toBeNull()
      expect(playInstallationLock).toHaveBeenCalledTimes(1)
    },
  )
})
