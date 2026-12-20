// Heavy authored content for the trawler definition, loaded lazily (src/ships/content.ts).

import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  // Sparse sea-shanty folk: slow amber/gold lantern breathing,
  // with one gentle sweep like a lamp swaying on a rolling deck.
  { beat: 0, pattern: 'breathe', color: '#ff9a2e', intensity: 0.35 },
  { beat: 12, pattern: 'breathe', color: '#ffb84d', intensity: 0.5 },
  { beat: 20, pattern: 'sweep', color: '#ffd280', intensity: 0.55 },
  { beat: 28, pattern: 'breathe', color: '#ff9a2e', intensity: 0.3 },
]

export const show = { classic }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 95 BPM Sea Shanty / Folk — slow rolling holds, lantern warmth over water and rigging.
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 6, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 8 },
  { beat: 14, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 8 },
  { beat: 22, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 2 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 10 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
