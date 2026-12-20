import React from 'react';

// =============================================================================
// SWAY INDICATOR COMPONENT
// =============================================================================

interface SwayIndicatorProps {
  stability: number
  magnitude: number
  tension: number
  gustActive?: boolean
  gustWarning?: boolean
}

export function SwayIndicator({ stability, magnitude, tension, gustWarning }: SwayIndicatorProps) {
  // Get color based on stability
  const getStabilityColor = () => {
    if (gustWarning) return '#ff0000'
    if (stability > 0.8) return '#00d4aa'
    if (stability > 0.5) return '#ff9500'
    return '#ff4757'
  }

  // Get label
  const getStabilityLabel = () => {
    if (gustWarning) return 'WIND GUST!'
    if (stability > 0.9) return 'Stable'
    if (stability > 0.7) return 'Moderate'
    if (stability > 0.4) return 'Unstable'
    return 'DANGER'
  }

  return (
    <div style={swayContainerStyle}>
      <div style={swayHeaderStyle}>
        <span style={{ fontSize: '10px', color: '#888' }}>Stability</span>
        <span style={{
          fontSize: '11px',
          fontWeight: 600,
          color: getStabilityColor(),
          fontFamily: 'monospace',
          animation: gustWarning ? 'pulse 0.3s infinite' : 'none'
        }}>
          {Math.round(stability * 100)}% - {getStabilityLabel()}
        </span>
      </div>

      {/* Stability Bar */}
      <div style={stabilityBarContainerStyle}>
        <div style={{
          ...stabilityBarFillStyle,
          width: `${stability * 100}%`,
          background: getStabilityColor(),
          boxShadow: gustWarning ? '0 0 12px #ff0000' : `0 0 8px ${getStabilityColor()}60`,
          animation: gustWarning ? 'pulse 0.3s infinite' : 'none'
        }} />
      </div>

      {/* Gust Warning */}
      {gustWarning && (
        <div style={{
          fontSize: '9px',
          color: '#ff0000',
          marginTop: '4px',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          fontWeight: 600,
          animation: 'pulse 0.3s infinite'
        }}>
          <span>💨</span>
          <span>STRONG GUST - HOLD POSITION!</span>
        </div>
      )}

      {/* Sway Magnitude Warning (only show if no gust) */}
      {!gustWarning && magnitude > 0.5 && (
        <div style={{
          fontSize: '9px',
          color: magnitude > 0.7 ? '#ff4757' : '#ff9500',
          marginTop: '4px',
          display: 'flex',
          alignItems: 'center',
          gap: '4px'
        }}>
          <span>⚠️</span>
          <span>High Sway - Install Speed Reduced</span>
        </div>
      )}

      {/* Tension Indicator */}
      <div style={tensionIndicatorStyle}>
        <span style={{ fontSize: '9px', color: '#888' }}>Cable</span>
        <div style={tensionBarContainerStyle}>
          <div style={{
            ...tensionBarFillStyle,
            width: `${tension * 100}%`,
            background: tension > 0.8 ? '#ff4757' : tension > 0.5 ? '#ff9500' : '#00d4aa'
          }} />
        </div>
      </div>
    </div>
  )
}

const swayContainerStyle: React.CSSProperties = {
  marginTop: '12px',
  padding: '10px',
  background: 'rgba(0,0,0,0.3)',
  borderRadius: '8px',
  border: '1px solid rgba(255,255,255,0.1)'
}

const swayHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: '6px'
}

const stabilityBarContainerStyle: React.CSSProperties = {
  height: '6px',
  background: 'rgba(255,255,255,0.1)',
  borderRadius: '3px',
  overflow: 'hidden'
}

const stabilityBarFillStyle: React.CSSProperties = {
  height: '100%',
  borderRadius: '3px',
  transition: 'width 0.2s ease'
}

const tensionIndicatorStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  marginTop: '8px'
}

const tensionBarContainerStyle: React.CSSProperties = {
  flex: 1,
  height: '3px',
  background: 'rgba(255,255,255,0.1)',
  borderRadius: '2px',
  overflow: 'hidden'
}

const tensionBarFillStyle: React.CSSProperties = {
  height: '100%',
  borderRadius: '2px',
  transition: 'width 0.3s ease'
}
