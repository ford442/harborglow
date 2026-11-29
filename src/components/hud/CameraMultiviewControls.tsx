// =============================================================================
// CAMERA MULTIVIEW CONTROLS - dashboard layout picker
// =============================================================================

import { useState } from 'react'
import { useGameStore } from '../../store/useGameStore'
import { isCameraPresetId, type CameraPresetId, type DashboardLayoutMode, type DashboardViewportId } from '../../types/CameraPreset'
import { CAMERA_PRESETS } from '../../systems/cameraPresets'
import { useNarrowViewport } from '../operatorCabin/useNarrowViewport'
import { dashboardLayoutCapacity, effectiveDashboardMode } from '../../systems/dashboard/dashboardLayout'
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
} from './styles'

// Picks the operator-cabin dashboard LAYOUT (how feeds are arranged).
// cabinViewMode decides whether the dashboard is shown at all, so choosing a
// layout here also switches the cabin to 'multiview' — otherwise the click
// would change nothing visible. See docs/systems/DASHBOARD.md.
const LAYOUTS: ReadonlyArray<{ id: DashboardLayoutMode; label: string; icon: string }> = [
  { id: 'single', label: 'Single', icon: '🖥️' },
  { id: '2up', label: '2-Up', icon: '◫' },
  { id: 'quad', label: 'Quad', icon: '🎬' },
  { id: 'focus', label: 'Main+Side', icon: '📺' },
]

const FEEDS: ReadonlyArray<{ id: DashboardViewportId; label: string; icon: string; color: string }> = [
  { id: 'crane', label: 'Crane Cab', icon: '🎮', color: '#00d4aa' },
  { id: 'hook', label: 'Hook Cam', icon: '🏗️', color: '#ff9500' },
  { id: 'drone', label: 'Drone', icon: '🚁', color: '#00bfff' },
  { id: 'underwater', label: 'Underwater', icon: '🌊', color: '#00aaff' },
]

/** Harbor presets a crane-mode feed can use (tug presets belong to the tug dashboard). */
const TARGET_PRESETS = CAMERA_PRESETS.filter(p => p.mode !== 'tug-relative')

export default function CameraMultiviewControls() {
  const layout = useGameStore(state => state.dashboardLayout)
  const cabinViewMode = useGameStore(state => state.cabinViewMode)
  const narrow = useNarrowViewport()
  const [isExpanded, setIsExpanded] = useState(false)

  const selectLayout = (mode: DashboardLayoutMode) => {
    const store = useGameStore.getState()
    store.setDashboardLayout({ mode })
    if (store.cabinViewMode !== 'multiview') store.setCabinViewMode('multiview')
  }

  const showing = cabinViewMode === 'multiview'
  const capacity = dashboardLayoutCapacity(effectiveDashboardMode(layout.mode, narrow))
  const visible = new Set(layout.order.slice(0, capacity))

  return (
    <div
      data-testid="camera-multiview-controls"
      style={{
        ...cameraControlsContainerStyle,
        transform: isExpanded ? 'translateX(0)' : 'translateX(calc(100% - 50px))',
      }}
    >
      <button
        type="button"
        aria-label={isExpanded ? 'Hide dashboard controls' : 'Show dashboard controls'}
        style={cameraToggleButtonStyle}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0)' }}>◀</span>
      </button>

      <div style={cameraPanelStyle}>
        <div style={cameraPanelHeaderStyle}>Dashboard Layout</div>
        {narrow && (
          <div data-testid="dashboard-narrow-note" style={{ fontSize: '10px', color: '#ffb000', marginBottom: '6px' }}>
            Narrow screen: showing the main feed only
          </div>
        )}

        <div style={cameraButtonsStyle}>
          {LAYOUTS.map(l => {
            const active = showing && layout.mode === l.id
            return (
              <button
                key={l.id}
                type="button"
                data-layout={l.id}
                aria-pressed={active}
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
            <CameraFeedRow
              key={f.id}
              id={f.id}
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

function CameraFeedRow({
  id,
  label,
  icon,
  color,
  active,
}: {
  id: DashboardViewportId
  label: string
  icon: string
  color: string
  active: boolean
}) {
  const presetId = useGameStore(state => state.dashboardPresets[id])
  const follow = useGameStore(state => state.dashboardFollow[id])

  const onTarget = (value: string) => {
    if (isCameraPresetId(value)) useGameStore.getState().setDashboardPreset(id, value as CameraPresetId)
  }

  return (
    <div
      data-feed={id}
      style={{
        ...cameraFeedPreviewStyle,
        borderColor: active ? color : 'rgba(255,255,255,0.1)',
        boxShadow: active ? `0 0 10px ${color}40` : 'none',
      }}
    >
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
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '6px' }}>
        <select
          aria-label={`${label} target`}
          data-feed-target={id}
          value={presetId}
          onChange={e => onTarget(e.target.value)}
          style={{ flex: 1, minWidth: 0, fontSize: '10px', background: 'rgba(0,0,0,0.5)', color: '#e0f0ff', border: `1px solid ${color}60`, borderRadius: '4px', padding: '2px' }}
        >
          {TARGET_PRESETS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <button
          type="button"
          data-feed-follow={id}
          aria-pressed={follow}
          title={follow ? 'Following target: click to hold this view' : 'View held: click to follow the target'}
          onClick={() => useGameStore.getState().setDashboardFollow(id, !follow)}
          style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer', border: `1px solid ${follow ? color : 'rgba(255,255,255,0.2)'}`, background: follow ? `${color}30` : 'transparent', color: follow ? '#fff' : '#8fb3c9' }}
        >
          {follow ? 'FOLLOW' : 'HOLD'}
        </button>
      </div>
    </div>
  )
}
