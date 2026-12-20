// =============================================================================
// ATTACHMENT SYSTEM MANAGER - HarborGlow Phase 9
// Central manager that ties together attachment system, effects, and feedback
// =============================================================================

import { CommitProfiler } from '../rendering/CommitProfiler'
import { useEffect, useRef, useCallback, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGameStore } from '../store/useGameStore'
import { getCraneKinematics, moveSpreaderTo } from '../systems/crane/craneKinematics'
import { getAttachPointWorldPosition } from '../systems/attachmentSystemHullPose'
import {
  useAttachmentSystem,
  InstallationEvent,
  findBindCandidate,
  triggerInstallation,
  calculateAttachmentState,
  isBindTargetLive,
  isPointUpgraded,
  stepMagnet,
  RIG_TYPE_COLORS,
} from '../systems/attachmentSystem'
import { useScreenShake } from '../hooks/useScreenShake'
import { playSound, playInstallationCelebration } from '../systems/soundEffects'
import { playInstallationLock } from '../systems/craneSoundSystem'
import { economySystem } from '../systems/economySystem'
import { trainingSystem } from '../systems/trainingSystem'
import { swaySystem } from '../systems/swaySystem'
import MagicalInstallFlash from './MagicalInstallFlash'
import InstallationFeedback from './InstallationFeedback'
import { triggerEmitter } from '../scenes/particles/fxBus'
import { emitterAnchorKey } from '../scenes/particles/emitterAnchors'
import { wallClockMs } from '../utils/fx'

