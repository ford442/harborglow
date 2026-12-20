import { useGameStore } from '../../../../store/useGameStore'
import { systemRegistry } from '../../../bootstrap/SystemRegistry'
import type { SystemGroup } from '../../../bootstrap/types'
import { IDLE_CRANE_AXES, type CraneAxes } from '../../../cranePhysics'
import { simScheduler } from '../../FixedStepScheduler'
import { SIM_DT } from '../../SimContext'
import { applyReplayInput } from '../../applyInput'
import { bootHeadlessRegistry, resetDeterministicSystems, stepHeadless } from '../../headless'
import { recordHostInput } from '../../hostInput'
import type { ReplayFile } from '../../replay'

// =============================================================================
// GOLDEN SCENARIOS — recorded live through the same input path the game uses
// (recordHostInput → input log), then replayed headlessly by golden.test.ts
// against the hashes committed next to this file. Regenerate with
//   npm run test:golden:update
// after an intentional sim change, and say which systems moved in the PR.
// =============================================================================

export interface GoldenScenario {
  name: string
  seed: number
  ticks: number
  /** Groups bootHeadlessRegistry() pauses that the scenario needs. */
  resumeGroups?: SystemGroup[]
  /** Called once per tick before it runs; record inputs here. */
  drive(tick: number): void
}

function axes(partial: Partial<CraneAxes>): CraneAxes {
  return { ...IDLE_CRANE_AXES, ...partial }
}

export const GOLDEN_SCENARIOS: GoldenScenario[] = [
  {
    // Crane mode: a container ship arrives, the operator drives the spreader
    // over it, locks on, and installs every rig (music starts on the last).
    name: 'crane-install',
    seed: 1001,
    ticks: 900,
    resumeGroups: ['crane'],
    drive(tick) {
      if (tick === 5) {
        useGameStore.setState({ operationMode: 'crane' })
        recordHostInput('ship.spawn', { type: 'container' })
      }
      if (tick === 20) recordHostInput('crane.axes', axes({ leftX: 0.8, leftActive: true }))
      if (tick === 140) recordHostInput('crane.axes', axes({ leftY: -0.6, leftActive: true, rightY: 0.5, rightActive: true }))
      if (tick === 260) recordHostInput('crane.axes', axes({ twistlock: true }))
      if (tick >= 300 && tick % 60 === 0) {
        const ship = useGameStore.getState().ships[0]
        const installed = new Set(useGameStore.getState().installedUpgrades.map((u) => `${u.shipId}:${u.partName}`))
        const next = ship?.attachmentPoints.find((p) => !installed.has(`${ship.id}:${p.partName}`))
        if (ship && next) recordHostInput('upgrade.install', { shipId: ship.id, partName: next.partName })
      }
      if (tick === 700) recordHostInput('crane.axes', axes({}))
    },
  },
  {
    // Tugboat storm rescue: the distressed hull spawns, the storm builds over
    // its whole duration and ends (wind, rain, lightning all draw the RNG).
    name: 'storm-rescue',
    seed: 2002,
    ticks: 2400,
    drive(tick) {
      if (tick === 5) recordHostInput('ship.spawn', { type: 'tanker' })
      if (tick === 30) recordHostInput('storm.start', { duration: 30 })
    },
  },
  {
    // Ice escort: seeded pack ice, the breaker clears a channel, then the
    // mission resolves.
    name: 'ice-escort',
    seed: 3003,
    ticks: 1500,
    drive(tick) {
      if (tick === 10) recordHostInput('mission.iceEscort.start', { seed: 204 })
      if (tick === 1400) recordHostInput('mission.iceEscort.complete', null)
    },
  },
]

/** Plays a scenario live, recording its inputs; returns the replay file. */
export function recordScenario(scenario: GoldenScenario): ReplayFile {
  simScheduler.reset(scenario.seed)
  resetDeterministicSystems()
  bootHeadlessRegistry()
  for (const group of scenario.resumeGroups ?? []) systemRegistry.resumeGroup(group)
  simScheduler.setInputHandler((entry) => applyReplayInput(entry))
  simScheduler.startRecording()
  try {
    while (simScheduler.tick < scenario.ticks) {
      stepHeadless(SIM_DT, () => scenario.drive(simScheduler.tick))
    }
    return simScheduler.stopRecording()
  } finally {
    simScheduler.setInputHandler(null)
  }
}
