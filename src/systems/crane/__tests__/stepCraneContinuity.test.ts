import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../../store/useGameStore'
import { IDLE_CRANE_AXES, stepCrane } from '../../cranePhysics'
import { SIM_DT } from '../../sim/SimContext'
import {
    craneKinematics,
    depthFromY,
    getCraneKinematics,
    moveSpreaderTo,
    trolleyFromX,
} from '../craneKinematics'

beforeEach(() => {
    craneKinematics.getState().reset()
    useGameStore.setState({ winchSpeed: 1, twistlockEngaged: false })
})

const WINCH_PER_TICK = 8 * SIM_DT

describe('stepCrane continues from the pose, not from stale trolley/depth', () => {
    it('first winch input from the home pose moves one tick of cable, not 5 m', () => {
        const y0 = getCraneKinematics().spreaderPos.y
        stepCrane(SIM_DT, { ...IDLE_CRANE_AXES, winchIn: true })
        expect(Math.abs(getCraneKinematics().spreaderPos.y - y0)).toBeCloseTo(WINCH_PER_TICK, 6)
    })

    it.each([
        ['winchIn', { winchIn: true }],
        ['winchOut', { winchOut: true }],
        ['right stick', { rightActive: true, rightY: -1 }],
    ])('%s after an external pose write does not snap the hook back', (_name, axes) => {
        moveSpreaderTo({ x: 3, y: 14, z: 2 })
        stepCrane(SIM_DT, { ...IDLE_CRANE_AXES, ...axes })
        expect(Math.abs(getCraneKinematics().spreaderPos.y - 14)).toBeLessThanOrEqual(WINCH_PER_TICK + 1e-9)
    })

    it('arrow trolley input after a magnet/bind pull moves 0.8 m, not back to the old rail slot', () => {
        craneKinematics.getState().setSpreaderPos({ x: 5, y: 10, z: 3 }) // raw write: trolley stays 0.5
        stepCrane(SIM_DT, { ...IDLE_CRANE_AXES, arrowUp: true })
        expect(getCraneKinematics().spreaderPos.x).toBeCloseTo(5.8, 6)
        stepCrane(SIM_DT, { ...IDLE_CRANE_AXES, arrowDown: true })
        expect(getCraneKinematics().spreaderPos.x).toBeCloseTo(5.0, 6)
    })

    it('left-stick + arrow in the same tick still compose (trolley follows the moved x)', () => {
        stepCrane(SIM_DT, { ...IDLE_CRANE_AXES, leftActive: true, leftX: 1, arrowUp: true })
        const x = getCraneKinematics().spreaderPos.x
        expect(x).toBeCloseTo(10 * SIM_DT + 0.8, 6)
        expect(getCraneKinematics().trolleyPosition).toBeCloseTo(trolleyFromX(x), 6)
    })
})

describe('moveSpreaderTo', () => {
    it('keeps trolley and cable depth coherent with the pose in one store update', () => {
        let notifications = 0
        const unsub = craneKinematics.subscribe(() => { notifications++ })
        moveSpreaderTo({ x: -8, y: 6, z: 1 })
        unsub()
        const k = getCraneKinematics()
        expect(notifications).toBe(1)
        expect(k.spreaderPos).toEqual({ x: -8, y: 6, z: 1 })
        expect(k.trolleyPosition).toBeCloseTo(0.3, 9)
        expect(k.cableDepth).toBe(14)
    })

    it('clamps to the rail and the cable limits', () => {
        expect(trolleyFromX(1000)).toBe(1)
        expect(trolleyFromX(-1000)).toBe(0)
        expect(depthFromY(100)).toBe(0)
        expect(depthFromY(-100)).toBe(50)
    })
})
