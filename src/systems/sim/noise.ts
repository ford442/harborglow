import { getSim } from './SimContext'

/**
 * Deterministic noise in [-0.5, 0.5) from the sim tick, seed and a salt. It
 * consumes nothing from the sim RNG, so render-rate code (Rapier impulses in
 * useFrame) can jitter without changing the RNG stream the lockstep hashes:
 * every client at the same tick gets the same value.
 */
export function simNoise(salt = 0): number {
  const sim = getSim()
  let h = (Math.imul(sim.tick, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b) ^ sim.rng.getState()[0]) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0
  h = (h ^ (h >>> 16)) >>> 0
  return h / 4294967296 - 0.5
}
