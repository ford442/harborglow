// Heavy authored content for the cruise definition, loaded lazily (src/ships/content.ts).

import { authorShowV2, cue } from './author'
import type { LightCue } from '../../systems/lightShows/types'
import type { CutawayPlan } from '../../systems/cutaways/types'

// -----------------------------------------------------------------------------
// Light show — classic V1 cue list (32-beat loop)
// -----------------------------------------------------------------------------
const classic: LightCue[] = [
  { beat: 0, pattern: 'breathe', color: '#ffd700', intensity: 0.3 },
  { beat: 4, pattern: 'breathe', color: '#fff8e7', intensity: 0.45 },
  { beat: 8, pattern: 'sweep', color: '#ffec8b', intensity: 0.55 },
  { beat: 12, pattern: 'breathe', color: '#ffd700', intensity: 0.4 },
  { beat: 16, pattern: 'sweep', color: '#ffffff', intensity: 0.65 },
  { beat: 20, pattern: 'breathe', color: '#ffe4b5', intensity: 0.5 },
  { beat: 24, pattern: 'sweep', color: '#ffffff', intensity: 0.9 },
  { beat: 28, pattern: 'breathe', color: '#ffd700', intensity: 0.35 },
]

// -----------------------------------------------------------------------------
// Light show — native V2 preset (supersedes the classic list)
// -----------------------------------------------------------------------------
// 120 BPM "Aurora Glow" finale — native V2 preset (#253).
// Rig groups on the liner's blueprint: funnel (funnel1/2) and hullStrip (balconies).
// Balconies swell up in gold, the funnels answer on the beat, the whole ship
// builds toward the drop and hits white on the last bar before a one-beat hush.
const native = authorShowV2('cruise', 32, [
  // Bars 1–2: overture — balconies swell, funnels idle warm.
  cue(0, 8, 'hullStrip', 'breathe', '#ffd700', 0.7, 'easeIn'),
  cue(0, 8, 'funnel', 'breathe', '#ffb347', 0.35),

  // Bars 3–4: the chase — balconies sweep white, funnels snap on the beat.
  cue(8, 8, 'hullStrip', 'sweep', '#fff8e7', 0.75),
  cue(8, 8, 'funnel', 'snap', '#ffd700', 0.85),

  // Bars 5–6: the build — the whole ship sweeps and swells toward the drop.
  cue(16, 8, 'all', 'sweep', '#ffec8b', 0.95, 'easeIn'),

  // Bar 7: the drop — funnels strobe white over gold balconies.
  cue(24, 4, 'funnel', 'strobe', '#ffffff', 1),
  cue(24, 4, 'hullStrip', 'strobe', '#ffd700', 0.9),

  // Bar 8: finale hits, then a one-beat hush before the loop.
  cue(28, 3, 'all', 'snap', '#ffffff', 1),
  cue(31, 1, 'all', 'blackout', '#000000', 0.05),
])

export const show = { classic, native }

// -----------------------------------------------------------------------------
// Upgrade cinematic — cutaway plan
// -----------------------------------------------------------------------------
// 120 BPM orchestral pop — slow holds on 8-beat phrase boundaries (sweeps at 8/16/24).
export const cutaway: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 8, action: { type: 'camera_mode', mode: 'ship-aerial' }, holdFor: 8 },
  { beat: 16, action: { type: 'camera_mode', mode: 'ship-rig' }, holdFor: 8 },
  { beat: 24, action: { type: 'climax' } },
  { beat: 28, action: { type: 'spectator_drone', duration: 10 } },
  { beat: 32, action: { type: 'hide_band_name' } },
]
