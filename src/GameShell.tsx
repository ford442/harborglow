import { useState, useEffect, useMemo, useRef, Suspense, lazy, type ComponentProps } from 'react'
import { Canvas, type Renderer as FiberRenderer } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { KeyboardControls } from '@react-three/drei'
import { Leva } from 'leva'
import { useGameStore } from './store/useGameStore'
import { SHIP_TYPES, type ShipType } from './store/gameStoreDomainTypes'
import { ShipSpawner } from './systems/shipSpawner'
import { recordHostInput } from './systems/sim/hostInput'
import {
  createGameRenderer,
  parseScreenshotMode,
  resolveContextOptions,
  parseTiledLighting,
  shadowMapTypeForQuality,
  shadowQualityForPreset,
  RendererDiagnosticsMonitor,
  FrameBudgetMonitor,
  WireframeDebug,
  runWebgpuBootProbe,
  getWebgpuProbe,
  toWebgpuProbePublic,
  capturePosterPng,
  setLiveRenderer,
  reportWebgpuDeviceLost,
  type WebgpuProbePublic,
} from './rendering'
import type { TrainingModuleId } from './systems/trainingSystem'
import ErrorBoundary from './components/ErrorBoundary'
import HUD from './components/HUD'
import WebGPUFatalOverlay from './components/WebGPUFatalOverlay'
import { qualityTier, resolveCanvasDpr } from './rendering/qualityTiers'
import GpuTimingMonitor from './rendering/GpuTimingMonitor'
import AdaptiveQualityDriver from './rendering/AdaptiveQualityDriver'
import { useDevicePixelRatio } from './hooks/useDevicePixelRatio'
import { getGpuTiming } from './rendering/gpuTiming'
import { getFrameBudgetSnapshot } from './rendering/frameBudgetState'
import { rigLightCount } from './scenes/lightRigs/rigLightPool'
import type { QualityMode } from './store/gameStoreDomainTypes'
import TrainingHUD from './components/TrainingHUD'
import GrabMetricsOverlay from './components/GrabMetricsOverlay'

/** Wait before re-probing after a device loss (driver resets take a moment). */
const DEVICE_LOSS_REPROBE_DELAY_MS = 300

const MainScene = lazy(() => import(/* webpackChunkName: "main-scene" */ './scenes/MainScene'))

type CanvasGlProp = ComponentProps<typeof Canvas>['gl']
const asGlProp = (
  factory: (canvas: HTMLCanvasElement) => Promise<FiberRenderer>
): CanvasGlProp => async (defaultProps) => factory(defaultProps.canvas as HTMLCanvasElement)

const WALKING_CONTROL_MAP = [
  { name: 'forward', keys: ['KeyW'] },
  { name: 'backward', keys: ['KeyS'] },
  { name: 'left', keys: ['KeyA'] },
  { name: 'right', keys: ['KeyD'] },
  { name: 'jump', keys: ['Space'] },
  { name: 'sprint', keys: ['ShiftLeft', 'ShiftRight'] },
]

export interface GameShellProps {
  harborTheme: 'industrial' | 'arctic' | 'tropical'
  onOpenTraining: () => void
  currentTrainingModule: TrainingModuleId | null
  onCompleteTrainingModule: () => void
}

