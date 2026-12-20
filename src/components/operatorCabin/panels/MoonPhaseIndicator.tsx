import React from 'react';
import { MoonPhaseName } from '../../../systems/moonSystem';

// =============================================================================
// MOON PHASE INDICATOR COMPONENT
// =============================================================================

interface MoonPhaseIndicatorProps {
  phase: MoonPhaseName
  config: { name: string; icon: string }
  tideHeight: number
}

export function MoonPhaseIndicator({ phase, config, tideHeight }: MoonPhaseIndicatorProps) {
  // Get tide description
  const getTideDesc = (height: number) => {
    if (height > 0.5) return 'Spring High'
    if (height > 0.2) return 'High'
    if (height > -0.2) return 'Mid'
    if (height > -0.5) return 'Low'
    return 'Spring Low'
  }

  return (
    <div style={moonPhaseContainerStyle}>
      <div style={moonPhaseHeaderStyle}>
        <span style={moonIconStyle}>{config.icon}</span>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: '#fff' }}>
            {config.name}
          </div>
          <div style={{ fontSize: '9px', color: '#888' }}>
            {getTideDesc(tideHeight)} Tide
          </div>
        </div>
      </div>

      {/* Tide Indicator Bar */}
      <div style={tideBarContainerStyle}>
        <div style={{
          ...tideBarFillStyle,
          width: `${((tideHeight + 1) / 2) * 100}%`,
          background: tideHeight > 0 ? '#00d4aa' : '#ff9500'
        }} />
      </div>

      {/* Effect indicators */}
      <div style={moonEffectsStyle}>
        {phase === 'new_moon' && <span style={effectBadgeStyle('#00d4aa')}>✨ Bio+</span>}
        {phase === 'full_moon' && <span style={effectBadgeStyle('#ff9500')}>🐋 Wildlife+</span>}
        {(phase === 'first_quarter' || phase === 'last_quarter') && <span style={effectBadgeStyle('#888')}>🌊 Neap</span>}
      </div>
    </div>
  )
}

const moonPhaseContainerStyle: React.CSSProperties = {
  marginTop: '12px',
  padding: '10px',
  background: 'rgba(0,0,0,0.3)',
  borderRadius: '8px',
  border: '1px solid rgba(255,255,255,0.1)'
}

const moonPhaseHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  marginBottom: '8px'
}

const moonIconStyle: React.CSSProperties = {
  fontSize: '20px'
}

const tideBarContainerStyle: React.CSSProperties = {
  height: '4px',
  background: 'rgba(255,255,255,0.1)',
  borderRadius: '2px',
  overflow: 'hidden',
  marginBottom: '8px'
}

const tideBarFillStyle: React.CSSProperties = {
  height: '100%',
  borderRadius: '2px',
  transition: 'width 0.5s ease'
}

const moonEffectsStyle: React.CSSProperties = {
  display: 'flex',
  gap: '6px',
  flexWrap: 'wrap'
}

const effectBadgeStyle = (color: string): React.CSSProperties => ({
  fontSize: '9px',
  padding: '2px 6px',
  background: `${color}20`,
  borderRadius: '4px',
  color,
  border: `1px solid ${color}40`
})
