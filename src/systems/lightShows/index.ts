import { SHIPS, SHIP_TYPES, mapShips, type ShipType } from '../../ships/registry'
import { getShipContent } from '../../ships/content'
import { LightCue, LightShowV2 } from './types'
import { migrateShowV1toV2 } from './migrate'
import { getUserShow, hasStoredUserShows, hydrateUserShows } from './userShows'

export type {
  LightCue,
  LightCueV1,
  LightCueV2,
  LightCueEasing,
  LightCuePattern,
  LightPattern,
  LightShowV2,
  RigGroupId,
} from './types'

/** Every factory preset loops on this many beats (the 32-beat upgrade cinematic). */
export const PRESET_LOOP_BEATS = 32

export const SHIP_BPM: Readonly<Record<ShipType, number>> = mapShips((ship) => ship.audio.bpm)

/**
 * A per-ship view over the lazily loaded show content (src/ships/content.ts):
 * enumerable getters, so `Object.keys`/`entries` list every ship, and each value
 * is computed once and then kept (stable identity for `toBe` and caches).
 * A ship whose content has not loaded yet reads as undefined and is not cached.
 */
function lazyShipView<V>(pick: (shipType: ShipType) => V | undefined): Readonly<Record<ShipType, V>> {
  const cache = new Map<ShipType, V>()
  const view = {} as Record<ShipType, V>
  for (const shipType of SHIP_TYPES) {
    Object.defineProperty(view, shipType, {
      enumerable: true,
      get() {
        if (cache.has(shipType)) return cache.get(shipType)
        const value = pick(shipType)
        if (value !== undefined) cache.set(shipType, value)
        return value
      },
    })
  }
  return view
}

/** Every ship's classic V1 cue list (its definition's `show.cues` → `classic`). */
export const lightShowRegistry = lazyShipView<LightCue[]>((shipType) => getShipContent(shipType)?.show.classic)

export function getLightShow(shipType: ShipType): LightCue[] | undefined {
  return Object.hasOwn(SHIPS, shipType) ? lightShowRegistry[shipType] : undefined
}

/**
 * Factory presets authored natively in V2 (rig-group targeting, easing). They
 * supersede that ship's V1 list in `lightShowRegistryV2`; the V1 list stays in
 * `lightShowRegistry` as the classic show. Only ships that have one are listed.
 */
export function getAuthoredShowsV2(): Partial<Record<ShipType, LightShowV2>> {
  const shows: Partial<Record<ShipType, LightShowV2>> = {}
  for (const shipType of SHIP_TYPES) {
    const native = getShipContent(shipType)?.show.native
    if (native) shows[shipType] = native
  }
  return shows
}

/**
 * V2 show documents: the native V2 presets above, and for every other ship the
 * authored V1 list migrated once (on first read).
 */
export const lightShowRegistryV2 = lazyShipView<LightShowV2>((shipType) => {
  const show = getShipContent(shipType)?.show
  if (!show) return undefined
  return show.native ?? migrateShowV1toV2(shipType, show.classic, PRESET_LOOP_BEATS)
})

/** The factory show only. Use `resolveShowForShip` for what should actually play. */
export function getLightShowV2(shipType: ShipType): LightShowV2 | undefined {
  return Object.hasOwn(SHIPS, shipType) ? lightShowRegistryV2[shipType] : undefined
}

/**
 * The show a ship plays: the player's saved show (id `${shipType}-user`; the one
 * store, userShows.ts — written by the cabin desk and the cue editor alike) when
 * there is one, else the factory show. A share-link override and a live preview
 * still win over both (lightingSystem).
 */
export function resolveShowForShip(shipType: ShipType): LightShowV2 | undefined {
  return getUserShow(shipType) ?? getLightShowV2(shipType)
}

// Start loading saved shows as soon as the registry exists, but only when
// something is stored: most players pay nothing and never fetch the schema.
if (hasStoredUserShows()) void hydrateUserShows((key) => Object.hasOwn(SHIPS, key))
