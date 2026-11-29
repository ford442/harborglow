// =============================================================================
// CAMERA MULTIVIEW CONTROLS - dashboard layout picker
// =============================================================================

import { useState } from 'react'
import { useGameStore } from '../../store/useGameStore'
import type { DashboardLayoutMode, DashboardViewportId } from '../../types/CameraPreset'
import {
  cameraControlsContainerStyle,
  cameraToggleButtonStyle,
  cameraPanelStyle,
  cameraPanelHeaderStyle,
  cameraButtonsStyle,
  cameraButtonStyle,
  cameraButtonIconStyle,
  cameraButtonLabelStyle,
  cameraFeedsStyle,
  cameraFeedPreviewStyle,
  cameraFeedHeaderStyle,
  cameraFeedLabelStyle,
  cameraFeedStatusStyle,
  cameraFeedPlaceholderStyle,
} from './styles'

// Picks the operator-cabin dashboard LAYOUT (how feeds are arranged).
// cabinViewMode decides whether the dashboard is shown at all, so choosing a
// layout here also switches the cabin to 'multiview' — otherwise the click
// would change nothing visible. See docs/systems/DASHBOARD.md.
const LAYOUTS: ReadonlyArray<{ id: DashboardLayoutMode; label: string; icon: string }> = [
  { id: 'focus', label: 'Focus', icon: '📺' },
  { id: 'quad', label: 'Quad', icon: '🎬' },
  { id: 'single', label: 'Single', icon: '🖥️' },
]

const FEEDS: ReadonlyArray<{ id: DashboardViewportId; label: string; icon: string; color: string }> = [
  { id: 'crane', label: 'Crane Cab', icon: '🎮', color: '#00d4aa' },
  { id: 'hook', label: 'Hook Cam', icon: '🏗️', color: '#ff9500' },
  { id: 'drone', label: 'Drone', icon: '🚁', color: '#00bfff' },
  { id: 'underwater', label: 'Underwater', icon: '🌊', color: '#00aaff' },
]

export default function CameraMultiviewControls() {
  const layout = useGameStore(state => state.dashboardLayout)
  const cabinViewMode = useGameStore(state => state.cabinViewMode)
  const [isExpanded, setIsExpanded] = useState(false)

  const selectLayout = (mode: DashboardLayoutMode) => {
    const store = useGameStore.getState()
    store.setDashboardLayout({ mode })
    if (store.cabinViewMode !== 'multiview') store.setCabinViewMode('multiview')
  }

  const showing = cabinViewMode === 'multiview'
  const visible = new Set(layout.mode === 'single' ? layout.order.slice(0, 1) : layout.order)

  return (
    <div style={{
      ...cameraControlsContainerStyle,
      transform: isExpanded ? 'translateX(0)' : 'translateX(calc(100% - 50px))',
    }}>
      <button
        style={cameraToggleButtonStyle}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0)' }}>◀</span>
      </button>

      <div style={cameraPanelStyle}>
        <div style={cameraPanelHeaderStyle}>Dashboard Layout</div>

        <div style={cameraButtonsStyle}>
          {LAYOUTS.map(l => {
            const active = showing && layout.mode === l.id
            return (
              <button
                key={l.id}
                style={{
                  ...cameraButtonStyle,
                  background: active ? 'rgba(0,212,170,0.3)' : 'rgba(255,255,255,0.05)',
                  borderColor: active ? '#00d4aa' : 'rgba(255,255,255,0.1)',
                }}
                onClick={() => selectLayout(l.id)}
              >
                <span style={cameraButtonIconStyle}>{l.icon}</span>
                <span style={cameraButtonLabelStyle}>{l.label}</span>
              </button>
            )
          })}
        </div>

        <div style={cameraFeedsStyle}>
          {FEEDS.map(f => (
            <CameraFeedPreview
              key={f.id}
              label={f.label}
              icon={f.icon}
              color={f.color}
              active={showing && visible.has(f.id)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function CameraFeedPreview({ 
  label, 
  icon, 
  color, 
  active 
}: { 
  label: string; 
  icon: string; 
  color: string;
  active?: boolean;
}) {
  return (
    <div style={{
      ...cameraFeedPreviewStyle,
      borderColor: active ? color : 'rgba(255,255,255,0.1)',
      boxShadow: active ? `0 0 10px ${color}40` : 'none',
    }}>
      <div style={{
        ...cameraFeedHeaderStyle,
        background: active ? `${color}20` : 'transparent',
      }}>
        <span style={{ fontSize: '12px' }}>{icon}</span>
        <span style={cameraFeedLabelStyle}>{label}</span>
        <span style={{
          ...cameraFeedStatusStyle,
          background: active ? '#00ff00' : '#333',
          boxShadow: active ? '0 0 6px #00ff00' : 'none',
        }} />
      </div>
      <div style={{
        ...cameraFeedPlaceholderStyle,
        background: `linear-gradient(135deg, ${color}10, transparent)`,
      }}>
        {icon}
      </div>
    </div>
  )
}
