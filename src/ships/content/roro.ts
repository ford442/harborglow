// Heavy authored content for the roro definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'sweep', color: '#ff00cc', intensity: 0.55 },
  { beat: 2, pattern: 'snap', color: '#00ffff', intensity: 0.6 },
  { beat: 4, pattern: 'sweep', color: '#ff00cc', intensity: 0.7 },
  { beat: 6, pattern: 'snap', color: '#00ffff', intensity: 0.6 },
  { beat: 8, pattern: 'breathe', color: '#d900b8', intensity: 0.45 },
  { beat: 12, pattern: 'sweep', color: '#00e5ff', intensity: 0.65 },
  { beat: 14, pattern: 'snap', color: '#ff66e6', intensity: 0.55 },
  { beat: 16, pattern: 'sweep', color: '#ff00cc', intensity: 0.75 },
  { beat: 18, pattern: 'snap', color: '#00ffff', intensity: 0.65 },
  { beat: 20, pattern: 'sweep', color: '#00e5ff', intensity: 0.8 },
  { beat: 22, pattern: 'snap', color: '#ff66e6', intensity: 0.7 },
  { beat: 24, pattern: 'strobe', color: '#ffffff', intensity: 1.0 },
  { beat: 26, pattern: 'strobe', color: '#ff00cc', intensity: 0.95 },
  { beat: 28, pattern: 'snap', color: '#00ffff', intensity: 0.75 },
  { beat: 30, pattern: 'breathe', color: '#ff66e6', intensity: 0.4 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 125 BPM Synthwave / Driving Rock — sunset-soaked driving angles that cut like neon highway lanes.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 4 },
  { beat: 10, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 4 },
  { beat: 14, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 3 },
  { beat: 17, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 3 },
  { beat: 20, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 4 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 9 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
