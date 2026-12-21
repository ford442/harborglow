// =============================================================================
// GRAB CONTROLLER — the per-frame magnet → bind → install flow, without React
//
// AttachmentSystemManager owns one of these and calls step() + endFrame() from
// useFrame; the headless scenario runner (grabScenario.ts) drives the very same
// object with no canvas, no GPU and no wall clock. Presentation (lock sound,
// screen shake, celebration) stays with the caller via GrabEffects.
// =============================================================================

import { useGameStore } from '../../store/useGameStore'
import { getCraneKinematics, moveSpreaderTo } from './craneKinematics'
import { getAttachPointWorldPosition } from '../attachmentSystemHullPose'
import {
  type AttachmentSystemConfig,
  type InstallationEvent,
  calculateAttachmentState,
  findBindCandidate,
  isBindTargetLive,
  isPointUpgraded,
  MAGNET_MAX_STEP,
  stepMagnet,
  triggerInstallation,
} from '../attachmentSystem'
import { swaySystem } from '../swaySystem'
import type { GrabProbe } from './grabMetrics'

type Ships = ReturnType<typeof useGameStore.getState>['ships']

export interface GrabEffects {
  /** Lock cue: once per bind (sound + shake + sway settle in the app). */
  onLock(config: AttachmentSystemConfig): void
  onInstall(event: InstallationEvent): void
}

interface StickyTarget {
  shipId: string
  partName: string
  /** Refreshed in place from the live hull every frame; never a snapshot from acquisition. */
  position: [number, number, number]
}

/** World motion of one attachment point, estimated from consecutive frames. */
interface PointMotion {
  x: number
  y: number
  z: number
  /** Horizontal velocity, m/s (the capture gate is horizontal, like the hook speed). */
  vx: number
  vz: number
  seen: number
}

const pointKey = (shipId: string, partName: string) => `${shipId}:${partName}`

