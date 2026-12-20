// Heavy authored content for the tanker definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'snap', color: '#ff8c1a', intensity: 1.0 },
  { beat: 1, pattern: 'snap', color: '#ff2a1a', intensity: 0.9 },
  { beat: 2, pattern: 'snap', color: '#ff8c1a', intensity: 1.0 },
  { beat: 3, pattern: 'snap', color: '#ff2a1a', intensity: 0.9 },
  { beat: 4, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 8, pattern: 'snap', color: '#ff8c1a', intensity: 1.0 },
  { beat: 9, pattern: 'snap', color: '#ff2a1a', intensity: 0.9 },
  { beat: 10, pattern: 'snap', color: '#ff8c1a', intensity: 1.0 },
  { beat: 11, pattern: 'snap', color: '#ff2a1a', intensity: 0.9 },
  { beat: 12, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 16, pattern: 'snap', color: '#ff8c1a', intensity: 1.0 },
  { beat: 17, pattern: 'snap', color: '#ff2a1a', intensity: 0.9 },
  { beat: 18, pattern: 'snap', color: '#ff8c1a', intensity: 1.0 },
  { beat: 19, pattern: 'snap', color: '#ff2a1a', intensity: 0.9 },
  { beat: 20, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 24, pattern: 'snap', color: '#fff2c0', intensity: 1.0 },
  { beat: 25, pattern: 'snap', color: '#ff2a1a', intensity: 1.0 },
  { beat: 26, pattern: 'snap', color: '#fff2c0', intensity: 1.0 },
  { beat: 27, pattern: 'snap', color: '#ff2a1a', intensity: 1.0 },
  { beat: 28, pattern: 'blackout', color: '#000000', intensity: 0 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 140 BPM dubstep/industrial — hard cuts aligned to wobble drops (blackouts at 4/12/20/28).
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 5, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 3 },
  { beat: 8, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 4 },
  { beat: 12, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 4 },
  { beat: 16, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 4 },
  { beat: 20, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 4 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 25, action: { type: 'spectator_drone', duration: 8 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
