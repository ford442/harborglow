import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { systemRegistry } from '../SystemRegistry'
import { ensureMainSceneSystemsRegistered, resetMainSceneSystemsRegistrationForTests } from '../mainSceneSystems'

// =============================================================================
// SYSTEM COVERAGE — every `export const x = new X()` singleton under
// src/systems is either registered with the SystemRegistry (and so reset and,
// if `sim`, hashed through it) or listed below as outside the deterministic sim,
// with the reason. A new singleton fails this test until it is classified.
// See docs/systems/DETERMINISM.md "System contract".
// =============================================================================

/** Singletons that are deliberately not registry entries. */
const NOT_REGISTERED: Record<string, string> = {
  // Presentation: audio
  audioRuntime: 'presentation — AudioContext + WASM worklet host',
  transport: 'presentation — beat transport on the audio clock (cannot affect the hash, see transport.ts)',
  wasmDSP: 'presentation — audio DSP',
  musicSystem: 'presentation — ship music on the transport',
  introMusicSystem: 'presentation — menu music',
  tugboatSoundSystem: 'presentation — engine audio',
  cavitationSystem: 'presentation — prop cavitation audio + cosmetic tugboat HUD fields',
  commsSystem: 'presentation — acoustic-handshake note layout',
  // Presentation: visuals driven by audio / beat
  audioVisualSync: 'presentation — light pulses from audio analysis',
  sequencerSystem: 'presentation — cinematic cues by beat',
  // Meta-progression: persisted in the save, not part of the lockstep
  economySystem: 'progression — credits ledger, saved with the game',
  reputationSystem: 'progression — reputation ledger, saved with the game',
  // Infrastructure: the sim and its transport themselves
  simScheduler: 'infrastructure — owns the sim clock + RNG (hashed as `clock`)',
  systemRegistry: 'infrastructure — the registry itself',
  multiplayerSystem: 'infrastructure — WebRTC transport for inputs and hashes',
}

const SYSTEMS_DIR = fileURLToPath(new URL('../../', import.meta.url))
const SINGLETON = /^export const (\w+)\s*(?::[^=]+)?=\s*new\s+[A-Z]\w*\s*[<(]/gm

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name !== '__tests__') out.push(...sourceFiles(path))
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(path)
    }
  }
  return out
}

function findSingletons(): Array<{ name: string; file: string }> {
  const found: Array<{ name: string; file: string }> = []
  for (const file of sourceFiles(SYSTEMS_DIR)) {
    for (const match of readFileSync(file, 'utf8').matchAll(SINGLETON)) {
      found.push({ name: match[1], file })
    }
  }
  return found
}

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  systemRegistry.clear()
  resetMainSceneSystemsRegistrationForTests()
  ensureMainSceneSystemsRegistered()
})

describe('system singleton coverage', () => {
  const singletons = findSingletons()

  it('finds the singletons (sanity)', () => {
    expect(singletons.length).toBeGreaterThanOrEqual(30)
  })

  it('every singleton is registered or allowlisted with a reason', async () => {
    const instances = new Set(systemRegistry.getContracts().map((c) => c.instance).filter(Boolean))
    const unclassified: string[] = []
    for (const { name, file } of singletons) {
      if (name in NOT_REGISTERED) continue
      const mod = (await import(/* @vite-ignore */ file)) as Record<string, unknown>
      if (!instances.has(mod[name] as object)) {
        unclassified.push(`${name} (${relative(SYSTEMS_DIR, file)})`)
      }
    }
    expect(
      unclassified,
      'Register these with systemRegistry (category sim: reset + snapshot) or add them to NOT_REGISTERED with a reason',
    ).toEqual([])
  })

  it('the allowlist has no stale or double-classified names', async () => {
    const names = new Set(singletons.map((s) => s.name))
    const stale = Object.keys(NOT_REGISTERED).filter((n) => !names.has(n))
    expect(stale).toEqual([])

    const instances = new Set(systemRegistry.getContracts().map((c) => c.instance).filter(Boolean))
    const both: string[] = []
    for (const { name, file } of singletons) {
      if (!(name in NOT_REGISTERED)) continue
      // Audio singletons are not imported here: they are never registry instances.
      if (name === 'audioRuntime' || name === 'wasmDSP' || name === 'transport') continue
      const mod = (await import(/* @vite-ignore */ file)) as Record<string, unknown>
      if (instances.has(mod[name] as object)) both.push(name)
    }
    expect(both).toEqual([])
  })

  it('every sim entry can be reset and hashed', () => {
    const sim = systemRegistry.getContracts().filter((c) => c.category === 'sim')
    expect(sim.length).toBeGreaterThan(10)
    for (const entry of sim) {
      expect(typeof entry.reset, entry.id).toBe('function')
      expect(typeof entry.snapshot, entry.id).toBe('function')
      expect(() => JSON.stringify(entry.snapshot!()), entry.id).not.toThrow()
    }
  })
})
