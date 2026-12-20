import { systemRegistry } from '../bootstrap/SystemRegistry'
import { ensureMainSceneSystemsRegistered } from '../bootstrap/mainSceneSystems'
import { getSim } from './SimContext'

// =============================================================================
// SIM HASH — the state of every `sim` entry in the system registry, hashed as a
// whole (`total`) and per system (`bySystem`) so a desync names its source.
// Nothing here lists systems: register one with category 'sim' and it is
// hashed (docs/systems/DETERMINISM.md).
// =============================================================================

/** Key of the scheduler's own state (tick, sim time, RNG) in snapshots and `bySystem`. */
export const CLOCK_HASH_KEY = 'clock'

export interface SimHash {
  /** Hash of the whole snapshot — what multiplayer and share links compare. */
  total: string
  /** Hash of each system's part, in registry order, `clock` first. */
  bySystem: Record<string, string>
}

function round(value: number, digits: number): number {
  const scale = 10 ** digits
  return Math.round(value * scale) / scale
}

/** Canonical snapshot of the deterministic sim core: `{ clock, ...systemRegistry.snapshotAll() }`. */
export function captureSimSnapshot(): Record<string, unknown> {
  ensureMainSceneSystemsRegistered()
  const sim = getSim()
  return {
    [CLOCK_HASH_KEY]: {
      tick: sim.tick,
      simTime: round(sim.simTime, 6),
      rng: sim.rng.getState(),
    },
    ...systemRegistry.snapshotAll(),
  }
}

function fnv1a(text: string): string {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** 8-hex FNV-1a of the whole snapshot. */
export function hashSimSnapshot(snapshot: Record<string, unknown> = captureSimSnapshot()): string {
  return fnv1a(JSON.stringify(snapshot))
}

/** `{ total, bySystem }` for one snapshot. */
export function hashSimState(snapshot: Record<string, unknown> = captureSimSnapshot()): SimHash {
  const bySystem: Record<string, string> = {}
  for (const [id, part] of Object.entries(snapshot)) {
    bySystem[id] = fnv1a(JSON.stringify(part) ?? 'undefined')
  }
  return { total: hashSimSnapshot(snapshot), bySystem }
}

/**
 * First system (in `local`'s order) whose hash differs from `remote`, or that
 * only one side has. null when every shared system matches.
 */
export function firstDivergingSystem(
  local: Record<string, string>,
  remote: Record<string, string>,
): string | null {
  for (const [id, hash] of Object.entries(local)) {
    if (remote[id] !== hash) return id
  }
  for (const id of Object.keys(remote)) {
    if (!(id in local)) return id
  }
  return null
}
