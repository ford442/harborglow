// Heavy authored content for the fireboat definition, loaded lazily (src/ships/content.ts).

import { authorShowV2, cue } from './author'
import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  // Emergency Pulse — urgent red/blue siren strobes with water-cannon sweeps
  { beat: 0, pattern: 'strobe', color: '#ff2222', intensity: 0.85 },
  { beat: 1, pattern: 'strobe', color: '#2244ff', intensity: 0.8 },
  { beat: 2, pattern: 'strobe', color: '#ff2222', intensity: 0.9 },
  { beat: 3, pattern: 'strobe', color: '#2244ff', intensity: 0.85 },
  { beat: 4, pattern: 'sweep', color: '#4488ff', intensity: 0.7 },
  { beat: 6, pattern: 'strobe', color: '#ff3333', intensity: 0.95 },
  { beat: 7, pattern: 'strobe', color: '#3366ff', intensity: 0.9 },
  { beat: 8, pattern: 'snap', color: '#ffffff', intensity: 0.75 },
  { beat: 10, pattern: 'sweep', color: '#5599ff', intensity: 0.8 },
  { beat: 12, pattern: 'strobe', color: '#ff1111', intensity: 1.0 },
  { beat: 13, pattern: 'strobe', color: '#1133ff', intensity: 0.95 },
  { beat: 14, pattern: 'strobe', color: '#ff1111', intensity: 1.0 },
  { beat: 16, pattern: 'breathe', color: '#ff4444', intensity: 0.6 },
  { beat: 18, pattern: 'sweep', color: '#66aaff', intensity: 0.85 },
  { beat: 20, pattern: 'strobe', color: '#ff0000', intensity: 1.0 },
  { beat: 21, pattern: 'strobe', color: '#0000ff', intensity: 0.95 },
  { beat: 22, pattern: 'snap', color: '#ffffff', intensity: 0.8 },
  { beat: 24, pattern: 'sweep', color: '#4488ff', intensity: 0.9 },
  { beat: 26, pattern: 'strobe', color: '#ff2222', intensity: 0.9 },
  { beat: 28, pattern: 'strobe', color: '#2244ff', intensity: 0.85 },
  { beat: 30, pattern: 'blackout', color: '#000000', intensity: 0.1 },
]

// -----------------------------------------------------------------------------
// Light show — native V2 preset (supersedes the classic list)
// -----------------------------------------------------------------------------
// 152 BPM "Rescue Pulse" water-cannon show — native V2 preset (#253).
// Rig groups on the fireboat: accent (the two water cannons), mast (siren mast),
// bridge, hullStrip (hull wash), deck (foam deck).
// The siren keeps the red/blue pulse; the cannons arc up, hold and fire on the beat.
const native = authorShowV2('fireboat', 32, [
  // Siren mast: red/blue alternation for the whole loop.
  cue(0, 4, 'mast', 'strobe', '#ff2222', 0.9),
  cue(4, 4, 'mast', 'strobe', '#2244ff', 0.85),
  cue(8, 4, 'mast', 'strobe', '#ff2222', 0.9),
  cue(12, 4, 'mast', 'strobe', '#2244ff', 0.85),
  cue(16, 4, 'mast', 'strobe', '#ff1111', 1),
  cue(20, 4, 'mast', 'strobe', '#1133ff', 0.95),
  cue(24, 6, 'mast', 'strobe', '#ff0000', 1),

  // Hull wash: a slow blue tide under everything.
  cue(0, 30, 'hullStrip', 'breathe', '#4488ff', 0.55),

  // Water cannons: arc up, hold the jets, sweep the harbor, then fire on the beat.
  cue(0, 8, 'accent', 'sweep', '#66ccff', 0.85, 'easeIn'),
  cue(8, 8, 'accent', 'breathe', '#aee6ff', 0.8),
  cue(16, 8, 'accent', 'sweep', '#e8f8ff', 1),
  cue(24, 6, 'accent', 'snap', '#ffffff', 1),

  // Bridge floods white on the cannon cues.
  cue(8, 4, 'bridge', 'snap', '#ffffff', 0.75),
  cue(24, 6, 'bridge', 'snap', '#ffffff', 0.85),

  // Foam deck swells with the third phrase.
  cue(16, 8, 'deck', 'breathe', '#e8f6ff', 0.8, 'easeInOut'),

  // Two-beat blackout before the loop.
  cue(30, 2, 'all', 'blackout', '#000000', 0.1),
])

export const show = { classic, native }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 152 BPM Emergency Pulse — rapid siren cuts, waterline hero shots, early climax
export const cutaway: CutawayPlan = [
  { beat: 2, action: { type: 'spotlight_pulse' } },
  { beat: 4, action: { type: 'camera_mode', mode: 'ship-low' }, holdFor: 4 },
  { beat: 8, action: { type: 'camera_mode', mode: 'ship-water' }, holdFor: 4 },
  { beat: 12, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 4 },
  { beat: 16, action: { type: 'climax' } },
  { beat: 20, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 4 },
  { beat: 24, action: { type: 'spectator_drone', duration: 8 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
