import { beforeAll, describe, expect, it, vi } from 'vitest'
import { systemRegistry } from '../../bootstrap/SystemRegistry'
import {
  CLOCK_HASH_KEY,
  captureSimSnapshot,
  firstDivergingSystem,
  hashSimSnapshot,
  hashSimState,
} from '../hashState'
import { bootHeadlessRegistry, resetDeterministicSystems, runHeadlessTicks, stepHeadless } from '../headless'
import { simScheduler } from '../FixedStepScheduler'
import { SIM_DT } from '../SimContext'
import { craneKinematics } from '../../crane/craneKinematics'
import { stormSystem } from '../../StormSystem'
import { ShipSpawner } from '../../shipSpawner'
import { harborEventSystem } from '../../eventSystem/HarborEventSystem'
import { decodeHashPacket, encodeHashPacket } from '../../multiplayerCodec'
import { multiplayerSystem } from '../../multiplayerSystem'

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

/** Moves the spreader without touching the RNG or the clock. */
function nudgeCrane(): void {
  const pose = craneKinematics.getState()
  pose.reset({ ...pose, spreaderPos: { ...pose.spreaderPos, x: pose.spreaderPos.x + 1 } })
}

function freshSession(seed: number): void {
  simScheduler.reset(seed)
  resetDeterministicSystems()
  bootHeadlessRegistry()
}

describe('per-system sim hash', () => {
  it('hashes the clock and every registered sim system, in registry order', () => {
    freshSession(5)
    const { total, bySystem } = hashSimState()
    expect(Object.keys(bySystem)).toEqual([CLOCK_HASH_KEY, ...systemRegistry.getSimIds()])
    expect(total).toBe(hashSimSnapshot())
    for (const h of Object.values(bySystem)) expect(h).toMatch(/^[0-9a-f]{8}$/)
  })

  it('covers the systems the old hand-written snapshot did', () => {
    freshSession(5)
    const ids = Object.keys(captureSimSnapshot())
    for (const id of ['clock', 'store', 'time', 'moon', 'waves', 'storm', 'weather', 'traffic', 'wildlife',
      'harbor-events', 'dynamic-events', 'crane-player', 'ice', 'performance']) {
      expect(ids).toContain(id)
    }
    // Presentation entries are never hashed.
    for (const id of ['lighting', 'sway', 'training', 'crane-b']) expect(ids).not.toContain(id)
  })

  it('names the first diverging system', () => {
    freshSession(9)
    const before = hashSimState().bySystem
    nudgeCrane()
    const after = hashSimState().bySystem
    expect(firstDivergingSystem(after, before)).toBe('crane-player')
    // Starting a storm draws from the RNG, so the clock (tick/RNG) diverges first.
    stormSystem.start(180)
    expect(firstDivergingSystem(hashSimState().bySystem, after)).toBe('clock')
    expect(firstDivergingSystem(before, before)).toBeNull()
    expect(firstDivergingSystem({ a: '1' }, { a: '1', b: '2' })).toBe('b')
  })

  it('a dirty process does not leak into the next headless run', () => {
    const clean = runHeadlessTicks(42, 240, 60, { startStorm: true })
    const cleanBySystem = hashSimState().bySystem
    // Dirty every kind of state between runs.
    freshSession(3)
    ShipSpawner.spawnShip('cruise')
    ShipSpawner.spawnShip('container')
    harborEventSystem.startHarborFestival(['cruise'])
    for (let i = 0; i < 120; i++) stepHeadless(SIM_DT)
    const again = runHeadlessTicks(42, 240, 60, { startStorm: true })
    expect(again).toBe(clean)
    expect(hashSimState().bySystem).toEqual(cleanBySystem)
  })
})

describe('multiplayer desync attribution', () => {
  it('hash packets carry per-system hashes and drop malformed ones', () => {
    const body = { tick: 60, fnv: 'deadbeef', bySystem: { clock: '00000001', storm: '00000002' } }
    expect(decodeHashPacket(encodeHashPacket(body))).toEqual(body)
    const bad = decodeHashPacket(encodeHashPacket({ tick: 1, fnv: 'x', bySystem: { a: 3 } as never }))
    expect(bad).toEqual({ tick: 1, fnv: 'x' })
  })

  it('a spectator names the first diverging system and tick', () => {
    freshSession(21)
    for (let i = 0; i < 10; i++) stepHeadless(SIM_DT)
    // The spectator's crane pose drifted from the host's.
    const host = hashSimState()
    const tick = simScheduler.tick
    nudgeCrane()
    const warn = vi.mocked(console.warn)
    warn.mockClear()
    const mp = multiplayerSystem as unknown as { pendingHash: unknown; requestResync: () => void }
    const resync = vi.spyOn(mp, 'requestResync').mockImplementation(() => {})
    mp.pendingHash = { tick, fnv: host.total, bySystem: host.bySystem }
    multiplayerSystem.applyPendingHashCheck()
    expect(resync).toHaveBeenCalledTimes(1)
    expect(multiplayerSystem.getLastDesync()).toMatchObject({ tick, system: 'crane-player' })
    expect(String(warn.mock.calls[0]?.[0])).toMatch(new RegExp(`tick ${tick} in system "crane-player"`))
    resync.mockRestore()
  })
})

describe('render-rate reads leave the sim RNG alone', () => {
  it('getDistantShipQueue() is pure (DistantShipQueue.tsx calls it every render)', () => {
    freshSession(13)
    ;(harborEventSystem as unknown as { distantShipQueue: unknown[] }).distantShipQueue = [
      { type: 'cruise', eta: 1234 },
      { type: 'tanker', eta: 98765 },
    ]
    const rng = simScheduler.context.rng.getState()
    const a = harborEventSystem.getDistantShipQueue()
    const b = harborEventSystem.getDistantShipQueue()
    expect(simScheduler.context.rng.getState()).toEqual(rng)
    expect(b).toEqual(a)
  })

  it('simNoise() is a function of tick and salt and draws nothing', async () => {
    const { simNoise } = await import('../noise')
    freshSession(13)
    const rng = simScheduler.context.rng.getState()
    const a = simNoise(1)
    expect(simNoise(1)).toBe(a)
    expect(simNoise(2)).not.toBe(a)
    expect(simScheduler.context.rng.getState()).toEqual(rng)
    expect(a).toBeGreaterThanOrEqual(-0.5)
    expect(a).toBeLessThan(0.5)
  })
})
