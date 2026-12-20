// Heavy authored content for the bulk definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'snap', color: '#b87333', intensity: 0.95 },
  { beat: 1, pattern: 'snap', color: '#7a7a7a', intensity: 0.8 },
  { beat: 2, pattern: 'snap', color: '#b87333', intensity: 0.95 },
  { beat: 3, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 6, pattern: 'snap', color: '#7a7a7a', intensity: 0.85 },
  { beat: 7, pattern: 'snap', color: '#b87333', intensity: 0.9 },
  { beat: 8, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 12, pattern: 'snap', color: '#b87333', intensity: 1.0 },
  { beat: 13, pattern: 'snap', color: '#7a7a7a', intensity: 0.85 },
  { beat: 14, pattern: 'snap', color: '#b87333', intensity: 1.0 },
  { beat: 15, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 18, pattern: 'snap', color: '#7a7a7a', intensity: 0.9 },
  { beat: 19, pattern: 'snap', color: '#b87333', intensity: 0.95 },
  { beat: 20, pattern: 'blackout', color: '#000000', intensity: 0 },
  { beat: 24, pattern: 'snap', color: '#e6e6e6', intensity: 1.0 },
  { beat: 25, pattern: 'snap', color: '#b87333', intensity: 1.0 },
  { beat: 26, pattern: 'snap', color: '#e6e6e6', intensity: 1.0 },
  { beat: 27, pattern: 'snap', color: '#b87333', intensity: 1.0 },
  { beat: 28, pattern: 'snap', color: '#e6e6e6', intensity: 1.0 },
  { beat: 29, pattern: 'snap', color: '#b87333', intensity: 1.0 },
  { beat: 30, pattern: 'snap', color: '#e6e6e6', intensity: 1.0 },
  { beat: 31, pattern: 'blackout', color: '#000000', intensity: 0 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 135 BPM Industrial Metal / Hard Rock — staccato hammer-blow cuts between hull and rigs, no mercy.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 5, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 2 },
  { beat: 7, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 2 },
  { beat: 9, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 2 },
  { beat: 11, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 2 },
  { beat: 13, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 2 },
  { beat: 15, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 2 },
  { beat: 17, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 2 },
  { beat: 19, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 2 },
  { beat: 21, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 3 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 25, action: { type: 'spectator_drone', duration: 8 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
