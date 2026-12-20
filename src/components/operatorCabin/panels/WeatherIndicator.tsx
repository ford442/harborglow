import React from 'react';
import { WeatherType } from '../../../systems/weatherSystem';

// =============================================================================
// WEATHER INDICATOR COMPONENT
// =============================================================================

interface WeatherIndicatorProps {
  type: WeatherType
  icon: string
  windSpeed: number
  warning: string | null
}

export function WeatherIndicator({ type, icon, windSpeed, warning }: WeatherIndicatorProps) {
  return (
    <div style={weatherContainerStyle}>
      <div style={weatherHeaderStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '18px' }}>{icon}</span>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#fff' }}>
              {type.replace('_', ' ').toUpperCase()}
            </div>
            <div style={{ fontSize: '9px', color: '#888' }}>
              Wind: {Math.round(windSpeed)} m/s
            </div>
          </div>
        </div>
      </div>

      {warning && (
        <div style={weatherWarningStyle}>
          <span>{warning}</span>
        </div>
      )}
    </div>
  )
}

const weatherContainerStyle: React.CSSProperties = {
  marginTop: '12px',
  padding: '10px',
  background: 'rgba(0,0,0,0.3)',
  borderRadius: '8px',
  border: '1px solid rgba(255,255,255,0.1)'
}

const weatherHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center'
}

const weatherWarningStyle: React.CSSProperties = {
  marginTop: '8px',
  padding: '6px 8px',
  background: 'rgba(255,71,87,0.2)',
  borderRadius: '4px',
  fontSize: '9px',
  color: '#ff4757',
  border: '1px solid rgba(255,71,87,0.4)',
  fontWeight: 600
}
