import { useEffect, useState } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { useSampledCraneKinematics } from '../../../systems/crane/craneKinematics';
import { SHIP_COLORS } from '../../DesignSystem';
import { trafficSystem, useDockedShip } from '../../../systems/trafficSystem';
import { moonSystem, MOON_PHASES } from '../../../systems/moonSystem';
import { useSwaySystem } from '../../../systems/swaySystem';
import { useWeatherSystem, WeatherType } from '../../../systems/weatherSystem';
import { useEconomySystem } from '../../../systems/economySystem';
import { recordHostInput } from '../../../systems/sim/hostInput';
import * as styles from '../styles';
import { LightShowEditorLauncher } from './LightShowEditorLauncher';
import { EconomyMetrics } from './EconomyMetrics';
import { HarborSilhouette } from './HarborSilhouette';
import { SpawnCTAButton } from './SpawnCTAButton';
import { MoonPhaseIndicator } from './MoonPhaseIndicator';
import { SwayIndicator } from './SwayIndicator';
import { WeatherIndicator } from './WeatherIndicator';

// =============================================================================
// OPERATOR STATUS PANEL
// =============================================================================

export function OperatorStatusPanel({ onOpenShop }: { onOpenShop?: () => void }) {
  const currentShip = useGameStore((state: any) =>
    state.ships.find((s: any) => s.id === state.currentShipId)
  )
  const { credits, reputation } = useEconomySystem()
  const installedUpgrades = useGameStore((state: any) => state.installedUpgrades)
  const craneState = useSampledCraneKinematics(state => state.spreaderPos)
  const twistlockEngaged = useGameStore((state: any) => state.twistlockEngaged)
  const [moonState, setMoonState] = useState(moonSystem.getState())
  const dockedTrafficShip = useDockedShip()
  const [, setTimeRemaining] = useState(0)
  const [, setDeadlineStatus] = useState<'normal' | 'warning' | 'urgent' | 'critical'>('normal')
  const swayState = useSwaySystem()
  const weather = useWeatherSystem()

  // Subscribe to moon system updates
  useEffect(() => {
    return moonSystem.subscribe(setMoonState)
  }, [])

  // Update deadline countdown
  useEffect(() => {
    if (!dockedTrafficShip) {
      setTimeRemaining(0)
      return
    }

    const updateDeadline = () => {
      const remaining = trafficSystem.getTimeRemaining(dockedTrafficShip.id)
      const status = trafficSystem.getDeadlineStatus(dockedTrafficShip.id)
      setTimeRemaining(remaining)
      setDeadlineStatus(status)
    }

    updateDeadline()
    const interval = setInterval(updateDeadline, 1000) // Update every second

    return () => clearInterval(interval)
  }, [dockedTrafficShip])

  // Get weather icon and warning
  const getWeatherIcon = (type: WeatherType) => {
    const icons: Record<WeatherType, string> = {
      clear: '✨', golden_hour: '🌅', fog: '🌫️', rain: '🌧️', storm: '⛈️'
    }
    return icons[type]
  }

  const getWeatherWarning = (type: WeatherType): string | null => {
    if (type === 'storm') return '⚠️ HIGH WIND - Increased Sway'
    if (type === 'rain') return '🌧️ Rain - Moderate Sway'
    if (type === 'fog') return '🌫️ Fog - Reduced Visibility'
    return null
  }

  const moonConfig = MOON_PHASES[moonState.phase]

  if (!currentShip) {
    return (
      <div style={styles.statusPanelStyle}>
        <HarborSilhouette />
        <SpawnCTAButton onClick={() => { recordHostInput('ship.spawn', { type: 'cruise' }) }} />
        <div style={{ textAlign: 'center', marginBottom: '12px' }}>
          <span style={{ fontSize: '10px', color: '#666', lineHeight: '1.5' }}>
            Select a ship from the harbor menu above, or spawn one here to begin operations.
          </span>
        </div>
        {/* Moon Phase - Always Visible */}
        <MoonPhaseIndicator phase={moonState.phase} config={moonConfig} tideHeight={moonState.tideHeight} />
      </div>
    )
  }

  const shipUpgrades = installedUpgrades.filter((u: any) => u.shipId === currentShip.id)
  const totalUpgrades = dockedTrafficShip?.upgradesRequired || 8
  const progress = Math.round((shipUpgrades.length / totalUpgrades) * 100)
  const shipColor = SHIP_COLORS[currentShip.type as keyof typeof SHIP_COLORS]?.primary || '#00d4aa'

  // Deadline color based on urgency

  return (
    <div style={styles.statusPanelStyle}>
      {/* Economy Metrics */}
      <EconomyMetrics credits={credits} reputation={reputation} onOpenShop={onOpenShop} />

      {/* Ship Info */}
      <div style={styles.statusHeaderStyle}>
        <div style={{ fontSize: '24px', marginRight: '12px', color: shipColor }}>
          {currentShip.type === 'cruise' ? '🚢' :
           currentShip.type === 'container' ? '📦' :
           currentShip.type === 'tanker' ? '🛢️' : '⚓'}
        </div>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: '#fff' }}>
            {currentShip.name || currentShip.type}
          </div>
          <div style={{ fontSize: '10px', color: '#888' }}>
            ID: {currentShip.id.slice(-6)}
          </div>
        </div>
      </div>

      <LightShowEditorLauncher shipId={currentShip.id} shipType={currentShip.type} />

      {/* Progress Bar */}
      <div style={styles.progressContainerStyle}>
        <div style={styles.progressLabelStyle}>
          <span>Upgrade Progress</span>
          <span style={{ color: shipColor }}>{progress}%</span>
        </div>
        <div style={styles.progressTrackStyle}>
          <div
            style={{
              ...styles.progressFillStyle,
              width: `${progress}%`,
              background: shipColor,
              boxShadow: `0 0 10px ${shipColor}60`,
            }}
          />
        </div>
      </div>

      {/* Crane Status */}
      <div style={styles.craneStatusStyle}>
        <div style={styles.statusItemStyle}>
          <span style={{ color: '#888' }}>Height</span>
          <span style={{ color: '#00d4aa', fontFamily: 'monospace' }}>
            {craneState.y.toFixed(1)}m
          </span>
        </div>
        <div style={styles.statusItemStyle}>
          <span style={{ color: '#888' }}>Lock</span>
          <span style={{ color: twistlockEngaged ? '#00ff00' : '#ff4757' }}>
            {twistlockEngaged ? '● LOCKED' : '○ OPEN'}
          </span>
        </div>
      </div>

      {/* Sway & Stability Indicator */}
      <SwayIndicator
        stability={swayState.stability}
        magnitude={swayState.magnitude}
        tension={swayState.tension}
        gustActive={swayState.gustActive}
        gustWarning={swayState.gustWarning}
      />

      {/* Weather & Environmental Status */}
      <WeatherIndicator
        type={weather.type}
        icon={getWeatherIcon(weather.type)}
        windSpeed={weather.windSpeed}
        warning={getWeatherWarning(weather.type)}
      />

      {/* Moon Phase Indicator */}
      <MoonPhaseIndicator phase={moonState.phase} config={moonConfig} tideHeight={moonState.tideHeight} />
    </div>
  )
}
