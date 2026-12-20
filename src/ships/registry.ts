// =============================================================================
// SHIP REGISTRY — the one place a vessel type is registered.
//
// Adding a ship: write src/ships/definitions/<type>.ts (+ src/ships/content/<type>.ts
// for its light show and cutaway), add one line below, and add its blueprint to
// src/blueprints/ships.json. `ShipType` and `SHIP_TYPES` derive from this object;
// registry.test.ts cross-checks the definition and reports content gaps.
//
// Leaf module: imports only definitions (whose heavy content is lazy), so the
// store, the music system and the menu can all import it at module init.
// =============================================================================

import type { ShipDefinition } from './types'
import { cruise } from './definitions/cruise'
import { container } from './definitions/container'
import { tanker } from './definitions/tanker'
import { bulk } from './definitions/bulk'
import { lng } from './definitions/lng'
import { roro } from './definitions/roro'
import { research } from './definitions/research'
import { droneship } from './definitions/droneship'
import { ferry } from './definitions/ferry'
import { trawler } from './definitions/trawler'
import { horizon } from './definitions/horizon'
import { fireboat } from './definitions/fireboat'
import { icebreaker } from './definitions/icebreaker'

const DEFINITIONS = {
    cruise,
    container,
    tanker,
    bulk,
    lng,
    roro,
    research,
    droneship,
    ferry,
    trawler,
    horizon,
    fireboat,
    icebreaker,
}

export type ShipType = keyof typeof DEFINITIONS

/** Every ship definition, keyed by type (a definition's `type` must equal its key). */
export const SHIPS: { readonly [K in ShipType]: ShipDefinition<K> } = DEFINITIONS

/** Ship types in registry order (spawner menu, traffic, tests). */
export const SHIP_TYPES = Object.keys(SHIPS) as readonly ShipType[]

export function getShip<T extends ShipType>(type: T): ShipDefinition<T> {
    return SHIPS[type]
}

/** Retired save / blueprint id → live type, from each definition's `aliases`. */
export const SHIP_TYPE_ALIASES: Readonly<Record<string, ShipType>> = Object.fromEntries(
    SHIP_TYPES.flatMap((type) => (SHIPS[type].aliases ?? []).map((alias) => [alias, type])),
)

/** Build a per-ship lookup from the registry (for callers that want a plain map). */
export function mapShips<V>(pick: (ship: ShipDefinition) => V): Record<ShipType, V> {
    return Object.fromEntries(SHIP_TYPES.map((type) => [type, pick(SHIPS[type])])) as Record<ShipType, V>
}
