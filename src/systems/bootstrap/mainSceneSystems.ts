import type { RootState } from '@react-three/fiber'
import * as THREE from 'three'

import { useGameStore } from '../../store/useGameStore'
import { timeSystem } from '../timeSystem'
import { trafficSystem } from '../trafficSystem'
import { lightingSystem } from '../lightingSystem'
import { weatherSystem } from '../weatherSystem'
import { swaySystem } from '../swaySystem'
import { craneBSystem } from '../craneBSystem'
import { trainingSystem } from '../trainingSystem'
import { stepCrane } from '../cranePhysics'
import { wildlifeSystem } from '../wildlifeSystem'
import { ambientMarineLifeSystem } from '../ambientMarineLifeSystem'
import { seaEventsSystem } from '../seaEventsSystem'
import { harborEventSystem } from '../eventSystem/HarborEventSystem'
import { dynamicEventSystem } from '../dynamicEventSystem'
import { experimentalTechSystem } from '../techSystem'
import { waveSystem } from '../WaveSystem'
import { stormSystem } from '../StormSystem'
import { iceFieldSystem } from '../ice/IceFieldSystem'
import { systemRegistry } from './SystemRegistry'
import type { FrameContext } from './types'
import { getSim } from '../sim/SimContext'
import {
    SIM_STATE_ENTRIES,
    resetCranePlayer,
    round,
    snapshotCranePlayer,
} from './simState'

// =============================================================================
// MAIN SCENE SYSTEM TABLE — explicit tick order (lower = earlier)
// =============================================================================
//
//  order  id                  groups
//  -----  ------------------  ---------------------------------
//   10    time                core
//   20    traffic             traffic
//   30    lighting            core
//   40    weather             core
//   50    sway                crane
//   52    crane-player        crane   (host/spectator kinematics from axes)
//   55    crane-b             crane   (multi-crane training NPC)
//   57    training            —       (module metrics from sim time + sway)
//   60    wildlife            ambient
//   70    ambient-marine-life ambient
//   80    sea-events          ambient
//   90    harbor-events       harbor-events
//  100    dynamic-events      harbor-events
//  110    experimental-tech   harbor-events
//  120    waves               core
//  125    ice                 ice
//  130    storm               storm
//
//  Each entry declares a category (types.ts): `sim` entries are reset by
//  systemRegistry.resetAll() and hashed by snapshotAll(); `presentation`
//  entries are neither. State with no tick of its own (store sim fields, ship
//  names, moon, performed cues) is registered from simState.ts.
//
// =============================================================================

let registered = false

