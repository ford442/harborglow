import { useGameStore } from '../../store/useGameStore'
import { getCraneKinematics, craneKinematics } from '../crane/craneKinematics'
import { resetCraneAxes } from '../cranePhysics'
import { ShipSpawner } from '../shipSpawner'
import { moonSystem } from '../moonSystem'
import { resetPerformance, performanceSnapshot } from '../lightShows/performLog'
import type { SystemContract } from './types'

// =============================================================================
// SIM STATE — reset() / snapshot() pieces of the deterministic lockstep that
// mainSceneSystems.ts registers. Snapshots are canonical (rounded floats,
// sorted ids) because they are hashed (sim/hashState.ts).
// =============================================================================

export function round(value: number, digits = 5): number {
    const scale = 10 ** digits
    return Math.round(value * scale) / scale
}

/** The store fields a fresh deterministic session starts from. */
function resetStoreSimFields(): void {
    useGameStore.setState({
        ships: [],
        currentShipId: null,
        wildlife: [],
        activeHarborEvents: [],
        activeSeaEvent: null,
        weather: 'clear',
        weatherIntensity: 0.5,
        timeOfDay: 22,
        isNight: true,
        gameTime: null,
        bpm: 128,
        stormIntensity: 0,
        stormTimeRemaining: 0,
        isStormActive: false,
        windDirection: 0,
        windStrength: 0,
        rainDensity: 0.5,
        season: 'summer',
        operationMode: 'tugboat',
        gameMode: 'sandbox',
        currentTrainingModule: null,
        reputation: 0,
        dailyShipsCompleted: 0,
        dailyShipsMissed: 0,
        installedUpgrades: [],
        craneUpgrades: [],
        musicPlaying: new Map(),
        twistlockEngaged: false,
        isMoving: false,
        joystickLeft: { x: 0, y: 0 },
        joystickRight: { x: 0, y: 0 },
    })
}

export function resetCranePlayer(): void {
    craneKinematics.getState().reset({
        spreaderPos: { x: 0, y: 10, z: 0 },
        spreaderRotation: 0,
        cableDepth: 15,
        loadTension: 0,
        trolleyPosition: 0.5,
    })
    resetCraneAxes()
}

export function snapshotCranePlayer() {
    const pose = getCraneKinematics()
    return {
        x: round(pose.spreaderPos.x, 4),
        y: round(pose.spreaderPos.y, 4),
        z: round(pose.spreaderPos.z, 4),
        rot: round(pose.spreaderRotation, 4),
        depth: round(pose.cableDepth, 4),
        trolley: round(pose.trolleyPosition, 4),
        twistlock: useGameStore.getState().twistlockEngaged,
    }
}

/** Sim state with no tick of its own, registered with `systemRegistry.registerState`. */
export const SIM_STATE_ENTRIES: SystemContract[] = [
    {
        // First: the systems below and the tickers may write store fields on reset.
        id: 'store',
        order: 0,
        category: 'sim',
        reset: resetStoreSimFields,
        snapshot: () => {
            const store = useGameStore.getState()
            return {
                ships: store.ships.map((s) => s.id).sort(),
                upgrades: store.installedUpgrades.map((u) => `${u.shipId}:${u.partName}`).sort(),
            }
        },
    },
    {
        id: 'ship-names',
        order: 1,
        category: 'sim',
        reset: () => ShipSpawner.resetCounters(),
        snapshot: () => ShipSpawner.snapshotCounters(),
    },
    {
        // Advanced by the time system, not by a tick of its own.
        id: 'moon',
        order: 15,
        instance: moonSystem,
        category: 'sim',
        reset: () => moonSystem.reset(),
        snapshot: () => {
            const moon = moonSystem.getState()
            return { lunarDay: round(moon.lunarDay, 6), phase: moon.phase }
        },
    },
    {
        // Performed light-show cues: written by replayed `show.cue` inputs.
        id: 'performance',
        order: 140,
        category: 'sim',
        reset: () => resetPerformance(),
        snapshot: () => performanceSnapshot(),
    },
]