interface AttachmentSystemManagerProps {
  children?: React.ReactNode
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

function distance3D(
  a: [number, number, number],
  b: { x: number; y: number; z: number },
): number {
  const dx = a[0] - b.x
  const dy = a[1] - b.y
  const dz = a[2] - b.z
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

function findBestSnappingTarget(
  ships: ReturnType<typeof useGameStore.getState>['ships'],
  spreader: { x: number; y: number; z: number },
  twistlockEngaged: boolean,
  config: ReturnType<typeof useGameStore.getState>['attachmentSystemConfig'],
): StickyTarget | null {
  let best: StickyTarget | null = null
  let minDistance = Infinity

  for (const ship of ships) {
    for (const point of ship.attachmentPoints || []) {
      if (isPointUpgraded(ship.id, point.partName)) continue

      const worldPos = getAttachPointWorldPosition(ship, point)

      const { state, distance } = calculateAttachmentState(
        ship.id,
        point.partName,
        worldPos,
        spreader,
        twistlockEngaged,
        config,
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
  ships: ReturnType<typeof useGameStore.getState>['ships'],
  target: { shipId: string; partName: string; position: [number, number, number] },
): boolean {
  const ship = ships.find((s) => s.id === target.shipId)
  const point = ship?.attachmentPoints?.find((p) => p.partName === target.partName)
  if (!ship || !point) return false
  getAttachPointWorldPosition(ship, point, target.position)
  return true
}

export default function AttachmentSystemManager({ children }: AttachmentSystemManagerProps) {
  const { camera } = useThree()
  const {
    nearestPoint,
    lastInstall,
    setLastInstall,
    config,
    updateCameraPosition,
    clearLastInstall,
  } = useAttachmentSystem()

  const {
    triggerInstallationShake,
    triggerSnapShake,
    triggerLockShake,
  } = useScreenShake()

  const prevNearestRef = useRef<string | null>(null)
  const prevInstallRef = useRef<string | null>(null)
  const [showFeedback, setShowFeedback] = useState(false)
  const [feedbackData, setFeedbackData] = useState<{
    shipId: string
    partName: string
    rigType: import('../systems/attachmentSystem').RigType
    position: [number, number, number]
  } | null>(null)

  const bindCandidateRef = useRef<InstallationEvent | null>(null)
  const bindStartTimeRef = useRef<number>(0)
  const isBindingRef = useRef(false)
  const prevSpreaderPosRef = useRef<{ x: number; y: number; z: number } | null>(null)
  const stickyTargetRef = useRef<StickyTarget | null>(null)
  const prevSpreaderForVelRef = useRef<{ x: number; y: number; z: number } | null>(null)
  const spreaderVelRef = useRef({ x: 0, z: 0 })
  /** Horizontal displacement the magnet wrote last frame (it is tracking, not flying through). */
  const magnetStepRef = useRef({ x: 0, z: 0 })
  const pointMotionRef = useRef(new Map<string, PointMotion>())
  const motionFrameRef = useRef(0)
  const shiftHeldRef = useRef(false)
  const lockFeedbackFiredRef = useRef(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = true
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])

  const scratchPoint = useRef<[number, number, number]>([0, 0, 0]).current

  const fireLockFeedback = useCallback(() => {
    playInstallationLock()
    triggerLockShake()
    swaySystem.triggerSettling(config)
  }, [config, triggerLockShake])

  const stepAttachment = (state: { clock: { elapsedTime: number } }, delta: number) => {
    const store = useGameStore.getState()
    if (store.multiplayerRole === 'spectator') return

    const camPos = camera.position
    updateCameraPosition([camPos.x, camPos.y, camPos.z])

    const attachmentConfig = store.attachmentSystemConfig
    const spreader = getCraneKinematics().spreaderPos
    const dt = Math.min(delta, 0.05)

    // Hook velocity this frame: operator/sim motion (own writes were snapshotted away)
    // PLUS the magnet's own pull. The bind glide stays excluded (that was the
    // self-cancelling bug of 426e73d), the magnet must not be: against a moving hull
    // the magnet's job is to keep up with it, and counting only the operator would
    // make "tracking at the hull's speed" look like a 0 m/s hook next to a fast point.
    const magnetPrev = magnetStepRef.current
    magnetStepRef.current = { x: 0, z: 0 }
    if (prevSpreaderForVelRef.current && dt > 1e-6) {
      const vx = (spreader.x - prevSpreaderForVelRef.current.x + magnetPrev.x) / dt
      const vz = (spreader.z - prevSpreaderForVelRef.current.z + magnetPrev.z) / dt
      spreaderVelRef.current = { x: vx, z: vz }
    }

    // World motion of every attachment point (the hull moves; the store berth does not).
    const motions = pointMotionRef.current
    const frameNo = ++motionFrameRef.current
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
    if (stickyTargetRef.current) {
      // Follow the hull before measuring anything against the target.
      const stillThere = refreshTarget(store.ships, stickyTargetRef.current)
      const stickyDist = distance3D(stickyTargetRef.current.position, spreader)
      if (
        !stillThere
        || stickyDist > releaseDistance
        // Upgraded, or its ship sailed off / was removed: don't hold the hook on empty air.
        || !isBindTargetLive(store.ships, stickyTargetRef.current.shipId, stickyTargetRef.current.partName)
      ) {
        stickyTargetRef.current = null
      }
    }

    if (!stickyTargetRef.current) {
      stickyTargetRef.current = findBestSnappingTarget(
        store.ships,
        spreader,
        store.twistlockEngaged,
        attachmentConfig,
      )
    }

    const magnetActive = attachmentConfig.magneticEnabled
      && !shiftHeldRef.current
      && !isBindingRef.current
      && stickyTargetRef.current !== null
      && store.multiplayerRole !== 'host'

    if (magnetActive && stickyTargetRef.current) {
      const stickyDist = distance3D(stickyTargetRef.current.position, spreader)
      if (stickyDist <= attachmentConfig.snapRadius) {
        const offsetX = stickyTargetRef.current.position[0] - spreader.x
        const offsetZ = stickyTargetRef.current.position[2] - spreader.z
        const joystickLeft = store.joystickLeft
        const joystickRight = store.joystickRight
        const inputMagnitude = Math.min(
          1,
          Math.sqrt(
            joystickLeft.x * joystickLeft.x
            + joystickLeft.y * joystickLeft.y
            + joystickRight.x * joystickRight.x
            + joystickRight.y * joystickRight.y,
          ),
        )

        const { worldDeltaX, worldDeltaZ } = stepMagnet(
          offsetX,
          offsetZ,
          dt,
          attachmentConfig,
          inputMagnitude,
        )

        if (worldDeltaX !== 0 || worldDeltaZ !== 0) {
          magnetStepRef.current = { x: worldDeltaX, z: worldDeltaZ }
          moveSpreaderTo({
            x: spreader.x + worldDeltaX,
            y: spreader.y,
            z: spreader.z + worldDeltaZ,
          })
        }
      } else {
        swaySystem.clearMagneticGuidance()
      }
    } else {
      swaySystem.clearMagneticGuidance()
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
      const relVx = spreaderVelRef.current.x - (m?.vx ?? 0)
      const relVz = spreaderVelRef.current.z - (m?.vz ?? 0)
      if (Math.hypot(relVx, relVz) > attachmentConfig.captureVelocity) candidate = null
    }

    if (candidate && !isBindingRef.current) {
      if (store.multiplayerRole === 'host') {
        triggerInstallation(candidate.shipId, candidate.partName, candidate.position, (event) => {
          setLastInstall(event)
        })
        stickyTargetRef.current = null
        return
      }
      isBindingRef.current = true
      bindCandidateRef.current = candidate
      bindStartTimeRef.current = state.clock.elapsedTime
      prevSpreaderPosRef.current = { ...getCraneKinematics().spreaderPos }
      stickyTargetRef.current = {
        shipId: candidate.shipId,
        partName: candidate.partName,
        position: candidate.position,
      }

      if (!lockFeedbackFiredRef.current) {
        fireLockFeedback()
        lockFeedbackFiredRef.current = true
      }

      swaySystem.clearMagneticGuidance()
    }

    // A bind ends when the operator lets go (twistlock off, or yanks away faster
    // than captureVelocity) or when its target vanished / was installed by
    // someone else while we were pulling towards it.
    const bound = bindCandidateRef.current
    if (
      isBindingRef.current
      && (
        !candidate
        || !bound
        || !isBindTargetLive(store.ships, bound.shipId, bound.partName)
        // Glide to, and install at, the point's CURRENT pose (updated in place).
        || !refreshTarget(store.ships, bound)
      )
    ) {
      isBindingRef.current = false
      bindCandidateRef.current = null
      prevSpreaderPosRef.current = null
      lockFeedbackFiredRef.current = false
      return
    }

    if (isBindingRef.current && bindCandidateRef.current && prevSpreaderPosRef.current) {
      const elapsed = (state.clock.elapsedTime - bindStartTimeRef.current) * 1000
      const duration = attachmentConfig.bindDurationMs
      const rawProgress = Math.min(1, elapsed / duration)
      const t = rawProgress * rawProgress * (3 - 2 * rawProgress)

      const target = bindCandidateRef.current.position
      const start = prevSpreaderPosRef.current

      moveSpreaderTo({
        x: start.x + (target[0] - start.x) * t,
        y: start.y + (target[1] - start.y) * t,
        z: start.z + (target[2] - start.z) * t,
      })

      if (rawProgress >= 1) {
        triggerInstallation(
          bindCandidateRef.current.shipId,
          bindCandidateRef.current.partName,
          bindCandidateRef.current.position,
          (event) => {
            setLastInstall(event)
          },
        )
        isBindingRef.current = false
        bindCandidateRef.current = null
        prevSpreaderPosRef.current = null
        lockFeedbackFiredRef.current = false
        stickyTargetRef.current = null
      }
    }
  }

  useFrame((state, delta) => {
    stepAttachment(state, delta)
    // Snapshot AFTER this frame's own magnet/bind writes. The next frame's speed
    // estimate then only sees motion made by the operator / sim. Measured before
    // the writes it counted the bind's own 150 ms glide (up to ~20 m/s) as
    // "too fast", cancelled the bind, re-armed it a frame later and fired the lock
    // cue again — a stutter of cancel/re-bind pairs and ~8 lock sounds per grab.
    const p = getCraneKinematics().spreaderPos
    prevSpreaderForVelRef.current = { x: p.x, y: p.y, z: p.z }
  })

  useEffect(() => {
    const nearestId = nearestPoint ? `${nearestPoint.shipId}-${nearestPoint.partName}` : null

    if (nearestId !== prevNearestRef.current) {
      if (nearestId && nearestPoint?.state === 'snapping') {
        playSound('snapEnter')
        triggerSnapShake()
      } else if (prevNearestRef.current && !nearestId) {
        playSound('snapExit')
      }

      prevNearestRef.current = nearestId
    }
  }, [nearestPoint, triggerSnapShake])

  const handleInstallComplete = useCallback((event: InstallationEvent) => {
    playInstallationCelebration(event.rigType)

    const gameState = useGameStore.getState()
    const ship = gameState.ships.find((s) => s.id === event.shipId)
    if (ship) {
      triggerInstallationShake(ship.length)
    }

    // Real operator performance, same measurements the reputation path uses:
    // haul time from the twistlock engaging, live sway at the moment of install.
    // (syncAccuracy has no measured source yet and stays a neutral estimate.)
    const startedAt = gameState.installAttemptStartedAt
    const earnings = economySystem.recordInstallation({
      rigType: event.rigType,
      timeSeconds: startedAt !== null ? (wallClockMs() - startedAt) / 1000 : 25,
      targetTimeSeconds: 30,
      swayPercent: swaySystem.getState().magnitude,
      syncAccuracy: 0.7,
      weather: gameState.weather,
      isEventActive: gameState.activeHarborEvents.length > 0,
    })

    window.dispatchEvent(new CustomEvent('showCreditFeedback', { detail: earnings }))

    if (gameState.gameMode === 'training') {
      trainingSystem.recordInstallation(event.shipId)
    }

    setFeedbackData({
      shipId: event.shipId,
      partName: event.partName,
      rigType: event.rigType,
      position: event.position,
    })
    setShowFeedback(true)
  }, [triggerInstallationShake])

  useEffect(() => {
    if (lastInstall && lastInstall.timestamp !== Number(prevInstallRef.current)) {
      handleInstallComplete(lastInstall)
      prevInstallRef.current = String(lastInstall.timestamp)
      // GPU burst at the attachment point's true world pose (falls back to the
      // event position); a no-op when the compute particle engine is off.
      triggerEmitter(
        'installBurst',
        { anchorKey: emitterAnchorKey(lastInstall.shipId, lastInstall.partName), position: lastInstall.position },
        { color: RIG_TYPE_COLORS[lastInstall.rigType].primary },
      )
      // The ONE dashboard auto-promotion trigger: fires once per real install
      // (triggerInstallation returned true), UI-side, with ship + part known.
      // The store owns layout/restore; ignored while the user has locked feeds.
      useGameStore.getState().promoteDashboardView({
        shipId: lastInstall.shipId,
        partName: lastInstall.partName,
      })
    }
  }, [lastInstall, handleInstallComplete])

  const handleFeedbackComplete = useCallback(() => {
    setShowFeedback(false)
    setFeedbackData(null)
    clearLastInstall()
  }, [clearLastInstall])

  const twistlockEngaged = useGameStore((s) => s.twistlockEngaged)
  const prevTwistlockRef = useRef(twistlockEngaged)

  useEffect(() => {
    if (twistlockEngaged !== prevTwistlockRef.current) {
      playSound(twistlockEngaged ? 'twistlockEngage' : 'twistlockDisengage')
      prevTwistlockRef.current = twistlockEngaged
    }
  }, [twistlockEngaged])

  return (
    <>
      <CommitProfiler id="AttachmentSystemManager">
      {lastInstall && (
        <MagicalInstallFlash
          position={lastInstall.position}
          color={RIG_TYPE_COLORS[lastInstall.rigType].primary}
          active={true}
        />
      )}

      {showFeedback && feedbackData && (
        <InstallationFeedback
          shipId={feedbackData.shipId}
          partName={feedbackData.partName}
          rigType={feedbackData.rigType}
          position={feedbackData.position}
          onComplete={handleFeedbackComplete}
        />
      )}

      </CommitProfiler>

      {children}
    </>
  )
}
