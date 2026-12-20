import { getPortReputationTier } from '../../../systems/economySystem';
import * as styles from '../styles';

// =============================================================================
// ECONOMY METRICS COMPONENT
// =============================================================================

export function EconomyMetrics({ credits, reputation, onOpenShop }: { credits: number; reputation: number; onOpenShop?: () => void }) {
  const repTier = getPortReputationTier(reputation)
  const repColor = repTier.color
  const repProgress = (reputation / 1000) * 100

  return (
    <div style={styles.economyMetricsStyle}>
      <div style={styles.creditDisplayStyle}>
        <span style={styles.currencyIconStyle}>💰</span>
        <span style={styles.creditAmountStyle}>{credits.toLocaleString()}</span>
        <span style={styles.hcLabelStyle}>HC</span>
        {onOpenShop && (
          <button
            type="button"
            onClick={onOpenShop}
            style={styles.shopInlineButtonStyle}
            title="Open Harbor Shop"
          >
            🏗️ Shop
          </button>
        )}
      </div>

      <div style={styles.reputationDisplayStyle}>
        <div style={styles.repHeaderStyle}>
          <span style={{ fontSize: '10px', color: '#888' }}>Port Reputation</span>
          <span style={{ fontSize: '11px', color: repColor, fontWeight: 600 }}>
            {reputation}/1000
          </span>
        </div>
        <div style={styles.repBarContainerStyle}>
          <div
            style={{
              ...styles.repBarFillStyle,
              width: `${repProgress}%`,
              background: `linear-gradient(90deg, ${repColor}80, ${repColor})`
            }}
          />
        </div>
      </div>
    </div>
  )
}
