// Heavy authored content for the icebreaker definition, loaded lazily (src/ships/content.ts).

import { authorShowV2, cue } from './author'
import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
// 108 BPM Polar Convoy — slow ice-cyan breathes, nuclear-red strobes, escort-orange sweeps
const classic: LightCue[] = [
  { beat: 0, pattern: 'breathe', color: '#7ec8e3', intensity: 0.55 },
  { beat: 2, pattern: 'sweep', color: '#e65c00', intensity: 0.65 },
  { beat: 4, pattern: 'strobe', color: '#c41e3a', intensity: 0.8 },
  { beat: 6, pattern: 'breathe', color: '#a8d8ea', intensity: 0.5 },
  { beat: 8, pattern: 'snap', color: '#e8f4ff', intensity: 0.75 },
  { beat: 10, pattern: 'sweep', color: '#c41e3a', intensity: 0.7 },
  { beat: 12, pattern: 'strobe', color: '#7ec8e3', intensity: 0.85 },
  { beat: 14, pattern: 'breathe', color: '#e65c00', intensity: 0.55 },
  { beat: 16, pattern: 'snap', color: '#ffffff', intensity: 0.7 },
  { beat: 18, pattern: 'sweep', color: '#7ec8e3', intensity: 0.8 },
  { beat: 20, pattern: 'strobe', color: '#c41e3a', intensity: 0.9 },
  { beat: 22, pattern: 'breathe', color: '#a8d8ea', intensity: 0.6 },
  { beat: 24, pattern: 'sweep', color: '#e65c00', intensity: 0.75 },
  { beat: 26, pattern: 'strobe', color: '#7ec8e3', intensity: 0.85 },
  { beat: 28, pattern: 'snap', color: '#e8f4ff', intensity: 0.8 },
  { beat: 30, pattern: 'blackout', color: '#000000', intensity: 0.1 },
]

// -----------------------------------------------------------------------------
// Light show — native V2 preset (supersedes the classic list)
// -----------------------------------------------------------------------------
// 108 BPM aurora show for the Yamal icebreaker — native V2 preset (#253).
// Rig groups: funnel (funnelMain, secondaryStack), mast (mastArray), bridge,
// deck (heliDeck), gantry (secondaryCrane, towingNotch), accent (spoon bow).
// Green curtains rise over the whole ship, ripple teal and violet group by group,
// glitter white on the stacks and mast, and the escort gantry keeps its orange.
const native = authorShowV2('icebreaker', 32, [
  // Bars 1–2: the aurora rises over the whole ship.
  cue(0, 8, 'all', 'breathe', '#3dff9e', 0.75, 'easeIn'),

  // Bars 3–4: curtains ripple group by group.
  cue(8, 8, 'mast', 'sweep', '#26e0c8', 0.8),
  cue(8, 8, 'funnel', 'breathe', '#9b6bff', 0.7),
  cue(8, 8, 'deck', 'sweep', '#3dff9e', 0.65),
  cue(8, 8, 'bridge', 'breathe', '#e8f4ff', 0.45),
  cue(8, 8, 'gantry', 'breathe', '#e65c00', 0.5),
  cue(8, 8, 'accent', 'breathe', '#c41e3a', 0.45),

  // Bar 5: violet corona across the ship.
  cue(16, 4, 'all', 'sweep', '#9b6bff', 0.85),

  // Bar 6: ice-crystal glitter on the stacks and mast, nuclear-red bow.
  cue(20, 4, 'funnel', 'strobe', '#e8f4ff', 0.9),
  cue(20, 4, 'mast', 'strobe', '#ffffff', 0.95),
  cue(20, 4, 'deck', 'snap', '#a8d8ea', 0.8),
  cue(20, 4, 'bridge', 'sweep', '#26e0c8', 0.6),
  cue(20, 4, 'gantry', 'sweep', '#3dff9e', 0.6),
  cue(20, 4, 'accent', 'snap', '#c41e3a', 1),

  // Bars 7–8: teal fade, escort-orange gantry, then the polar night.
  cue(24, 6, 'all', 'breathe', '#26e0c8', 0.8, 'easeInOut'),
  cue(24, 4, 'gantry', 'snap', '#e65c00', 0.85),
  cue(30, 2, 'all', 'blackout', '#000000', 0.1),
])

export const show = { classic, native }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 108 BPM Polar Convoy — held ice-line shots, escort silhouette, late climax
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 8, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 4 },
  { beat: 12, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 4 },
  { beat: 16, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 4 },
  { beat: 20, action: { type: 'climax' } },
  { beat: 24, action: { type: 'spectator_drone', duration: 8 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
