import { SHIPS, SHIP_TYPES, type ShipType } from '../../ships/registry'
import type { ShowEmitterBinding } from '../../ships/types'

// =============================================================================
// SHOW EMITTERS — GPU particle bindings for the native V2 factory shows (#253).
//
// Factory-only data (each ship definition's `show.emitters`): not part of
// LightShowV2, so share links and the valibot schema don't change. Each binding names an attachment point (the emitter's
// anchor) and a loop-relative beat window. The TSL compute particle system
// (#248) reads these through getActiveShowEmitters(); until it lands nothing
// renders them.
//
// Icebreaker glitter binds to the blueprint parts funnelMain / mastArray /
// heliDeck; once the Yamal GLB (#203) ships, the same ids resolve to its sockets.
// =============================================================================

export type { ShowEmitterBinding, ShowEmitterKind } from '../../ships/types'

/** Ships whose native V2 show has emitters (each definition's `show.emitters`). */
export const FACTORY_SHOW_EMITTERS: Partial<Readonly<Record<ShipType, readonly ShowEmitterBinding[]>>> = Object.fromEntries(
  SHIP_TYPES.filter((shipType) => SHIPS[shipType].show.emitters.length > 0).map((shipType) => [shipType, SHIPS[shipType].show.emitters]),
)

/**
 * Emitters live at `beatInLoop` for a ship's factory show, pushed into `out`
 * (cleared first) so a per-frame caller can reuse one array.
 */
export function getActiveShowEmitters(
  shipType: ShipType,
  beatInLoop: number,
  out: ShowEmitterBinding[] = [],
): ShowEmitterBinding[] {
  out.length = 0
  const bindings = FACTORY_SHOW_EMITTERS[shipType]
  if (!bindings) return out
  for (const binding of bindings) {
    if (beatInLoop >= binding.beat && beatInLoop < binding.beat + binding.lengthBeats) out.push(binding)
  }
  return out
}

/**
 * Same query as `getActiveShowEmitters`, without its per-frame allocation: that
 * one resets `out.length = 0`, which drops the array's backing store, so every
 * push after it allocates a new one. This overwrites in place and trims once at
 * the end, which keeps the backing store. Use it from frame loops (#248).
 */
export function collectActiveShowEmitters(
  shipType: ShipType,
  beatInLoop: number,
  out: ShowEmitterBinding[],
): ShowEmitterBinding[] {
  const bindings = FACTORY_SHOW_EMITTERS[shipType]
  let n = 0
  if (bindings) {
    for (let i = 0; i < bindings.length; i++) {
      const binding = bindings[i]
      if (beatInLoop >= binding.beat && beatInLoop < binding.beat + binding.lengthBeats) out[n++] = binding
    }
  }
  out.length = n
  return out
}
