import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore, type Ship } from '../../store/useGameStore'
import {
  DEFAULT_ATTACHMENT_CONFIG,
  MAGNET_MAX_STEP,
  findBindCandidate,
  isBindTargetLive,
  stepMagnet,
  triggerInstallation,
} from '../attachmentSystem'
import { swaySystem } from '../swaySystem'

function ship(id: string, points: Array<[string, [number, number, number]]>, at: [number, number, number] = [0, 0, 0]): Ship {
  return {
    id,
    type: 'cruise',
    modelName: 'test',
    position: at,
    length: 100,
    attachmentPoints: points.map(([partName, position]) => ({ partName, position, rotation: [0, 0, 0] })),
  } as Ship
}

const cfg = DEFAULT_ATTACHMENT_CONFIG

beforeEach(() => {
  useGameStore.setState({ ships: [], installedUpgrades: [], craneUpgrades: [] })
  swaySystem.clearMagneticGuidance()
})

describe('findBindCandidate', () => {
  it('returns the nearest point in range, not the first one listed', () => {
    const ships = [ship('a', [['far', [0, 0, 1.9]], ['near', [0, 0, 0.4]]])]
    expect(findBindCandidate(ships, { x: 0, y: 0, z: 0 }, true, cfg)?.partName).toBe('near')
  })

  it('compares across ships and honours the ship offset', () => {
    const ships = [ship('a', [['p', [0, 0, 0]]], [0, 0, 1.8]), ship('b', [['q', [0, 0, 0]]], [0, 0, -0.3])]
    expect(findBindCandidate(ships, { x: 0, y: 0, z: 0 }, true, cfg)?.shipId).toBe('b')
  })

  it('needs the twistlock, range, and an un-installed point', () => {
    const ships = [ship('a', [['p', [0, 0, 1]]])]
    expect(findBindCandidate(ships, { x: 0, y: 0, z: 0 }, false, cfg)).toBeNull()
    expect(findBindCandidate(ships, { x: 0, y: 0, z: 5 }, true, cfg)).toBeNull()
    useGameStore.setState({ installedUpgrades: [{ shipId: 'a', partName: 'p', installed: true, installedAt: 0 }] })
    expect(findBindCandidate(ships, { x: 0, y: 0, z: 0 }, true, cfg)).toBeNull()
  })
})

describe('triggerInstallation', () => {
  it('installs once and reports success; repeats and missing ships are refused without side effects', () => {
    useGameStore.setState({ ships: [ship('a', [['p', [0, 0, 0]]])] })
    let completed = 0
    const done = () => { completed++ }

    expect(triggerInstallation('a', 'p', [0, 0, 0], done)).toBe(true)
    expect(triggerInstallation('a', 'p', [0, 0, 0], done)).toBe(false)
    expect(triggerInstallation('ghost', 'p', [0, 0, 0], done)).toBe(false)

    expect(completed).toBe(1)
    expect(useGameStore.getState().installedUpgrades.filter((u) => u.partName === 'p')).toHaveLength(1)
  })
})

describe('isBindTargetLive', () => {
  it('is false for a removed ship, an unknown part, and an installed part', () => {
    const ships = [ship('a', [['p', [0, 0, 0]]])]
    useGameStore.setState({ ships })
    expect(isBindTargetLive(ships, 'a', 'p')).toBe(true)
    expect(isBindTargetLive(ships, 'a', 'nope')).toBe(false)
    expect(isBindTargetLive(ships, 'gone', 'p')).toBe(false)
    useGameStore.setState({ installedUpgrades: [{ shipId: 'a', partName: 'p', installed: true, installedAt: 0 }] })
    expect(isBindTargetLive(ships, 'a', 'p')).toBe(false)
  })
})

describe('stepMagnet', () => {
  /** Pull a spreader 2 m towards a target for `seconds` at `fps`; return x(t). */
  function pull(fps: number, seconds: number): number[] {
    swaySystem.clearMagneticGuidance()
    let x = 0
    const out: number[] = []
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      x += stepMagnet(2 - x, 0, 1 / fps, cfg, 0).worldDeltaX
      out.push(x)
    }
    return out
  }

  it('never integrates with a step larger than MAGNET_MAX_STEP, whatever the frame time', () => {
    // 2/c where c = 2ζ·2π·f: the explicit damping term is unstable above this.
    const c = 2 * cfg.magneticDampingRatio * cfg.magneticStrength * 2 * Math.PI
    expect(MAGNET_MAX_STEP).toBeLessThan(2 / c)
  })

  it.each([144, 60, 30, 20])('converges monotonically-ish with no blow-up at %i fps', (fps) => {
    const xs = pull(fps, 3)
    expect(xs.every(Number.isFinite)).toBe(true)
    expect(Math.abs(xs[xs.length - 1] - 2)).toBeLessThan(0.02)
    expect(Math.max(...xs)).toBeLessThan(2.1) // ζ = 0.85: sub-percent overshoot only
  })

  it('traces the same path at any frame rate', () => {
    const at = (fps: number) => pull(fps, 1)[fps - 1]
    expect(Math.abs(at(60) - at(20))).toBeLessThan(0.05)
    expect(Math.abs(at(60) - at(144))).toBeLessThan(0.05)
  })
})