function distance3D(a: [number, number, number], b: { x: number; y: number; z: number }): number {
  const dx = a[0] - b.x
  const dy = a[1] - b.y
  const dz = a[2] - b.z
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

function findBestSnappingTarget(
  ships: Ships,
  spreader: { x: number; y: number; z: number },
  twistlockEngaged: boolean,
  config: AttachmentSystemConfig,
): StickyTarget | null {
  let best: StickyTarget | null = null
  let minDistance = Infinity
  for (const ship of ships) {
    for (const point of ship.attachmentPoints || []) {
      if (isPointUpgraded(ship.id, point.partName)) continue
      const worldPos = getAttachPointWorldPosition(ship, point)
      const { state, distance } = calculateAttachmentState(
        ship.id, point.partName, worldPos, spreader, twistlockEngaged, config,
      )
      if (state === 'snapping' && distance < minDistance) {
        minDistance = distance
        best = { shipId: ship.id, partName: point.partName, position: worldPos }
      }
    }
  }
  return best
}

/**
 * Re-resolve a held target from the live hull, in place. Returns false when the
 * ship or point no longer exists. The magnet and the bind both hold a target for
 * many frames; if the hull heaves, rolls or drifts meanwhile the held position
 * must follow it, or they chase (and install on) where the point used to be.
 */
function refreshTarget(
  ships: Ships,
  target: { shipId: string; partName: string; position: [number, number, number] },
): boolean {
  const ship = ships.find((s) => s.id === target.shipId)
  const point = ship?.attachmentPoints?.find((p) => p.partName === target.partName)
  if (!ship || !point) return false
  getAttachPointWorldPosition(ship, point, target.position)
  return true
}

export class GrabController {
  probe: GrabProbe | null = null

  private bindCandidate: InstallationEvent | null = null
  private bindStartTime = 0
  private isBinding = false
  private bindStartPos: { x: number; y: number; z: number } | null = null
  private sticky: StickyTarget | null = null
  private prevSpreaderForVel: { x: number; y: number; z: number } | null = null
  private spreaderVel = { x: 0, z: 0 }
  /** Hook velocity from operator/sim motion, m/s, measured over sim time. */
  private operatorVel = { x: 0, z: 0 }
  private prevSimTime: number | null = null
  /** Horizontal displacement the magnet wrote last frame (it is tracking, not flying through). */
  private magnetStep = { x: 0, z: 0 }
  private magnetStepDt = 0
  /** Unspent magnet time (< MAGNET_MAX_STEP) carried to the next frame. */
  private magnetClock = 0
  private pointMotion = new Map<string, PointMotion>()
  private motionFrame = 0
  private lockFeedbackFired = false
  private readonly scratchPoint: [number, number, number] = [0, 0, 0]

  constructor(private readonly effects: GrabEffects) {}

  /**
   * One render frame. `elapsed` is the render clock (s), `delta` the frame time,
   * `simTime` the fixed-step sim clock (getSim().simTime) after this frame's
   * ticks, `shiftHeld` suspends the magnet. Call endFrame() after it.
   */
  step(elapsed: number, delta: number, simTime: number, shiftHeld: boolean): void {
    const store = useGameStore.getState()
    if (store.multiplayerRole === 'spectator') return

    const attachmentConfig = store.attachmentSystemConfig
    const spreader = getCraneKinematics().spreaderPos
    const dt = Math.min(delta, 0.05)

    // Hook velocity = operator/sim motion + the magnet's own pull.
    // - Our own writes were snapshotted away in endFrame(). The bind glide stays
    //   excluded (that was the self-cancelling bug of 426e73d).
    // - Operator motion happens only on fixed 1/60 s sim ticks, so it is divided
    //   by the SIM time that elapsed, not the render frame time. Per render frame,
    //   144 fps read 0 m/s (no tick) then 24 m/s (one tick) for a 10 m/s hook: a
    //   fly-through passed the gate on the quiet frames and a held stick re-bound
    //   ~35 times per grab. Frames with no tick and no motion keep the estimate.
    // - The magnet must count: against a moving hull its job is to keep up with
    //   it, and "tracking at the hull's speed" must not read as a 0 m/s hook.
    const magnetPrev = this.magnetStep
    const magnetPrevDt = this.magnetStepDt
    this.magnetStep = { x: 0, z: 0 }
    const simElapsed = this.prevSimTime === null ? 0 : simTime - this.prevSimTime
    this.prevSimTime = simTime
    if (this.prevSpreaderForVel && dt > 1e-6) {
      const ox = spreader.x - this.prevSpreaderForVel.x
      const oz = spreader.z - this.prevSpreaderForVel.z
      if (simElapsed > 1e-9) {
        this.operatorVel = { x: ox / simElapsed, z: oz / simElapsed }
      } else if (ox !== 0 || oz !== 0) {
        // Moved outside the sim step (autopilot / network patch): render time.
        this.operatorVel = { x: ox / dt, z: oz / dt }
      }
      const mvx = magnetPrevDt > 1e-6 ? magnetPrev.x / magnetPrevDt : 0
      const mvz = magnetPrevDt > 1e-6 ? magnetPrev.z / magnetPrevDt : 0
      this.spreaderVel = { x: this.operatorVel.x + mvx, z: this.operatorVel.z + mvz }
    }

    // World motion of every attachment point (the hull moves; the store berth does not).
    const motions = this.pointMotion
    const scratchPoint = this.scratchPoint
    const frameNo = ++this.motionFrame
    for (const ship of store.ships) {
      for (const point of ship.attachmentPoints || []) {
        const key = pointKey(ship.id, point.partName)
        let m = motions.get(key)
        if (!m) {
          m = { x: 0, y: 0, z: 0, vx: 0, vz: 0, seen: 0 }
          getAttachPointWorldPosition(ship, point, scratchPoint)
          m.x = scratchPoint[0]; m.y = scratchPoint[1]; m.z = scratchPoint[2]
          motions.set(key, m)
        } else {
          getAttachPointWorldPosition(ship, point, scratchPoint)
          if (dt > 1e-6) {
            m.vx = (scratchPoint[0] - m.x) / dt
            m.vz = (scratchPoint[2] - m.z) / dt
          }
          m.x = scratchPoint[0]; m.y = scratchPoint[1]; m.z = scratchPoint[2]
        }
        m.seen = frameNo
      }
    }
    if (motions.size > 0) {
      for (const [key, m] of motions) if (m.seen !== frameNo) motions.delete(key)
    }

    const releaseDistance = attachmentConfig.snapRadius * attachmentConfig.releaseHysteresis
    if (this.sticky) {
      // Follow the hull before measuring anything against the target.
      const stillThere = refreshTarget(store.ships, this.sticky)
      const stickyDist = distance3D(this.sticky.position, spreader)
      if (
        !stillThere
        || stickyDist > releaseDistance
        // Upgraded, or its ship sailed off / was removed: don't hold the hook on empty air.
        || !isBindTargetLive(store.ships, this.sticky.shipId, this.sticky.partName)
      ) {
        this.sticky = null
      }
    }

    if (!this.sticky) {
      this.sticky = findBestSnappingTarget(store.ships, spreader, store.twistlockEngaged, attachmentConfig)
    }

    const magnetActive = attachmentConfig.magneticEnabled
      && !shiftHeld
      && !this.isBinding
      && this.sticky !== null
      && store.multiplayerRole !== 'host'

    if (magnetActive && this.sticky) {
      const stickyDist = distance3D(this.sticky.position, spreader)
      if (stickyDist <= attachmentConfig.snapRadius) {
        const offsetX = this.sticky.position[0] - spreader.x
        const offsetZ = this.sticky.position[2] - spreader.z
        const { joystickLeft, joystickRight } = store
        const inputMagnitude = Math.min(
          1,
          Math.sqrt(
            joystickLeft.x * joystickLeft.x
            + joystickLeft.y * joystickLeft.y
            + joystickRight.x * joystickRight.x
            + joystickRight.y * joystickRight.y,
          ),
        )

        // Fixed 1/120 s magnet clock. The spring is only well defined at that step
        // (its falloff attenuates the carried velocity per step), and 20/30/60 fps
        // frames are whole multiples of it; at 144 fps a per-frame dt of 1/144
        // pulled ~20 % slower. Whole steps only; the remainder carries over.
        const steps = Math.floor((this.magnetClock + dt) / MAGNET_MAX_STEP + 1e-6)
        this.magnetClock = Math.max(0, this.magnetClock + dt - steps * MAGNET_MAX_STEP)
        const { worldDeltaX, worldDeltaZ } = steps > 0
          ? stepMagnet(offsetX, offsetZ, steps * MAGNET_MAX_STEP, attachmentConfig, inputMagnitude)
          : { worldDeltaX: 0, worldDeltaZ: 0 }

        if (worldDeltaX !== 0 || worldDeltaZ !== 0) {
          this.magnetStep = { x: worldDeltaX, z: worldDeltaZ }
          this.magnetStepDt = dt
          moveSpreaderTo({ x: spreader.x + worldDeltaX, y: spreader.y, z: spreader.z + worldDeltaZ })
        }
      } else {
        this.releaseMagnet()
      }
    } else {
      this.releaseMagnet()
    }

    const nearest = findBindCandidate(
      store.ships,
      getCraneKinematics().spreaderPos,
      store.twistlockEngaged,
      attachmentConfig,
    )
    // Capture gate on RELATIVE speed: hook velocity minus the point's own velocity.
    // A hull sliding through a still hook is as un-catchable as a hook flying past a
    // still hull; an operator keeping pace with a fast hull is not flying past it.
    // (A point seen for the first time has unknown velocity and counts as still.)
    let candidate = nearest
    if (nearest) {
      const m = motions.get(pointKey(nearest.shipId, nearest.partName))
      const relVx = this.spreaderVel.x - (m?.vx ?? 0)
      const relVz = this.spreaderVel.z - (m?.vz ?? 0)
      if (Math.hypot(relVx, relVz) > attachmentConfig.captureVelocity) candidate = null
    }

    if (candidate && !this.isBinding) {
      if (store.multiplayerRole === 'host') {
        if (triggerInstallation(candidate.shipId, candidate.partName, candidate.position, this.effects.onInstall)) {
          this.probe?.install()
        }
        this.sticky = null
        return
      }
      this.isBinding = true
      this.bindCandidate = candidate
      this.bindStartTime = elapsed
      this.bindStartPos = { ...getCraneKinematics().spreaderPos }
      this.sticky = { shipId: candidate.shipId, partName: candidate.partName, position: candidate.position }
      // The glide supersedes this frame's magnet write: it must not count as hook
      // speed next frame (at 30 fps a 3 m/s approach read 6.15 m/s > captureVelocity
      // and cancelled its own bind, 5 lock cues per grab).
      this.magnetStep = { x: 0, z: 0 }
      this.probe?.bindStart()

      if (!this.lockFeedbackFired) {
        this.effects.onLock(attachmentConfig)
        this.probe?.lockCue()
        this.lockFeedbackFired = true
      }

      swaySystem.clearMagneticGuidance()
    }

    // A bind ends when the operator lets go (twistlock off, or yanks away faster
    // than captureVelocity) or when its target vanished / was installed by
    // someone else while we were pulling towards it.
    const bound = this.bindCandidate
    if (
      this.isBinding
      && (
        !candidate
        || !bound
        || !isBindTargetLive(store.ships, bound.shipId, bound.partName)
        // Glide to, and install at, the point's CURRENT pose (updated in place).
        || !refreshTarget(store.ships, bound)
      )
    ) {
      this.endBind()
      this.probe?.bindCancel()
      return
    }

    if (this.isBinding && this.bindCandidate && this.bindStartPos) {
      const elapsedMs = (elapsed - this.bindStartTime) * 1000
      const rawProgress = Math.min(1, elapsedMs / attachmentConfig.bindDurationMs)
      const t = rawProgress * rawProgress * (3 - 2 * rawProgress)

      const target = this.bindCandidate.position
      const start = this.bindStartPos
      moveSpreaderTo({
        x: start.x + (target[0] - start.x) * t,
        y: start.y + (target[1] - start.y) * t,
        z: start.z + (target[2] - start.z) * t,
      })

      if (rawProgress >= 1) {
        const b = this.bindCandidate
        if (triggerInstallation(b.shipId, b.partName, b.position, this.effects.onInstall)) {
          this.probe?.install()
        }
        this.endBind()
        this.sticky = null
      }
    }
  }

  /**
   * Snapshot AFTER this frame's own magnet/bind writes. The next frame's speed
   * estimate then only sees motion made by the operator / sim. Measured before
   * the writes it counted the bind's own 150 ms glide (up to ~20 m/s) as
   * "too fast", cancelled the bind, re-armed it a frame later and fired the lock
   * cue again — a stutter of cancel/re-bind pairs and ~8 lock sounds per grab.
   */
  endFrame(delta: number): void {
    const p = getCraneKinematics().spreaderPos
    this.prevSpreaderForVel = { x: p.x, y: p.y, z: p.z }
    this.probe?.endFrame(delta, p)
  }

  private releaseMagnet(): void {
    swaySystem.clearMagneticGuidance()
    this.magnetClock = 0
  }

  private endBind(): void {
    this.isBinding = false
    this.bindCandidate = null
    this.bindStartPos = null
    this.lockFeedbackFired = false
  }
}
