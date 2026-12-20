import type { ShipDefinition } from './types'

/** Identity helper that keeps the ship's `type` as a literal for the registry. */
export function defineShip<const T extends string>(definition: ShipDefinition<T>): ShipDefinition<T> {
    return definition
}
