import { beforeEach, describe, expect, it } from 'vitest'
import {
  RIG_LIGHT_STALE_FRAMES,
  advanceRigLightFrame,
  assignRigLightSlots,
  removeRigLight,
  resetRigLights,
  submitRigLight,
} from '../rigLightPool'

const WHITE = { r: 1, g: 1, b: 1 }
const ORIGIN = { x: 0, y: 0, z: 0 }

function rig(key: string, x: number, intensity = 2) {
  submitRigLight(key, { x, y: 0, z: 0 }, WHITE, intensity)
}

beforeEach(() => resetRigLights())

describe('assignRigLightSlots', () => {
  it('keeps the slot count fixed and leaves unused slots dark', () => {
    rig('a', 1)
    const slots = assignRigLightSlots(new Array(4).fill(null), 4, ORIGIN)
    expect(slots).toHaveLength(4)
    expect(slots.filter(Boolean)).toEqual(['a'])
  })

  it('lights only the `active` slots, choosing the strongest nearby rigs', () => {
    rig('far', 200)
    rig('near', 2)
    rig('mid', 30)
    rig('dim', 1, 0.01)
    const slots = assignRigLightSlots(new Array(4).fill(null), 2, ORIGIN)
    expect(slots.slice(0, 2).sort()).toEqual(['mid', 'near'])
    expect(slots.slice(2)).toEqual([null, null])
  })

  it('a rig that keeps its light keeps its slot', () => {
    rig('a', 5)
    rig('b', 6)
    const first = assignRigLightSlots(new Array(3).fill(null), 3, ORIGIN)
    rig('c', 1) // new, strongest
    const second = assignRigLightSlots(first, 3, ORIGIN)
    expect(second[first.indexOf('a')]).toBe('a')
    expect(second[first.indexOf('b')]).toBe('b')
    expect(second).toContain('c')
  })

  it('does not swap lights between near-equal rigs every frame', () => {
    rig('a', 10)
    rig('b', 10.2)
    const first = assignRigLightSlots([null], 1, ORIGIN)
    const holder = first[0]
    // The other rig edges slightly ahead; stickiness keeps the holder.
    rig(holder === 'a' ? 'b' : 'a', 9.6)
    expect(assignRigLightSlots(first, 1, ORIGIN)).toEqual(first)
  })

  it('drops rigs that stopped submitting (unmounted or hidden) and removed rigs', () => {
    rig('stale', 1)
    rig('gone', 2)
    removeRigLight('gone')
    for (let i = 0; i <= RIG_LIGHT_STALE_FRAMES; i++) advanceRigLightFrame()
    rig('fresh', 3)
    expect(assignRigLightSlots([null, null], 2, ORIGIN).filter(Boolean)).toEqual(['fresh'])
  })

  it('installing more rigs than slots never grows the light set', () => {
    for (let i = 0; i < 40; i++) rig(`r${i}`, i)
    const slots = assignRigLightSlots(new Array(16).fill(null), 16, ORIGIN)
    expect(slots).toHaveLength(16)
    expect(new Set(slots).size).toBe(16)
  })
})
