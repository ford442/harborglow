// Drives AttachmentSystemManager's real per-frame callback (grab → magnet → bind
// → install) without a canvas: `useFrame` is captured and called by hand, and the
// component is rendered once with react-dom/server so its hooks run.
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
import { playInstallationLock } from '../../systems/craneSoundSystem'
import { economySystem } from '../../systems/economySystem'
import AttachmentSystemManager from '../AttachmentSystemManager'

function makeShip(points: Array<[string, [number, number, number]]>): Ship {
  return {
    id: 'ship-1',
    type: 'cruise',
    modelName: 'test',
    position: [0, 0, 0],
    length: 100,
    attachmentPoints: points.map(([partName, position]) => ({ partName, position, rotation: [0, 0, 0] })),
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

/** One render frame. `player` emulates stepCrane writing the pose before the manager runs. */
function tick(dt: number, player?: () => void): void {
  player?.()
  clock += dt
  frame({ clock: { elapsedTime: clock } }, dt)
}

function run(frames: number, dt = 1 / 60, player?: () => void): void {
  for (let i = 0; i < frames; i++) tick(dt, player)
}

const pos = () => getCraneKinematics().spreaderPos
const installed = () => useGameStore.getState().installedUpgrades

beforeEach(() => {
  vi.clearAllMocks()
  // useScreenShake animates with rAF; the node test env has none.
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  clock = 0
  craneKinematics.getState().reset()
  swaySystem.clearMagneticGuidance()
  useGameStore.setState({
    ships: [],
    installedUpgrades: [],
    craneUpgrades: [],
    twistlockEngaged: false,
    attachmentSystemConfig: { ...DEFAULT_ATTACHMENT_CONFIG },
    joystickLeft: { x: 0, y: 0 },
    joystickRight: { x: 0, y: 0 },
  })
  mount()
})

describe('bind (grab → install)', () => {
  it('completes a 1.5 m bind in one go with a single lock cue', () => {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: true })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 1.5 })

    run(30)

    expect(installed().map((u) => u.partName)).toEqual(['funnel1'])
    expect(playInstallationLock).toHaveBeenCalledTimes(1)
    // The bind should land the spreader on the point, not stall short of it.
    expect(pos().z).toBeCloseTo(0, 1)
  })

  it('still refuses to grab while the operator flies through faster than captureVelocity', () => {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: true })
    // 0.2 m/frame = 12 m/s sweep along z straight through the point.
    let z = -3
    run(30, 1 / 60, () => {
      z += 0.2
      getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z })
    })
    expect(installed()).toHaveLength(0)
    expect(playInstallationLock).not.toHaveBeenCalled()
  })

  it('does not install an already-installed point again when the target changed mid-bind', () => {
    useGameStore.setState({
      ships: [makeShip([['funnel1', [10, 10, 0]], ['funnel2', [10, 10, 1.2]]])],
      twistlockEngaged: true,
    })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 0.6 })
    run(3) // bind has started towards the nearest point
    const first = [...installed()]
    expect(first).toHaveLength(0)

    // Another system (queue / host patch) installs the bound point while we bind to it.
    const bound = 'funnel1'
    useGameStore.getState().installUpgrade('ship-1', bound)
    run(30)

    const perPart = installed().reduce<Record<string, number>>((acc, u) => {
      acc[u.partName] = (acc[u.partName] ?? 0) + 1
      return acc
    }, {})
    expect(perPart[bound]).toBe(1)
    expect(vi.mocked(economySystem.recordInstallation).mock.calls.length).toBeLessThanOrEqual(1)
  })
})

describe('release', () => {
  it('lets go of a magnet target whose ship was removed (no hook held on empty air)', () => {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: false })
    getCraneKinematics().setSpreaderPos({ x: 7, y: 10, z: 0 })
    run(90) // magnet has pulled the spreader onto the point
    expect(pos().x).toBeCloseTo(10, 1)

    useGameStore.getState().removeShip('ship-1')
    // Operator nudges away; nothing may pull it back to the ghost point.
    getCraneKinematics().setSpreaderPos({ x: 8, y: 10, z: 0 })
    run(60)
    expect(pos().x).toBeCloseTo(8, 3)
  })

  it('abandons a bind (no install, no payout) when the ship is removed mid-glide', () => {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: true })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 1.5 })
    run(3)
    useGameStore.getState().removeShip('ship-1')
    run(30)
    expect(installed()).toHaveLength(0)
    expect(economySystem.recordInstallation).not.toHaveBeenCalled()
  })

  it('stops binding when the operator lets go of the twistlock, and can re-grab cleanly', () => {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: true })
    getCraneKinematics().setSpreaderPos({ x: 10, y: 10, z: 1.5 })
    run(3)
    useGameStore.setState({ twistlockEngaged: false })
    run(20)
    expect(installed()).toHaveLength(0)

    useGameStore.setState({ twistlockEngaged: true })
    run(30)
    expect(installed().map((u) => u.partName)).toEqual(['funnel1'])
  })
})

describe('magnet', () => {
  function pullFor(seconds: number, fps: number): { x: number; maxStep: number; overshoot: number } {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: false })
    getCraneKinematics().setSpreaderPos({ x: 7, y: 10, z: 0 })
    const dt = 1 / fps
    let maxStep = 0
    let overshoot = 0
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      const before = pos().x
      tick(dt)
      maxStep = Math.max(maxStep, Math.abs(pos().x - before))
      overshoot = Math.max(overshoot, pos().x - 10)
    }
    return { x: pos().x, maxStep, overshoot }
  }

  it.each([60, 30, 20])('converges without ringing or blow-up at %i fps', (fps) => {
    const r = pullFor(3, fps)
    expect(Number.isFinite(r.x)).toBe(true)
    expect(Math.abs(r.x - 10)).toBeLessThan(0.15)
    expect(r.overshoot).toBeLessThan(0.3)
    expect(r.maxStep).toBeLessThan(0.5)
  })

  it('is frame-rate independent (same pull whether 60 or 20 fps)', () => {
    const at60 = pullFor(0.5, 60).x
    craneKinematics.getState().reset()
    swaySystem.clearMagneticGuidance()
    const at20 = pullFor(0.5, 20).x
    expect(Math.abs(at60 - at20)).toBeLessThan(0.25)
  })

  it('keeps trolley and cable depth coherent with the pose it writes', () => {
    useGameStore.setState({ ships: [makeShip([['funnel1', [10, 10, 0]]])], twistlockEngaged: false })
    getCraneKinematics().setSpreaderPos({ x: 7, y: 10, z: 0 })
    run(60)
    const k = getCraneKinematics()
    expect(k.trolleyPosition).toBeCloseTo(0.5 + k.spreaderPos.x / 40, 3)
    expect(k.cableDepth).toBeCloseTo(20 - k.spreaderPos.y, 3)
  })
})
