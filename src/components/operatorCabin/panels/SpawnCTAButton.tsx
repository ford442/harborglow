import { useState } from 'react';

// =============================================================================
// SPAWN CTA BUTTON
// =============================================================================

export function SpawnCTAButton({ onClick }: { onClick: () => void }) {
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false) }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        width: '100%',
        padding: '14px 16px',
        background: 'linear-gradient(135deg, #00bcd4 0%, #0066ff 100%)',
        border: 'none',
        borderRadius: '8px',
        color: '#fff',
        fontSize: '13px',
        fontWeight: 700,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        cursor: 'pointer',
        pointerEvents: 'auto',
        transition: 'all 0.2s ease',
        boxShadow: hovered
          ? '0 0 24px rgba(0, 188, 212, 0.5), 0 4px 16px rgba(0, 102, 255, 0.4)'
          : '0 0 12px rgba(0, 188, 212, 0.3), 0 2px 8px rgba(0, 0, 0, 0.3)',
        transform: pressed ? 'scale(0.97)' : hovered ? 'scale(1.03)' : 'scale(1)',
        textShadow: '0 1px 2px rgba(0,0,0,0.3)',
        marginBottom: '10px',
      }}
    >
      ⚓ Spawn Your First Vessel
    </button>
  )
}
