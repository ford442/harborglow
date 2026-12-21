// =============================================================================
// ATTACHMENT SYSTEM MANAGER - HarborGlow Phase 9
// Central manager that ties together attachment system, effects, and feedback
// =============================================================================

import { CommitProfiler } from '../rendering/CommitProfiler'
import { useEffect, useRef, useCallback, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGameStore } from '../store/useGameStore'
import { GrabController } from '../systems/crane/grabController'
import { getLiveGrabProbe } from '../systems/crane/grabMetrics'
import { getSim } from '../systems/sim/SimContext'
import {
  useAttachmentSystem,
  InstallationEvent,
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

  const shiftHeldRef = useRef(false)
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

  const fireLockFeedback = useCallback(() => {
    playInstallationLock()
    triggerLockShake()
    swaySystem.triggerSettling(config)
  }, [config, triggerLockShake])

  // Effects read through a ref so the controller (and its state) lives for the
  // component's lifetime while the callbacks may change identity.
  const effectsRef = useRef({ fireLockFeedback, setLastInstall })
  effectsRef.current = { fireLockFeedback, setLastInstall }
  const controllerRef = useRef<GrabController | null>(null)
  if (!controllerRef.current) {
    controllerRef.current = new GrabController({
      onLock: () => effectsRef.current.fireLockFeedback(),
      onInstall: (event) => effectsRef.current.setLastInstall(event),
    })
  }

  useFrame((state, delta) => {
    const controller = controllerRef.current!
    // Dev-only live counters (GrabMetricsOverlay installs the probe); null in prod.
    controller.probe = getLiveGrabProbe()
    if (useGameStore.getState().multiplayerRole !== 'spectator') {
      const camPos = camera.position
      updateCameraPosition([camPos.x, camPos.y, camPos.z])
    }
    controller.step(state.clock.elapsedTime, delta, getSim().simTime, shiftHeldRef.current)
    controller.endFrame(delta)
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
