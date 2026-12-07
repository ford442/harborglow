import { lazy, Suspense, useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import type { ShipType } from '../../store/gameStoreDomainTypes';
import { SHIP_COLORS } from '../DesignSystem';
import { useCompletionGlow } from '../../hooks/useCompletionGlow';
import { CameraPanel, OperatorStatusPanel, type CameraFeedConfig } from './panels';
import * as styles from './styles';
import { useNarrowViewport } from './useNarrowViewport';
import { effectiveDashboardMode } from '../../systems/dashboard/dashboardLayout';

const LightShowDesk = lazy(() => import('./LightShowDesk'))

/** Panel metadata; cameras come from the store (dashboardPresets + dashboardViews). */
const CAMERA_FEEDS: ReadonlyArray<CameraFeedConfig> = [
  { id: 'crane', title: 'CRANE CAB', subtitle: 'PRIMARY POV', icon: '🎮', accentColor: '#00d4aa' },
  { id: 'hook', title: 'HOOK CAM', subtitle: 'SPREADER VIEW', icon: '🏗️', accentColor: '#ff9500' },
  { id: 'drone', title: 'DRONE', subtitle: 'AERIAL OVERVIEW', icon: '🚁', accentColor: '#00bfff' },
  { id: 'underwater', title: 'UNDERWATER', subtitle: 'DEEP CAM', icon: '🌊', accentColor: '#00aaff' },
]

export interface OperatorCabinUIProps {
  onOpenTraining?: () => void
  onOpenShop?: () => void
}

export function OperatorCabinUI({ onOpenTraining, onOpenShop }: OperatorCabinUIProps = {}) {
  const viewMode = useGameStore((state: any) => state.cabinViewMode)
  const setCabinViewMode = useGameStore((state: any) => state.setCabinViewMode)
  const currentShip = useGameStore((state: any) =>
    state.ships.find((s: any) => s.id === state.currentShipId)
  )
  const gameMode = useGameStore((state: any) => state.gameMode)
  const cameraMode = useGameStore((state: any) => state.cameraMode)
  const layout = useGameStore((state) => state.dashboardLayout)
  const dashboardLocked = useGameStore((state) => state.dashboardLocked)
  const setDashboardLocked = useGameStore((state) => state.setDashboardLocked)
  const promotedViewport = useGameStore((state) => state.dashboardPromotion?.viewportId ?? null)
  // Narrow screens draw only the main feed; the stored layout is untouched so
  // it comes back on a wider screen.
  const narrow = useNarrowViewport()
  const mode = effectiveDashboardMode(layout.mode, narrow)
  const visibleCount = styles.visibleDashboardCount(mode, layout.order.length)

  // Leaving the cabin (crane mode off, spectator, unmount) ends any install
  // promotion: its restore timer is cleared and the user's layout comes back.
  useEffect(() => () => useGameStore.getState().endDashboardPromotion(true), [])

  // Toggle view mode with 'C' key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'c' || e.key === 'C') {
        setCabinViewMode(viewMode === 'multiview' ? 'immersive' : 'multiview')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [viewMode, setCabinViewMode])

  const shipColor = currentShip ? SHIP_COLORS[currentShip.type as keyof typeof SHIP_COLORS]?.primary || '#00d4aa' : '#00d4aa'
  const glow = useCompletionGlow()
  const [deskShip, setDeskShip] = useState<ShipType | null>(null)

  return (
    <div style={{ ...styles.cabinContainerStyle, ...(glow || {}) }}>
      {/* Mode Toggle Button */}
      <button
        style={styles.modeToggleStyle}
        onClick={() => setCabinViewMode(viewMode === 'multiview' ? 'immersive' : 'multiview')}
      >
        <span style={{ fontSize: '16px' }}>
          {viewMode === 'multiview' ? '🎮' : '📺'}
        </span>
        <span style={{ fontSize: '11px', fontWeight: 600 }}>
          {viewMode === 'multiview' ? 'IMMERSE' : 'PANELS'}
        </span>
        <kbd style={styles.keyHintStyle}>C</kbd>
      </button>

      <button
        type="button"
        style={{ ...styles.trainingButtonStyle, right: '248px', color: '#00d4aa', borderColor: 'rgba(0,212,170,0.45)', background: 'rgba(0,212,170,0.12)' }}
        onClick={() => setDeskShip((currentShip?.type as ShipType) ?? 'cruise')}
      >
        <span style={{ fontSize: '16px' }}>🎼</span>
        <span style={{ fontSize: '11px', fontWeight: 600 }}>CUE</span>
      </button>

      {deskShip && (
        <Suspense fallback={null}>
          <LightShowDesk shipType={deskShip} onClose={() => setDeskShip(null)} />
        </Suspense>
      )}

      {/* Training Button */}
      {gameMode === 'sandbox' && onOpenTraining && (
        <button
          style={styles.trainingButtonStyle}
          onClick={onOpenTraining}
        >
          <span style={{ fontSize: '16px' }}>🎓</span>
          <span style={{ fontSize: '11px', fontWeight: 600 }}>TRAIN</span>
        </button>
      )}

      {/* Dashboard lock: install promotions are ignored while locked */}
      {viewMode === 'multiview' && (
        <button
          type="button"
          aria-pressed={dashboardLocked}
          title={dashboardLocked ? 'Feeds locked: installs will not take over the main feed' : 'Lock feeds: stop installs from taking over the main feed'}
          style={{ ...styles.trainingButtonStyle, right: '356px', color: dashboardLocked ? '#ffb000' : '#8fb3c9', borderColor: dashboardLocked ? 'rgba(255,176,0,0.5)' : 'rgba(143,179,201,0.35)', background: dashboardLocked ? 'rgba(255,176,0,0.12)' : 'rgba(143,179,201,0.08)' }}
          onClick={() => setDashboardLocked(!dashboardLocked)}
        >
          <span style={{ fontSize: '16px' }}>{dashboardLocked ? '🔒' : '🔓'}</span>
          <span style={{ fontSize: '11px', fontWeight: 600 }}>{dashboardLocked ? 'LOCKED' : 'AUTO'}</span>
        </button>
      )}

      {/* Camera dashboard. Always mounted: a layout or cabin-view switch only
          changes CSS (grid template, panel display/gridArea), never remounts
          the panels or their canvases. */}
      <div style={styles.multiviewGridStyle(mode, visibleCount, viewMode === 'multiview')}>
        {CAMERA_FEEDS.map((feed) => {
          const slot = layout.order.indexOf(feed.id)
          const visible = viewMode === 'multiview' && slot !== -1 && slot < visibleCount
          return (
            <CameraPanel
              key={feed.id}
              config={feed.id === 'crane' ? { ...feed, accentColor: shipColor } : feed}
              slot={visible ? slot : 0}
              visible={visible}
              cameraMode={cameraMode}
              promoted={visible && promotedViewport === feed.id}
              narrow={narrow}
            />
          )
        })}
      </div>

      {/* Operator Status Panel */}
      <OperatorStatusPanel onOpenShop={onOpenShop} />

      {/* Monitor Bezel Overlay Effect */}
      <div style={styles.bezelOverlayStyle}>
        <div style={styles.scanlineStyle} />
      </div>
    </div>
  )
}

