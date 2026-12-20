// Heavy authored content for the lng definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'breathe', color: '#1ad6ff', intensity: 0.35 },
  { beat: 8, pattern: 'breathe', color: '#0a8fb8', intensity: 0.5 },
  { beat: 16, pattern: 'sweep', color: '#7af0ff', intensity: 0.7 },
  { beat: 24, pattern: 'strobe', color: '#eafcff', intensity: 1.0 },
  { beat: 28, pattern: 'breathe', color: '#1ad6ff', intensity: 0.4 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 118 BPM Ambient / Cryogenic Techno — slow, icy sweeps; the camera breathes with the frost-blue pads.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 8 },
  { beat: 14, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 6 },
  { beat: 20, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 4 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 10 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
