// Heavy authored content for the container definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'sweep', color: '#ff00cc', intensity: 0.6 },
  { beat: 2, pattern: 'sweep', color: '#00ffff', intensity: 0.6 },
  { beat: 4, pattern: 'sweep', color: '#ff00cc', intensity: 0.7 },
  { beat: 6, pattern: 'sweep', color: '#00ffff', intensity: 0.7 },
  { beat: 8, pattern: 'sweep', color: '#ff00cc', intensity: 0.8 },
  { beat: 10, pattern: 'sweep', color: '#00ffff', intensity: 0.8 },
  { beat: 12, pattern: 'sweep', color: '#ff00cc', intensity: 0.9 },
  { beat: 14, pattern: 'sweep', color: '#00ffff', intensity: 0.9 },
  { beat: 16, pattern: 'strobe', color: '#ff00cc', intensity: 0.85 },
  { beat: 18, pattern: 'strobe', color: '#00ffff', intensity: 0.85 },
  { beat: 20, pattern: 'strobe', color: '#ff00cc', intensity: 0.9 },
  { beat: 22, pattern: 'strobe', color: '#00ffff', intensity: 0.9 },
  { beat: 24, pattern: 'strobe', color: '#ffffff', intensity: 1.0 },
  { beat: 25, pattern: 'strobe', color: '#ff00cc', intensity: 1.0 },
  { beat: 26, pattern: 'strobe', color: '#00ffff', intensity: 1.0 },
  { beat: 27, pattern: 'strobe', color: '#ffffff', intensity: 1.0 },
  { beat: 28, pattern: 'sweep', color: '#ff00cc', intensity: 0.75 },
  { beat: 30, pattern: 'sweep', color: '#00ffff', intensity: 0.75 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 128 BPM Future Bass / Techno — rapid neon-lit cuts that chase the freight lines like a warehouse strobe.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 5, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 3 },
  { beat: 8, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 3 },
  { beat: 11, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 2 },
  { beat: 13, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 2 },
  { beat: 15, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 2 },
  { beat: 17, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 2 },
  { beat: 19, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 2 },
  { beat: 21, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 3 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 25, action: { type: 'spectator_drone', duration: 8 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
