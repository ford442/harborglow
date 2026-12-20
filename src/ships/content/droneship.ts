// Heavy authored content for the droneship definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'breathe', color: '#d8e6ff', intensity: 0.25 },
  { beat: 8, pattern: 'breathe', color: '#b8aaff', intensity: 0.2 },
  { beat: 16, pattern: 'strobe', color: '#ffffff', intensity: 0.55 },
  { beat: 24, pattern: 'breathe', color: '#7a66ff', intensity: 0.3 },
  { beat: 28, pattern: 'blackout', color: '#000000', intensity: 0.0 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 105 BPM Space Ambient / Electronic — long orbital holds, sparse as a satellite pass.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 8 },
  { beat: 14, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 7 },
  { beat: 21, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 3 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 10 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
