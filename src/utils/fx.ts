/* eslint-disable no-restricted-syntax -- the one sanctioned home of cosmetic randomness and wall-clock reads outside the sim; see docs/systems/DETERMINISM.md */
import { Rng } from '../systems/sim/Rng'

// =============================================================================
// FX — randomness and clocks for presentation code (scenes, components, audio).
//
// Lint bans Math.random(), Date.now() and performance.now() in src/systems,
// src/scenes and src/components. Pick one:
//   - state the sim hashes or that changes gameplay → simRandom() /
//     getSim().rng / simNowMs(), or simNoise() for per-frame physics jitter
//   - looks only (particles, sparkle, UI timers, audio jitter) → this module
// Using a name from here says "cosmetic, may differ between clients and runs".
// =============================================================================

/** Cosmetic random in [0, 1). Never feed sim state with it. */
export function fxRandom(): number {
  return Math.random()
}

function hashString(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/**
 * Seeded cosmetic stream, independent of the sim RNG: the same seed gives the
 * same sequence on every render and every client (stable layouts).
 */
export function fxRng(seed: number | string): () => number {
  const rng = new Rng(typeof seed === 'string' ? hashString(seed) : seed)
  return () => rng.next()
}

/** Wall-clock epoch milliseconds (Date.now) for UI timers and timestamps. */
export function wallClockMs(): number {
  return Date.now()
}

/** High-resolution wall clock (performance.now) for frame timing and audio scheduling. */
export function fxNowMs(): number {
  return performance.now()
}
