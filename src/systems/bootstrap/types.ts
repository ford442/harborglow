import type * as THREE from 'three'
import type { SimContext } from '../sim/SimContext'

// =============================================================================
// FRAME CONTEXT — per-tick inputs shared by all registered systems
// =============================================================================

export interface FrameContext {
    delta: number
    elapsedTime: number
    camera: THREE.Camera
    /** World-space trolley position for crane sway physics. */
    swayTrolleyPosition: THREE.Vector3
    bpm: number
    sim: SimContext
}

// =============================================================================
// SYSTEM GROUPS — used for pause/resume on mode transitions
// =============================================================================

/**
 * Logical buckets for living-harbor systems. Pause a group when its gameplay
 * context is inactive (e.g. crane sway while in tugboat helm mode).
 */
export type SystemGroup =
    | 'core'
    | 'traffic'
    | 'crane'
    | 'ambient'
    | 'harbor-events'
    | 'storm'
    | 'ice'

// =============================================================================
// SYSTEM CONTRACT — lifecycle + determinism hooks (docs/systems/DETERMINISM.md)
// =============================================================================

/**
 * `sim`: part of the deterministic lockstep. `SystemRegistry.resetAll()` resets
 * it and `snapshotAll()` hashes it, so a sim entry MUST provide `reset` and
 * `snapshot` (register() throws otherwise).
 *
 * `presentation`: outside the lockstep (audio, visuals, local-only UI state).
 * Never hashed; must not consume `getSim().rng` or write store fields a sim
 * system reads. It may still implement `reset` to be cleared with a new
 * session (lighting drops a running preview), and resetAll() then calls it.
 */
type SystemCategory = 'sim' | 'presentation'

export interface SystemContract {
    /** Unique stable id — used for logging, test assertions and per-system hashes. */
    id: string
    /** Lower numbers tick, reset and snapshot first. Gaps (10, 20, …) leave room for insertions. */
    order: number
    /** Defaults to `presentation`. */
    category?: SystemCategory
    /**
     * The `export const x = new X()` singleton this entry fronts, if any. The
     * coverage test (bootstrap/__tests__/systemCoverage.test.ts) matches every
     * singleton under src/systems to an entry through it.
     */
    instance?: object
    /** Back to the state a fresh session with `seed` starts from. Must not consume the sim RNG. */
    reset?(seed: number): void
    /**
     * JSON-serialisable, canonical view of the state that matters for
     * determinism (rounded floats, sorted ids). Hashed per system.
     */
    snapshot?(): unknown
    /** Inverse of `snapshot()` where the system can rebuild itself from it. */
    restore?(snapshot: unknown): void
    /** Release resources when the entry leaves the registry (unregister / clear). */
    dispose?(): void
}

// =============================================================================
// SYSTEM TICK CONTRACT
// =============================================================================

export interface SystemTick extends SystemContract {
    /** Optional group membership for pause/resume. */
    groups?: SystemGroup[]
    update(dt: number, ctx: FrameContext): void
    start?(): void
    stop?(): void
    /** When false the system is skipped this frame (group pause still applies). */
    shouldTick?(ctx: FrameContext): boolean
}