export function ensureMainSceneSystemsRegistered(): void {
    // A test (or bootHeadlessRegistry) may have cleared the registry since.
    if (registered && systemRegistry.has('time')) return
    if (systemRegistry.has('time')) {
        registered = true
        return
    }
    registered = true

    for (const entry of SIM_STATE_ENTRIES) systemRegistry.registerState(entry)

    systemRegistry.register({
        id: 'time',
        order: 10,
        instance: timeSystem,
        category: 'sim',
        reset: () => timeSystem.reset(),
        snapshot: () => {
            const time = timeSystem.getState()
            return { gameTime: round(time.gameTime, 6), dayNumber: time.dayNumber, phase: time.currentPhase }
        },
        groups: ['core'],
        update: (dt) => timeSystem.update(dt),
    })

    systemRegistry.register({
        id: 'traffic',
        order: 20,
        instance: trafficSystem,
        category: 'sim',
        reset: () => trafficSystem.reset(),
        snapshot: () => trafficSystem.getQueue().ships.map((ship) => ship.id),
        groups: ['traffic'],
        update: (dt) => trafficSystem.update(dt),
    })

    systemRegistry.register({
        id: 'lighting',
        order: 30,
        instance: lightingSystem,
        // Visual output: playing a show must not change the sim hash. Reset
        // only, so a new session drops a running preview / override.
        category: 'presentation',
        reset: () => {
            lightingSystem.stopPreview()
            lightingSystem.setShowOverride(null)
        },
        groups: ['core'],
        update: (_dt, ctx) => lightingSystem.update(ctx.elapsedTime, ctx.bpm),
    })

    systemRegistry.register({
        id: 'weather',
        order: 40,
        instance: weatherSystem,
        category: 'sim',
        reset: () => weatherSystem.reset(),
        snapshot: () => {
            const weather = weatherSystem.getState()
            return {
                type: weather.type,
                intensity: round(weather.intensity, 6),
                duration: round(weather.duration, 6),
                windSpeed: round(weather.windSpeed, 6),
            }
        },
        groups: ['core'],
        update: (dt) => weatherSystem.update(dt),
    })

    systemRegistry.register({
        id: 'sway',
        order: 50,
        instance: swaySystem,
        // Crane-cab feel on the wall clock; paused outside crane mode and headless.
        category: 'presentation',
        groups: ['crane'],
        update: (dt, ctx) => swaySystem.update(dt, ctx.swayTrolleyPosition),
    })

    systemRegistry.register({
        id: 'crane-player',
        order: 52,
        category: 'sim',
        reset: resetCranePlayer,
        snapshot: snapshotCranePlayer,
        groups: ['crane'],
        update: (dt) => stepCrane(dt),
    })

    systemRegistry.register({
        id: 'crane-b',
        order: 55,
        instance: craneBSystem,
        // Training-only NPC; training runs are local and never synced or replayed.
        category: 'presentation',
        groups: ['crane'],
        update: (dt) => craneBSystem.update(dt),
        start: () => {
            // Deferred — start() is called when multi-crane scenario mounts
        },
        stop: () => craneBSystem.stop(),
        shouldTick: () => {
            const { gameMode, currentTrainingModule } = useGameStore.getState()
            return gameMode === 'training' && currentTrainingModule === 'multi-crane'
        },
    })

    systemRegistry.register({
        id: 'training',
        order: 57,
        instance: trainingSystem,
        // Local progress (its reset() would wipe it); never synced or replayed.
        category: 'presentation',
        // No group: tugboat training modules need the clock while crane is paused.
        update: (dt) => trainingSystem.update(dt, swaySystem.getMagnitude()),
        shouldTick: () => useGameStore.getState().gameMode === 'training',
    })

    systemRegistry.register({
        id: 'wildlife',
        order: 60,
        instance: wildlifeSystem,
        category: 'sim',
        reset: () => wildlifeSystem.reset(),
        snapshot: () => wildlifeSystem.snapshotIds(),
        groups: ['ambient'],
        update: (dt) => wildlifeSystem.update(dt),
    })

    systemRegistry.register({
        id: 'ambient-marine-life',
        order: 70,
        instance: ambientMarineLifeSystem,
        // Camera-relative ambient fish/birds.
        category: 'presentation',
        groups: ['ambient'],
        update: (dt, ctx) => ambientMarineLifeSystem.update(dt, ctx.camera),
    })

    systemRegistry.register({
        id: 'sea-events',
        order: 80,
        instance: seaEventsSystem,
        category: 'sim',
        reset: () => seaEventsSystem.reset(),
        snapshot: () => seaEventsSystem.snapshot(),
        groups: ['ambient'],
        update: (dt) => seaEventsSystem.update(dt),
    })

    systemRegistry.register({
        id: 'harbor-events',
        order: 90,
        instance: harborEventSystem,
        category: 'sim',
        reset: () => harborEventSystem.reset(),
        snapshot: () => harborEventSystem.snapshotIds(),
        groups: ['harbor-events'],
        update: (dt) => harborEventSystem.update(dt),
    })

    systemRegistry.register({
        id: 'dynamic-events',
        order: 100,
        instance: dynamicEventSystem,
        category: 'sim',
        reset: () => dynamicEventSystem.reset(),
        snapshot: () => dynamicEventSystem.snapshotIds(),
        groups: ['harbor-events'],
        update: (dt) => dynamicEventSystem.update(dt),
    })

    systemRegistry.register({
        id: 'experimental-tech',
        order: 110,
        instance: experimentalTechSystem,
        // Cosmetic drone/ROV swarm; no sim consumer.
        category: 'presentation',
        groups: ['harbor-events'],
        update: (dt) => experimentalTechSystem.update(dt),
    })

    systemRegistry.register({
        id: 'waves',
        order: 120,
        instance: waveSystem,
        category: 'sim',
        reset: () => waveSystem.reset(),
        snapshot: () => {
            const waves = waveSystem.getState()
            return { time: round(waves.time, 6), stormIntensity: round(waves.stormIntensity, 6) }
        },
        groups: ['core'],
        update: (dt) => waveSystem.update(dt),
    })

    systemRegistry.register({
        id: 'ice',
        order: 125,
        instance: iceFieldSystem,
        category: 'sim',
        reset: () => iceFieldSystem.reset(),
        snapshot: () => {
            const ice = iceFieldSystem.snapshot()
            return {
                active: ice.active,
                seed: ice.seed,
                concentration: round(ice.concentration, 5),
                clientProgress: round(ice.clientProgress, 5),
                clientX: round(ice.clientX, 4),
                clientZ: round(ice.clientZ, 4),
                grounded: ice.grounded,
                docked: ice.docked,
                breakerDamage: round(ice.breakerDamage, 4),
                health: ice.health,
            }
        },
        groups: ['ice'],
        update: (dt) => iceFieldSystem.update(dt),
        shouldTick: () => {
            const mission = useGameStore.getState().activeMission
            return mission?.type === 'ice-escort' && mission.status === 'active'
        },
    })

    systemRegistry.register({
        id: 'storm',
        order: 130,
        instance: stormSystem,
        category: 'sim',
        reset: () => stormSystem.reset(),
        snapshot: () => {
            const storm = stormSystem.getState()
            return {
                active: storm.active,
                intensity: round(storm.intensity, 6),
                elapsed: round(storm.elapsed, 6),
                windDirection: round(storm.windDirection, 6),
                rainDensity: round(storm.rainDensity, 6),
            }
        },
        groups: ['storm'],
        update: (dt) => stormSystem.update(dt),
        shouldTick: () => {
            const { operationMode, gameMode, currentTrainingModule } = useGameStore.getState()
            return (
                operationMode === 'tugboat' ||
                (gameMode === 'training' && currentTrainingModule === 'emergency')
            )
        },
    })
}

/** Reset registration flag — test helper only. */
export function resetMainSceneSystemsRegistrationForTests(): void {
    registered = false
}

export interface BuildFrameContextParams {
    state: RootState
    delta: number
    camera: THREE.Camera
    swayTrolleyPosition: THREE.Vector3
}

export function buildFrameContext({
    delta,
    camera,
    swayTrolleyPosition,
}: BuildFrameContextParams): FrameContext {
    return {
        delta,
        elapsedTime: getSim().simTime,
        camera,
        swayTrolleyPosition,
        bpm: useGameStore.getState().bpm,
        sim: getSim(),
    }
}
