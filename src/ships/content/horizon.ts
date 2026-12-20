// Heavy authored content for the horizon definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  // Oceanic ambient/post-rock: sparse deep-blue/teal breaths build
  // gradually toward a wide sweep climax, then fade back into the dark.
  { beat: 0, pattern: 'breathe', color: '#0a4f6b', intensity: 0.3 },
  { beat: 8, pattern: 'breathe', color: '#0d6e8c', intensity: 0.4 },
  { beat: 16, pattern: 'breathe', color: '#108aa8', intensity: 0.55 },
  { beat: 20, pattern: 'breathe', color: '#14a5c5', intensity: 0.65 },
  { beat: 24, pattern: 'sweep', color: '#1ad6ff', intensity: 0.85 },
  { beat: 28, pattern: 'breathe', color: '#0d6e8c', intensity: 0.45 },
  { beat: 30, pattern: 'breathe', color: '#0a4f6b', intensity: 0.25 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 100 BPM Oceanic Ambient / Post-Rock — vast swells, wide aerial-to-water arcs, patient build.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 8 },
  { beat: 14, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 7 },
  { beat: 21, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 3 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 10 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
