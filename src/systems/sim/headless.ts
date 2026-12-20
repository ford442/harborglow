import * as THREE from 'three'

import { useGameStore } from '../../store/useGameStore'
import { systemRegistry } from '../bootstrap/SystemRegistry'
import {
  ensureMainSceneSystemsRegistered,
  resetMainSceneSystemsRegistrationForTests,
} from '../bootstrap/mainSceneSystems'
import type { FrameContext, SystemGroup } from '../bootstrap/types'
import { stormSystem } from '../StormSystem'
import { applyReplayInput } from './applyInput'
import { SIM_DT } from './SimContext'
import { simScheduler } from './FixedStepScheduler'
import { captureSimSnapshot, hashSimSnapshot } from './hashState'
import type { ReplayFile } from './replay'

const dummyCamera = new THREE.PerspectiveCamera()
const dummyTrolley = new THREE.Vector3()

function dummyFrameContext(): FrameContext {
  return {
    delta: SIM_DT,
    elapsedTime: simScheduler.simTime,
    camera: dummyCamera,
    swayTrolleyPosition: dummyTrolley,
    bpm: 120,
    sim: simScheduler.context,
  }
}

/**
 * Resets every `sim` entry of the system registry (docs/systems/DETERMINISM.md),
 * registering the main-scene table first if nothing has yet. There is no list
 * here on purpose: a new sim system is covered by registering it.
 */
export function resetDeterministicSystems(opts: { preserveStoreMode?: boolean } = {}): void {
  ensureMainSceneSystemsRegistered()
  const { operationMode, gameMode } = useGameStore.getState()
  systemRegistry.resetAll(simScheduler.seedValue)
  if (opts.preserveStoreMode) useGameStore.setState({ operationMode, gameMode })
}

export function bootHeadlessRegistry(): void {
  systemRegistry.clear()
  resetMainSceneSystemsRegistrationForTests()
  ensureMainSceneSystemsRegistered()
  systemRegistry.unregister('ambient-marine-life')
  systemRegistry.unregister('experimental-tech')
  systemRegistry.startAll()
  systemRegistry.pauseGroup('crane')
}

export interface HeadlessRunOptions {
  /** Start an active storm after reset so lightning/wind consume the RNG stream. */
  startStorm?: boolean
  /**
   * Pause spawn-heavy groups so long frame-rate runs stay O(ticks).
   * Time, weather, lighting, waves, and storm still tick.
   */
  coreOnly?: boolean
}

export function runHeadlessTicks(
  seed: number,
  ticks: number,
  frameHz = 60,
  opts: HeadlessRunOptions = {},
): string {
  simScheduler.reset(seed)
  resetDeterministicSystems()
  bootHeadlessRegistry()
  if (opts.coreOnly) {
    systemRegistry.pauseGroup('traffic')
    systemRegistry.pauseGroup('ambient')
    systemRegistry.pauseGroup('harbor-events')
  }
  if (opts.startStorm) stormSystem.start(180)
  const frameDt = 1 / frameHz
  while (simScheduler.tick < ticks) {
    const remaining = ticks - simScheduler.tick
    simScheduler.advance(Math.min(frameDt, remaining * SIM_DT + 1e-9), (sim) => {
      systemRegistry.tick(sim.dt, dummyFrameContext())
    })
  }
  return hashSimSnapshot()
}

export function tickSimSystems(): void {
  systemRegistry.tick(SIM_DT, dummyFrameContext())
}

export function stepHeadless(frameDt = SIM_DT, beforeTick?: () => void): void {
  simScheduler.advance(frameDt, (sim) => {
    beforeTick?.()
    systemRegistry.tick(sim.dt, dummyFrameContext())
  })
}

export interface HeadlessReplayOptions {
  /** Groups bootHeadlessRegistry() pauses that this replay needs ticking (e.g. 'crane'). */
  resumeGroups?: SystemGroup[]
}

export function runHeadlessReplay(file: ReplayFile, ticks: number, opts: HeadlessReplayOptions = {}): string {
  simScheduler.loadReplay(file, (entry) => {
    applyReplayInput(entry)
  })
  resetDeterministicSystems()
  bootHeadlessRegistry()
  for (const group of opts.resumeGroups ?? []) systemRegistry.resumeGroup(group)
  while (simScheduler.tick < ticks) {
    stepHeadless(SIM_DT)
  }
  return hashSimSnapshot()
}

export { captureSimSnapshot, hashSimSnapshot }
