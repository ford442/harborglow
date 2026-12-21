// =============================================================================
// GRAB SCENARIO RUNNER — headless, deterministic crane grabs with metrics
//
// Drives the real stepCrane (fixed 1/60 s sim ticks, like MainScene's
// FixedStepScheduler) and the real GrabController (once per render frame, like
// AttachmentSystemManager's useFrame) at a chosen render frame rate. No React,
// no GPU, no wall clock: time is frame index × dt. Used by the snapshot tests in
// __tests__/grabScenarios.test.ts; see docs/systems/GRAB_METRICS.md.
// =============================================================================

import { useGameStore, type Ship } from '../../store/useGameStore'
import { DEFAULT_ATTACHMENT_CONFIG, type AttachmentSystemConfig } from '../attachmentSystem'
import { resetHullPoses, setHullPose } from '../attachmentSystemHullPose'
import { swaySystem } from '../swaySystem'
import { SIM_DT } from '../sim/SimContext'
import { IDLE_CRANE_AXES, stepCrane, type CraneAxes } from '../cranePhysics'
import { craneKinematics, getCraneKinematics, type CranePose } from './craneKinematics'
import { GrabController } from './grabController'
import { GrabMetricsRecorder, type GrabMetrics } from './grabMetrics'

const GRAB_SCENARIO_SHIP_ID = 'grab-ship'

export interface GrabScenario {
  name: string
  /** Attachment points, relative to the hull origin. */
  points: Array<[partName: string, position: [number, number, number]]>
  /** Hull berth (store position). */
  berth?: [number, number, number]
  /** Spreader pose at t = 0. Trolley and cable depth start at the crane home pose. */
  start: CranePose
  durationS: number
  /** Operator input at sim time t (sampled once per 1/60 s sim tick). */
  input?: (t: number) => Partial<CraneAxes>
  /** Live hull origin at render time t (heave / surge); omitted = the berth, unmoving. */
  hull?: (t: number) => [number, number, number]
  config?: Partial<AttachmentSystemConfig>
  /**
   * false for scenarios that sit on a threshold on purpose (e.g. approach speed
   * ≈ captureVelocity): counts must agree across frame rates, timing need not.
   */
  compareTiming?: boolean
}

export interface GrabScenarioResult extends GrabMetrics {
  fps: number
  finalPos: CranePose
}

/** The render frame rates every scenario must behave identically at. */
export const GRAB_SCENARIO_FPS = [20, 30, 60, 144] as const

function makeShip(s: GrabScenario): Ship {
  return {
    id: GRAB_SCENARIO_SHIP_ID,
    type: 'cruise',
    modelName: 'grab-scenario',
    position: s.berth ?? [0, 0, 0],
    length: 100,
    attachmentPoints: s.points.map(([partName, position]) => ({ partName, position, rotation: [0, 0, 0] })),
  } as Ship
}

/**
 * Run one scenario at `fps` from a clean slate. Mutates the shared game store,
 * crane kinematics, sway and hull-pose singletons (it is the real code path);
 * callers in the app must not run it while a game is live.
 */
export function runGrabScenario(s: GrabScenario, fps: number): GrabScenarioResult {
  craneKinematics.getState().reset()
  // Spreader only; trolley/depth stay at home, exactly as the bug reports saw it.
  craneKinematics.setState({ spreaderPos: { ...s.start } })
  swaySystem.clearMagneticGuidance()
  resetHullPoses()
  useGameStore.setState({
    ships: [makeShip(s)],
    installedUpgrades: [],
    craneUpgrades: [],
    twistlockEngaged: false,
    isMoving: false,
    multiplayerRole: 'offline',
    attachmentSystemConfig: { ...DEFAULT_ATTACHMENT_CONFIG, ...s.config },
    joystickLeft: { x: 0, y: 0 },
    joystickRight: { x: 0, y: 0 },
  } as Partial<ReturnType<typeof useGameStore.getState>>)

  const recorder = new GrabMetricsRecorder()
  const controller = new GrabController({ onLock: () => {}, onInstall: () => {} })
  controller.probe = recorder

  const dt = 1 / fps
  const frames = Math.round(s.durationS * fps)
  let ticks = 0
  for (let f = 1; f <= frames; f++) {
    const t = f * dt
    // Fixed-step sim: run every 1/60 s tick that is due by the end of this frame
    // (integer arithmetic, so no accumulator drift between frame rates).
    const due = Math.floor((t + 1e-9) / SIM_DT)
    while (ticks < due) {
      const simT = ticks * SIM_DT
      stepCrane(SIM_DT, { ...IDLE_CRANE_AXES, ...s.input?.(simT) })
      ticks++
    }
    if (s.hull) {
      const [x, y, z] = s.hull(t)
      setHullPose(GRAB_SCENARIO_SHIP_ID, x, y, z)
    }
    controller.step(t, dt, ticks * SIM_DT, false)
    controller.endFrame(dt)
  }

  const p = getCraneKinematics().spreaderPos
  resetHullPoses()
  return { ...recorder.metrics, fps, finalPos: { x: p.x, y: p.y, z: p.z } }
}
