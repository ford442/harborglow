// =============================================================================
// SHIP DEFINITION SCHEMA
//
// Everything one vessel type contributes to the game, in one object per ship
// (src/ships/definitions/<type>.ts). Systems and UI read these through
// src/ships/registry.ts instead of keeping their own per-ship tables.
//
// Heavy authored content (light-show cues, cutaway plans, songs) sits behind
// `() => import(...)` loaders so the registry stays cheap to import from the
// menu bundle; src/ships/content.ts loads it before the game shell renders.
// =============================================================================

import type { AcousticSpace } from '../systems/audio/AudioRuntime'
import type { InstrumentOptions } from '../systems/audio/voices'
import type { MusicBusEffects } from '../systems/music/musicSynthChains'
import type { LightCue, LightShowV2 } from '../systems/lightShows/types'
import type { CutawayPlan } from '../systems/cutaways/types'

/** One synced lyric line: `'bars:beats'` on the beat transport. */
export interface LyricEntry {
    time: string
    text: string
}

/** Band revealed in the upgrade cinematic. */
export interface BandInfo {
    name: string
    genre: string
}

/** One installable light rig (an attachment point id + its menu copy). */
export interface UpgradeOption {
    partName: string
    label: string
    description: string
}

/** A row in the HUD ship-status panel. */
export interface UpgradeCategory {
    name: string
    icon: string
    parts: readonly string[]
}

export type ShowEmitterKind = 'fireworks' | 'mist' | 'glitter'

/** GPU particle emitter bound to a native V2 factory show (#253). */
export interface ShowEmitterBinding {
    kind: ShowEmitterKind
    /** Attachment-point id on the ship's blueprint (or GLB socket map). */
    attachmentPoint: string
    /** Loop-relative start beat. */
    beat: number
    lengthBeats: number
    /** 0..1 share of the tier's particle budget this emitter may claim. */
    density: number
    /** '#rrggbb' */
    color: string
}

/** A ship's music: a chord loop over a bass sequence, on the beat transport. */
export interface Song {
    title: string
    chords: readonly { beat: number; notes: readonly string[] }[]
    chordLoopBeats: number
    bass: readonly string[]
    bassStepBeats: number
}

/** Factory light show: the authored V1 cue list, and a native V2 show when one exists. */
export interface ShipShowContent {
    /** The classic show (V1 cues). Migrated to V2 unless `native` supersedes it. */
    classic: LightCue[]
    native?: LightShowV2
}

export interface TrafficProfile {
    /** Berth turnaround in game minutes. */
    turnaroundMinutes: number
    namePrefixes: readonly string[]
    /** Append a hull number to generated names (`MSC Star 412`). */
    numberedNames: boolean
    ports: readonly string[]
    cargos: readonly string[]
    /** Reputation for servicing the ship at normal priority. */
    reputationValue: number
}

export interface ShipColors {
    primary: string
    secondary: string
    glow: string
    gradient: string
}

export interface ShipDefinition<T extends string = string> {
    type: T
    /** Retired save / blueprint ids that still resolve to this type. */
    aliases?: readonly string[]

    display: {
        /** Full class name (upgrade menu, spawner card). */
        name: string
        /** HUD palette; `primary` is also the LOD impostor colour. */
        colors: ShipColors
        /** Accent of installed rigs and attachment markers. */
        rigColor: string
        /** Spawner-menu card; null keeps the type out of the menu (still spawnable by events/traffic). */
        menu: { shortLabel: string; description: string; musicStyle: string; icon: string } | null
        /** Rows of the HUD ship-status panel. */
        statusCategories: readonly UpgradeCategory[]
    }

    spawn: {
        /** Spawner name pool, used round-robin. */
        names: readonly string[]
        traffic: TrafficProfile
    }

    audio: {
        bpm: number
        room: AcousticSpace
        bus: MusicBusEffects
        instruments: readonly InstrumentOptions[]
        /** The ship's own song; null plays the harbor theme (cruise's song) until one is written (#295). */
        song: (() => Promise<Song>) | null
        lyrics: readonly LyricEntry[]
        band: BandInfo
    }

    show: {
        /** Festival HUD title for a native V2 show. */
        title?: string
        cues: () => Promise<ShipShowContent>
        /** Particle emitters for the native V2 show; empty when there is none. */
        emitters: readonly ShowEmitterBinding[]
        cutaway: () => Promise<CutawayPlan>
    }

    /** Installable rigs shown in the upgrade menu. */
    upgrades: readonly UpgradeOption[]
    /** Rigs needed for "fully upgraded" (completion, tech progress, crane contracts). */
    upgradeTarget: number

    camera: {
        spectator: { label: string; color: string }
    }

    model: {
        /** Hero GLB filename under public/models, or null for procedural only. */
        glb: string | null
        /** Hull length in world units (≈10 m each); spawn spacing and Ship.length. */
        length: number
        /** Beam estimate in world units (night deck-light layout). */
        beam: number
        /** Visual bob amplitude while moored (crane mode). */
        bob: number
        /** LOD impostor box. */
        impostorSize: readonly [number, number, number]
        /** Horizon-queue silhouette. */
        silhouette: { day: string; night: string; length: number; width: number; height: number }
        /** Deck-light tint reflected on the water; null uses the default. */
        waterLightColor: string | null
    }

    ops: {
        /** Tonnage credited to tug career stats per assist. */
        tugTons: number
        /** Credits for a storm rescue of this ship (Leva "Start Storm Rescue"). */
        rescueReward: number
    }
}
