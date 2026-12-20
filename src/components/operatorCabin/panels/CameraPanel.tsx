import { useCallback, useRef, useEffect, useState } from 'react';
import { CameraMode, useGameStore } from '../../../store/useGameStore';
import type { DashboardViewportId } from '../../../types/CameraPreset';
import { getCraneKinematics } from '../../../systems/crane/craneKinematics';
import { getAudioAnalysisData } from '../../../systems/audioVisualSync';
import { getCameraPresetById } from '../../../systems/cameraPresets';
import { resolveDashboardView, type DashboardSceneSnapshot, type FeedCamera } from '../../../systems/dashboard/dashboardTargets';
import { stepFeedCamera } from '../../../systems/dashboard/dashboardSmoothing';
import { subscribeFeedFrame } from '../feedTicker';
import { drawScanlines, type FeedFrame } from '../canvasDrawers';
import { drawFeedFrame } from '../feedRenderer';
import { loadPipFeed } from '../pipLoader';
import { decideFeedRenderer, hasWebgpuSurface, isDash3dFlagEnabled, type PipFeedHandle } from '../../../systems/dashboard/dashboardFeed3d';
import * as styles from '../styles';

/** Static panel metadata. Camera data comes from the store (dashboardPresets + dashboardViews). */
export interface CameraFeedConfig {
  id: DashboardViewportId
  title: string
  subtitle: string
  icon: string
  accentColor: string
}

export interface CameraPanelProps {
  config: CameraFeedConfig
  /** Grid slot (0 = main). Ignored while hidden. */
  slot: number
  /** False keeps the panel mounted but hidden; its feed skips drawing. */
  visible: boolean
  cameraMode?: CameraMode
  /** Shown as an AUTO badge while an install promotion holds this panel. */
  promoted?: boolean
  /** Narrow viewport: the 3D feed is not used (2D drawer only). */
  narrow?: boolean
}

const panelIdToCameraMode: Record<DashboardViewportId, CameraMode> = {
  crane: 'crane-cockpit',
  hook: 'crane-shoulder',
  drone: 'ship-aerial',
  underwater: 'ship-water',
}

let installedCacheSource: unknown = null
let installedCache: ReadonlySet<string> = new Set()
function installedSet(upgrades: ReadonlyArray<{ shipId: string; partName: string }>): ReadonlySet<string> {
  if (upgrades !== installedCacheSource) {
    installedCacheSource = upgrades
    installedCache = new Set(upgrades.map((u) => `${u.shipId}:${u.partName}`))
  }
  return installedCache
}

/** Read-only snapshot for the resolvers. Called per frame; never writes the store. */
function buildDashboardSnapshot(nowSeconds: number): DashboardSceneSnapshot {
  const state = useGameStore.getState()
  return {
    spreaderPos: getCraneKinematics().spreaderPos,
    craneHeight: state.craneHeight,
    craneRotation: state.craneRotation,
    ships: state.ships,
    currentShipId: state.currentShipId,
    timeSeconds: nowSeconds,
  }
}

