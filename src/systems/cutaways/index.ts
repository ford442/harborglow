import type { ShipType } from '../../ships/registry'
import { getShipContent } from '../../ships/content'
import type { CutawayPlan } from './types'

export type { CutawayCue, CutawayAction, CutawayPlan } from './types'

export const DEFAULT_CUTAWAY_PLAN: CutawayPlan = [
  { beat: 4, action: { type: 'spotlight_pulse' } },
  { beat: 12, action: { type: 'spectator_drone' } },
  { beat: 24, action: { type: 'climax' } },
  { beat: 32, action: { type: 'hide_band_name' } },
]

/** Every ship's cutaway plan (its definition's `show.cutaway`), once loaded. */
export function getCutawayPlan(shipType: ShipType): CutawayPlan {
  return getShipContent(shipType)?.cutaway ?? DEFAULT_CUTAWAY_PLAN
}
