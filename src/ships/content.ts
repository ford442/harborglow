// =============================================================================
// SHIP CONTENT — the lazy half of each ship definition.
//
// Light-show cues, cutaway plans and songs are `() => import(...)` loaders on
// the definitions so the registry (imported by the store and the menu) stays
// small. `loadShipContent()` resolves them all once; App awaits it alongside the
// GameShell chunk, and the Vitest setup awaits it before every suite, so the
// synchronous readers below (lighting, cinematics, the show editor) never see
// an unloaded ship in practice. Before that they get `undefined`.
// =============================================================================

import type { CutawayPlan } from '../systems/cutaways/types'
import { SHIPS, SHIP_TYPES, type ShipType } from './registry'
import type { ShipShowContent, Song } from './types'

export interface LoadedShipContent {
    show: ShipShowContent
    cutaway: CutawayPlan
    /** The ship's own song, or null when it plays the harbor theme. */
    song: Song | null
}

const loaded = new Map<ShipType, LoadedShipContent>()
let pending: Promise<void> | null = null

async function loadOne(type: ShipType): Promise<void> {
    const { show, audio } = SHIPS[type]
    const [showContent, cutaway, song] = await Promise.all([
        show.cues(),
        show.cutaway(),
        audio.song ? audio.song() : Promise.resolve(null),
    ])
    loaded.set(type, { show: showContent, cutaway, song })
}

/** Load every ship's heavy content. Idempotent; a failed load can be retried. */
export function loadShipContent(): Promise<void> {
    pending ??= Promise.all(SHIP_TYPES.map(loadOne)).then(
        () => undefined,
        (error: unknown) => {
            pending = null
            throw error
        },
    )
    return pending
}

/** A ship's loaded content, or undefined before `loadShipContent()` settles. */
export function getShipContent(type: ShipType): LoadedShipContent | undefined {
    return loaded.get(type)
}
