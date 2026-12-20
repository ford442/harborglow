import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore, type Ship } from '../../store/useGameStore'
import {
  DEFAULT_ATTACHMENT_CONFIG,
  calculateAttachmentState,
  checkInstallationTrigger,
  findBindCandidate,
  findNearestAttachmentPoint,
  getVisibleAttachmentPoints,
} from '../attachmentSystem'
import {
  clearHullPose,
  getAttachPointWorldPosition,
  resetHullPoses,
  setHullPose,
} from '../attachmentSystemHullPose'
import { craneKinematics } from '../crane/craneKinematics'
import { spreaderNearAttachment } from '../cranePhysics'

const cfg = DEFAULT_ATTACHMENT_CONFIG

function ship(at: [number, number, number] = [0, 0, 0]): Ship {
  return {
    id: 's1',
    type: 'cruise',
    modelName: 'test',
    position: at,
    length: 100,
    attachmentPoints: [{ partName: 'funnel1', position: [10, 10, 0], rotation: [0, 0, 0] }],
  } as Ship
}

const quatZ = (a: number): [number, number, number, number] => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]
const quatY = (a: number): [number, number, number, number] => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]

beforeEach(() => {
  resetHullPoses()
  craneKinematics.getState().reset()
  useGameStore.setState({ ships: [], installedUpgrades: [], craneUpgrades: [], twistlockEngaged: false })
})

describe('getAttachPointWorldPosition', () => {
  it('is exactly ship.position + point.position when no pose is published', () => {
    const s = ship([1.1, 2.2, 3.3])
    const p = getAttachPointWorldPosition(s, s.attachmentPoints[0])
    expect(p).toEqual([1.1 + 10, 2.2 + 10, 3.3 + 0])
  })

  it('a pose replaces the berth position', () => {
    const s = ship([0, 0, 0])
    setHullPose('s1', 5, 0.5, -3)
    expect(getAttachPointWorldPosition(s, s.attachmentPoints[0])).toEqual([15, 10.5, -3])
  })

  it('rotates the local offset about the hull origin (yaw 90°, roll 90°)', () => {
    const s = ship()
    setHullPose('s1', 0, 0, 0, ...quatY(Math.PI / 2))
    const yawed = getAttachPointWorldPosition(s, { position: [10, 0, 0] })
    expect(yawed[0]).toBeCloseTo(0, 9)
    expect(yawed[2]).toBeCloseTo(-10, 9)

    setHullPose('s1', 0, 0, 0, ...quatZ(Math.PI / 2))
    const rolled = getAttachPointWorldPosition(s, { position: [0, 10, 0] })
    expect(rolled[0]).toBeCloseTo(-10, 9)
    expect(rolled[1]).toBeCloseTo(0, 9)
  })

  it('clearing the pose falls back to the berth', () => {
    const s = ship()
    setHullPose('s1', 50, 0, 0)
    clearHullPose('s1')
    expect(getAttachPointWorldPosition(s, s.attachmentPoints[0])).toEqual([10, 10, 0])
  })
})

describe('attachment queries honour a published pose', () => {
  const hook = { x: 10, y: 10.8, z: 0 }

  it('findBindCandidate measures to the lifted point', () => {
    const ships = [ship()]
    expect(findBindCandidate(ships, hook, true, cfg)).not.toBeNull() // 0.8 m from berth point
    setHullPose('s1', 0, 5, 0) // hull heaved 5 m: hook is now 4.2 m away
    expect(findBindCandidate(ships, hook, true, cfg)).toBeNull()
    setHullPose('s1', 0, 0.8, 0) // hull under the hook again
    expect(findBindCandidate(ships, hook, true, cfg)?.position[1]).toBeCloseTo(10.8, 9)
  })

  it('calculateAttachmentState callers / findNearest / getVisible / checkInstallationTrigger agree', () => {
    useGameStore.setState({ twistlockEngaged: true })
    const ships = [ship()]
    setHullPose('s1', 100, 0, 0) // far away from the berth
    const far = { x: 10, y: 10, z: 0 }
    expect(findNearestAttachmentPoint(ships, far, cfg)).toBeNull()
    expect(getVisibleAttachmentPoints(ships, far, [10, 10, 0], cfg)).toHaveLength(0)
    expect(checkInstallationTrigger(ships, far, true, cfg)).toBeNull()

    setHullPose('s1', 0, 0.8, 0)
    const near = findNearestAttachmentPoint(ships, hook, cfg)
    expect(near?.position[1]).toBeCloseTo(10.8, 9)
    expect(near?.state).toBe('installing')
    const p = getAttachPointWorldPosition(ships[0], ships[0].attachmentPoints[0])
    expect(calculateAttachmentState('s1', 'funnel1', p, hook, true, cfg).distance).toBeCloseTo(0, 9)
  })

  it('spreaderNearAttachment follows the hull', () => {
    useGameStore.setState({ ships: [ship()] })
    craneKinematics.getState().setSpreaderPos({ x: 10, y: 10, z: 0 })
    expect(spreaderNearAttachment()).toBe(true)
    setHullPose('s1', 0, 40, 0)
    expect(spreaderNearAttachment()).toBe(false)
  })
})
