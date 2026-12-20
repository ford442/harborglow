// Heavy authored content for the research definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'breathe', color: '#2ec4b6', intensity: 0.35 },
  { beat: 6, pattern: 'sweep', color: '#1a9e93', intensity: 0.45 },
  { beat: 12, pattern: 'breathe', color: '#3bffe2', intensity: 0.3 },
  { beat: 18, pattern: 'strobe', color: '#88fff7', intensity: 0.6 },
  { beat: 24, pattern: 'sweep', color: '#2ec4b6', intensity: 0.5 },
  { beat: 28, pattern: 'breathe', color: '#1a9e93', intensity: 0.25 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 110 BPM Ambient / Scientific — observational, sonar-calm holds over water and aerial survey.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 8 },
  { beat: 14, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 7 },
  { beat: 21, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 3 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 10 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