export function CameraPanel({ config, slot, visible, cameraMode, promoted, narrow }: CameraPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hovered, setHovered] = useState(false)
  const [flashOpacity, setFlashOpacity] = useState(0)
  const visibleRef = useRef(visible)
  visibleRef.current = visible
  // The crane feed's accent follows the current ship; read it per frame so a
  // ship change does not resubscribe the feed (and reset its smoother).
  const accentRef = useRef(config.accentColor)
  accentRef.current = config.accentColor
  // Stage 2 spike: the live 3D feed (lazy chunk) for the hook panel behind `?dash3d=1`.
  // The handle is null until it has loaded, and again for good after any failure,
  // so the 2D drawer is always what shows unless a 3D frame is actually ready.
  const pipRef = useRef<PipFeedHandle | null>(null)
  const pipFailedRef = useRef(false)
  // Which renderer drew the last frame, and why a 3D feed gave up. Mirrored onto
  // the panel element (production builds drop console output, so a silent
  // fallback would otherwise be invisible). Written only on change, no re-render.
  const panelRef = useRef<HTMLDivElement>(null)
  const markFeed = useCallback((key: 'feedRenderer' | 'feedError', value: string) => {
    const el = panelRef.current
    if (el && el.dataset[key] !== value) el.dataset[key] = value
  }, [])
  // The live 3D picture lives on its own WebGPU canvas *under* the 2D canvas (which
  // then only carries the HUD). It is hidden until a 3D frame has actually been
  // presented, so a slow/failed load never shows a black box.
  const pipCanvasRef = useRef<HTMLCanvasElement>(null)
  const showPipCanvas = useCallback((show: boolean) => {
    const el = pipCanvasRef.current
    const next = show ? 'visible' : 'hidden'
    if (el && el.style.visibility !== next) el.style.visibility = next
  }, [])
  const lowQuality = useGameStore((s) => s.qualityPreset === 'low')
  const wants3d = decideFeedRenderer({
    flag: isDash3dFlagEnabled(typeof window !== 'undefined' ? window.location?.search : ''),
    viewportId: config.id,
    narrow: !!narrow,
    lowQuality,
    webgpu: hasWebgpuSurface(),
    failed: false,
  }).use3d

  const isMain = slot === 0
  const mappedMode = panelIdToCameraMode[config.id]
  const isActive = cameraMode === mappedMode

  const handleClick = () => {
    if (mappedMode) {
      useGameStore.getState().setCameraMode(mappedMode)
      setFlashOpacity(0.2)
      setTimeout(() => setFlashOpacity(0), 200)
    }
  }

  // Load / release the 3D feed. Narrow viewports release it; a failure is final until remount.
  useEffect(() => {
    if (!wants3d || pipFailedRef.current) return
    const pipCanvas = pipCanvasRef.current
    if (!pipCanvas) return
    let cancelled = false
    let handle: PipFeedHandle | null = null
    loadPipFeed(pipCanvas).then(
      (h) => {
        if (cancelled) { h.dispose(); return }
        handle = h
        pipRef.current = h
      },
      (err) => {
        pipFailedRef.current = true
        markFeed('feedError', `load: ${err instanceof Error ? err.message : String(err)}`)
        console.warn('🎥 dash3d: could not start the 3D hook feed, using the 2D feed', err)
      },
    )
    return () => {
      cancelled = true
      if (handle && pipRef.current === handle) pipRef.current = null
      handle?.dispose()
      showPipCanvas(false)
    }
  }, [wants3d, config.id, markFeed, showPipCanvas])

  // One subscription per mounted panel to the shared feed ticker. Data is read
  // per frame from the stores (no React re-render, no store writes); the
  // smoothed camera lives in this closure, not in Zustand.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext?.('2d')
    if (!canvas || !ctx) return

    let camera: FeedCamera | null = null
    const viewportId = config.id
    // The 3D feed failed (or threw): drop it for good; this same frame already fell back to 2D.
    const onPipError = (err: Error) => {
      if (pipFailedRef.current) return
      pipFailedRef.current = true
      markFeed('feedError', `render: ${err.message}`)
      console.warn('🎥 dash3d: 3D hook feed failed, using the 2D feed', err)
      const h = pipRef.current
      pipRef.current = null
      h?.dispose()
      showPipCanvas(false)
    }

    return subscribeFeedFrame((dt, nowSeconds) => {
      if (!visibleRef.current) {
        // Snap on re-show instead of sweeping from a stale pose.
        camera = null
        pipRef.current?.setActive(false)
        return
      }
      pipRef.current?.setActive(true)
      const state = useGameStore.getState()
      const snapshot = buildDashboardSnapshot(nowSeconds)
      const entry = state.dashboardViews[viewportId]
      const view = resolveDashboardView(getCameraPresetById(state.dashboardPresets[viewportId]), entry, snapshot)
      // Follow off holds the last pose (the scene in the feed stays live). A
      // promoted feed always follows so the install close-up is visible.
      const follow = state.dashboardFollow[viewportId] !== false || state.dashboardPromotion?.viewportId === viewportId
      if (follow || camera === null) camera = stepFeedCamera(camera, view, dt, entry.smoothing)

      const frame: FeedFrame = {
        camera,
        view,
        snapshot,
        installed: installedSet(state.installedUpgrades),
        twistlockEngaged: state.twistlockEngaged,
        audio: getAudioAnalysisData(),
        accentColor: accentRef.current,
      }
      const width = canvas.width
      const height = canvas.height
      ctx.fillStyle = '#0a1628'
      ctx.fillRect(0, 0, width, height)
      const path = drawFeedFrame(ctx, viewportId, width, height, frame, nowSeconds, pipRef.current, onPipError)
      showPipCanvas(path === 'pip')
      markFeed('feedRenderer', path)
      drawScanlines(ctx, width, height)
    })
  }, [config.id, markFeed, showPipCanvas])

  return (
    <div
      ref={panelRef}
      data-dashboard-panel={config.id}
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        ...styles.panelStyle,
        display: visible ? 'flex' : 'none',
        gridArea: `s${slot}`,
        borderColor: isActive ? '#00d4aa' : `${config.accentColor}40`,
        borderWidth: isActive ? '2px' : '1px',
        boxShadow: isActive
          ? `inset 0 0 30px #00d4aa20, 0 0 20px #00d4aa40, 0 4px 20px rgba(0,0,0,0.5)`
          : hovered
          ? `inset 0 0 30px ${config.accentColor}25, 0 0 16px ${config.accentColor}40, 0 4px 20px rgba(0,0,0,0.5)`
          : `inset 0 0 30px ${config.accentColor}15, 0 4px 20px rgba(0,0,0,0.5)`,
        cursor: 'pointer',
        transform: hovered ? 'scale(1.02)' : 'scale(1)',
        transition: 'all 0.2s ease',
        zIndex: hovered ? 10 : 1,
      }}
    >
      {/* Monitor Bezel */}
      <div style={styles.bezelStyle}>
        {/* Header */}
        <div
          style={{
            ...styles.panelHeaderStyle,
            background: `linear-gradient(90deg, ${config.accentColor}25, transparent)`,
            borderBottom: `1px solid ${config.accentColor}30`,
          }}
        >
          <span style={{ fontSize: isMain ? '16px' : '14px' }}>{config.icon}</span>
          <div style={{ flex: 1 }}>
            <div style={{
              fontSize: isMain ? '12px' : '10px',
              fontWeight: 700,
              color: '#fff',
              letterSpacing: '1px'
            }}>
              {config.title}
            </div>
            <div style={{
              fontSize: isMain ? '10px' : '8px',
              color: config.accentColor,
              letterSpacing: '0.5px'
            }}>
              {config.subtitle}
            </div>
          </div>
          {promoted && (
            <span style={{ fontSize: '9px', fontWeight: 700, color: '#0a1628', background: '#ffb000', borderRadius: '3px', padding: '1px 5px', letterSpacing: '0.5px' }}>
              AUTO · INSTALL
            </span>
          )}
          <div style={styles.recIndicatorStyle} />
        </div>

        {/* Camera Feed Canvas */}
        <div style={styles.feedContainerStyle}>
          {wants3d && (
            <canvas
              ref={pipCanvasRef}
              data-dashboard-pip={config.id}
              width={320}
              height={240}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                visibility: 'hidden',
                filter: 'contrast(1.1) saturate(0.9)',
                pointerEvents: 'none',
              }}
            />
          )}
          <canvas
            ref={canvasRef}
            width={320}
            height={240}
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'contrast(1.1) saturate(0.9)',
            }}
          />

          {/* Crosshair overlay for hook cam */}
          {config.id === 'hook' && (
            <div style={styles.crosshairStyle}>
              <div style={styles.crosshairHStyle} />
              <div style={styles.crosshairVStyle} />
              <div style={styles.targetCircleStyle} />
            </div>
          )}
        </div>

        {/* Corner Accents */}
        <div style={{ ...styles.cornerAccentStyle, top: 0, left: 0, background: config.accentColor }} />
        <div style={{ ...styles.cornerAccentVStyle, top: 0, left: 0, background: config.accentColor }} />
        <div style={{ ...styles.cornerAccentStyle, bottom: 0, right: 0, background: config.accentColor }} />
        <div style={{ ...styles.cornerAccentVStyle, bottom: 0, right: 0, background: config.accentColor }} />
      </div>

      {/* Click flash overlay */}
      <div style={{
        position: 'absolute',
        inset: 0,
        background: `rgba(255,255,255,${flashOpacity})`,
        pointerEvents: 'none',
        transition: 'opacity 0.2s ease',
        zIndex: 20,
        borderRadius: '12px',
      }} />
    </div>
  )
}