export default function GameShell({
  harborTheme,
  onOpenTraining,
  currentTrainingModule,
  onCompleteTrainingModule,
}: GameShellProps) {
  const [probe, setProbe] = useState<WebgpuProbePublic | null>(null)
  const [probeOk, setProbeOk] = useState(false)
  const [factoryFailed, setFactoryFailed] = useState(false)
  // Device-loss recovery: one in-place re-probe + Canvas remount per session.
  const [recovering, setRecovering] = useState(false)
  const [canvasEpoch, setCanvasEpoch] = useState(0)
  const recoveryUsedRef = useRef(false)
  const [wireframeDebug, setWireframeDebug] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('wireframe')
    return raw === '1' || raw === 'true'
  })
  const [physicsDebug, setPhysicsDebug] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('physicsDebug')
    return raw === '1' || raw === 'true'
  })

  const [screenshotMode] = useState(() => parseScreenshotMode())
  const [tiledLighting] = useState(() => parseTiledLighting())
  const rendererRef = useRef<FiberRenderer | null>(null)
  const qualityPreset = useGameStore(state => state.qualityPreset)
  const qualityMode = useGameStore(state => state.qualityMode)
  const renderScale = useGameStore(state => state.renderScale)
  const shadowQuality = shadowQualityForPreset(qualityPreset)
  const deviceDpr = useDevicePixelRatio()
  const canvasDpr = resolveCanvasDpr(deviceDpr, qualityPreset, renderScale)
  // MSAA is fixed when the renderer is created: it follows the player's ceiling
  // ('auto' → high), never an adaptive step, and applies from the next Canvas mount.
  const msaaSamples = qualityTier(qualityMode === 'auto' ? 'high' : qualityMode).msaaSamples

  const contextOptions = useMemo(
    () => resolveContextOptions({ preserveDrawingBuffer: screenshotMode, antialias: msaaSamples > 0 }),
    [screenshotMode, msaaSamples]
  )

  const shadowConfig = useMemo(
    () => ({ enabled: shadowQuality !== 'off', type: shadowMapTypeForQuality(shadowQuality) }),
    [shadowQuality]
  )

  useEffect(() => {
    let cancelled = false
    void runWebgpuBootProbe().then((outcome) => {
      if (cancelled) return
      setProbe(toWebgpuProbePublic(outcome))
      setProbeOk(outcome.ok)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const glFactory = useMemo(
    () =>
      asGlProp(async (canvas: HTMLCanvasElement) => {
        try {
          return await createGameRenderer(canvas, {
            ...contextOptions,
            preference: 'webgpu',
            shadows: shadowQuality,
            gpuTiming: true,
            tiledLighting,
          })
        } catch (err) {
          const latest = getWebgpuProbe()
          if (latest) setProbe(toWebgpuProbePublic(latest))
          setFactoryFailed(true)
          throw err
        }
      }),
    [contextOptions, shadowQuality, tiledLighting]
  )

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (wireframeDebug) params.set('wireframe', '1')
    else params.delete('wireframe')
    if (physicsDebug) params.set('physicsDebug', '1')
    else params.delete('physicsDebug')
    const next = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${next ? `?${next}` : ''}`)
  }, [wireframeDebug, physicsDebug])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return

      if (e.code === 'KeyG') {
        setWireframeDebug((prev) => !prev)
      }
      if (e.code === 'KeyF') {
        setPhysicsDebug((prev) => !prev)
      }
    }
    // Device loss: the factory already disposed the renderer; unmount the dead Canvas.
    // The first loss re-probes (new adapter + device) and remounts the Canvas in
    // place, keeping the store; only a failed re-probe or a second loss shows the overlay.
    let recoveryTimer: ReturnType<typeof setTimeout> | null = null
    let disposed = false
    const showFatal = () => {
      setRecovering(false)
      setFactoryFailed(true)
      const latest = getWebgpuProbe()
      if (latest) setProbe(toWebgpuProbePublic(latest))
    }
    const handleGpuFatal = () => {
      rendererRef.current = null
      setLiveRenderer(null)
      if (recoveryUsedRef.current) {
        showFatal()
        return
      }
      recoveryUsedRef.current = true
      setRecovering(true)
      console.warn('🖥️ GPU device lost; re-probing once before giving up')
      // A driver reset (TDR) can take a moment before an adapter is offered again.
      recoveryTimer = setTimeout(() => {
        void runWebgpuBootProbe().then((outcome) => {
          if (disposed) return
          if (!outcome.ok) {
            showFatal()
            return
          }
          setProbe(toWebgpuProbePublic(outcome))
          setCanvasEpoch((epoch) => epoch + 1)
          setRecovering(false)
          console.log('🖥️ GPU recovered; Canvas remounted')
        }, showFatal)
      }, DEVICE_LOSS_REPROBE_DELAY_MS)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('gpu-fatal', handleGpuFatal)
    return () => {
      disposed = true
      if (recoveryTimer) clearTimeout(recoveryTimer)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('gpu-fatal', handleGpuFatal)
    }
  }, [])

  useEffect(() => {
    const debug: {
      captureCanvasPng: () => Promise<{ width: number; height: number; format: string; dataUrl: string } | null>
      forceDeviceLost?: (message?: string) => void
      shipTypes?: () => readonly string[]
      spawnShip?: (type: ShipType) => { id: string; name: string }
      shipCount?: () => number
      setOperationMode?: (mode: 'crane' | 'tugboat') => void
      removeShip?: (id: string) => void
      startFestival?: () => void
      installCurrentShipUpgrades?: () => number
      rigAllShips?: () => number
      clearShips?: () => void
      setQualityMode?: (mode: QualityMode) => void
      frameStats?: () => {
        gpu: ReturnType<typeof getGpuTiming>
        frame: ReturnType<typeof getFrameBudgetSnapshot>
        rigLights: number
        dpr: number
        qualityPreset: string
        renderScale: number
      }
    } = {
      /** Poster/thumbnail. Same COPY_SRC readback the screenshot hook uses. */
      captureCanvasPng: () => capturePosterPng(rendererRef.current),
    }
    if (screenshotMode) {
      debug.forceDeviceLost = (message = 'forced by harborglowDebug') =>
        reportWebgpuDeviceLost({ reason: 'unknown', message })
      // Ship-spawn e2e hooks (e2e/ship-spawn.spec.ts).
      debug.shipTypes = () => SHIP_TYPES
      debug.spawnShip = (type) => {
        const ship = ShipSpawner.spawnShip(type)
        return { id: ship.id, name: ship.name ?? '' }
      }
      debug.shipCount = () => useGameStore.getState().ships.length
      debug.setOperationMode = (mode) => useGameStore.getState().setOperationMode(mode)
      debug.removeShip = (id) => useGameStore.getState().removeShip(id)
      debug.startFestival = () => {
        recordHostInput('event.festival.start', null)
      }
      debug.installCurrentShipUpgrades = () => {
        const state = useGameStore.getState()
        const ship = state.ships.find((s) => s.id === state.currentShipId) ?? state.ships[state.ships.length - 1]
        if (!ship) return 0
        for (const point of ship.attachmentPoints) state.installUpgrade(ship.id, point.partName)
        return ship.attachmentPoints.length
      }
      // Light-budget bench hooks (scripts/bench-rig-lights.mjs).
      debug.rigAllShips = () => {
        const state = useGameStore.getState()
        let installed = 0
        for (const ship of state.ships) {
          for (const point of ship.attachmentPoints) {
            state.installUpgrade(ship.id, point.partName)
            installed += 1
          }
        }
        return installed
      }
      debug.clearShips = () => {
        const state = useGameStore.getState()
        for (const ship of [...state.ships]) state.removeShip(ship.id)
      }
      debug.setQualityMode = (mode) => useGameStore.getState().setQualityMode(mode)
      debug.frameStats = () => {
        const state = useGameStore.getState()
        const canvas = (rendererRef.current as { domElement?: HTMLCanvasElement } | null)?.domElement
        return {
          gpu: { ...getGpuTiming() },
          frame: { ...getFrameBudgetSnapshot() },
          rigLights: rigLightCount(),
          dpr: canvas && canvas.clientWidth > 0 ? canvas.width / canvas.clientWidth : 0,
          qualityPreset: state.qualityPreset,
          renderScale: state.renderScale,
        }
      }
    }
    ;(window as unknown as { harborglowDebug?: typeof debug }).harborglowDebug = debug
    return () => {
      delete (window as unknown as { harborglowDebug?: typeof debug }).harborglowDebug
    }
  }, [screenshotMode])

  if (!probeOk || factoryFailed) {
    return <WebGPUFatalOverlay probe={factoryFailed || probe?.ok === false ? probe : null} />
  }
  if (recovering) {
    return <WebGPUFatalOverlay probe={null} recovering />
  }

  return (
    <ErrorBoundary>
      <Canvas
        key={canvasEpoch}
        shadows={shadowConfig}
        camera={{ position: [0, 2.5, 4.5], fov: 60 }}
        dpr={canvasDpr}
        gl={glFactory}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100vw',
          height: '100vh',
          display: 'block',
        }}
        onCreated={(state) => {
          rendererRef.current = state.gl
          setLiveRenderer(state.gl)
          const canvas = (state.gl as { domElement?: HTMLCanvasElement }).domElement
          if (canvas) {
            canvas.dataset.renderer = 'webgpu'
          }
        }}
      >
        <Suspense fallback={<SceneFallback />}>
          <KeyboardControls map={WALKING_CONTROL_MAP}>
            <Physics gravity={[0, -9.81, 0]}>
              <MainScene harborTheme={harborTheme} />
              <RendererDiagnosticsMonitor
                preference="webgpu"
                contextOptions={contextOptions}
              />
              <FrameBudgetMonitor />
              <GpuTimingMonitor />
              {!screenshotMode && <AdaptiveQualityDriver />}
              <WireframeDebug enabled={wireframeDebug} />
            </Physics>
          </KeyboardControls>
        </Suspense>
      </Canvas>

      <HUD onOpenTraining={onOpenTraining} />

      {currentTrainingModule && (
        <TrainingHUD
          moduleId={currentTrainingModule}
          onExit={onCompleteTrainingModule}
          onComplete={onCompleteTrainingModule}
        />
      )}

      <GrabMetricsOverlay />

      <Leva collapsed={true} titleBar={{ title: 'Harbor Controls' }} flat />
    </ErrorBoundary>
  )
}

function SceneFallback() {
  return (
    <mesh>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#00d4aa" wireframe />
    </mesh>
  )
}
