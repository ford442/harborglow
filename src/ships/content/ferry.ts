// Heavy authored content for the ferry definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  // Laid-back reggae/calypso: warm yellow breathes on the downbeats,
  // turquoise off-beat snaps give the island skank rhythm.
  { beat: 0, pattern: 'breathe', color: '#f9d71c', intensity: 0.4 },
  { beat: 2, pattern: 'snap', color: '#1ad6ff', intensity: 0.55 },
  { beat: 4, pattern: 'breathe', color: '#f9d71c', intensity: 0.45 },
  { beat: 6, pattern: 'snap', color: '#1ad6ff', intensity: 0.6 },
  { beat: 8, pattern: 'sweep', color: '#7af0ff', intensity: 0.55 },
  { beat: 10, pattern: 'snap', color: '#f9d71c', intensity: 0.6 },
  { beat: 12, pattern: 'breathe', color: '#1ad6ff', intensity: 0.4 },
  { beat: 14, pattern: 'snap', color: '#f9d71c', intensity: 0.65 },
  { beat: 16, pattern: 'breathe', color: '#f9d71c', intensity: 0.5 },
  { beat: 18, pattern: 'snap', color: '#1ad6ff', intensity: 0.7 },
  { beat: 20, pattern: 'sweep', color: '#7af0ff', intensity: 0.65 },
  { beat: 22, pattern: 'snap', color: '#f9d71c', intensity: 0.75 },
  { beat: 24, pattern: 'breathe', color: '#1ad6ff', intensity: 0.45 },
  { beat: 26, pattern: 'snap', color: '#f9d71c', intensity: 0.7 },
  { beat: 28, pattern: 'breathe', color: '#f9d71c', intensity: 0.35 },
  { beat: 30, pattern: 'snap', color: '#1ad6ff', intensity: 0.6 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 115 BPM Reggae / Calypso Fusion — laid-back island groove, warm waterline and bow sweeps.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 5 },
  { beat: 11, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 5 },
  { beat: 16, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 4 },
  { beat: 20, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 4 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 9 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
