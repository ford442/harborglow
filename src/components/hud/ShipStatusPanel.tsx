// =============================================================================
// SHIP STATUS PANEL - Ship info, upgrade progress, categories
// =============================================================================

import { useMemo } from 'react'
import { useGameStore, Ship, selectUpgradeProgress } from '../../store/useGameStore'
import { SHIP_COLORS } from '../DesignSystem'
import { SHIPS } from '../../ships/registry'
import { ProgressRing } from '../InteractiveFeedback'
import {
  shipStatusPanelStyle,
  shipStatusHeaderStyle,
  shipStatusIconStyle,
  shipStatusTitleStyle,
  shipStatusNameStyle,
  upgradeProgressContainerStyle,
  upgradeProgressHeaderStyle,
  upgradeProgressLabelStyle,
  upgradeProgressValueStyle,
  upgradeCategoriesContainerStyle,
  upgradeCategoryStyle,
  categoryIconStyle,
  categoryBarContainerStyle,
  categoryBarStyle,
  categoryLabelStyle,
  categoryCountStyle,
} from './styles'

interface ShipStatusPanelProps {
  ship: Ship
}

export default function ShipStatusPanel({ ship }: ShipStatusPanelProps) {
  const installedUpgrades = useGameStore(state => state.installedUpgrades)
  const shipColor = SHIP_COLORS[ship.type].primary
  
  const progress = useMemo(() => {
    const state = useGameStore.getState()
    return selectUpgradeProgress(state, ship.id)
  }, [installedUpgrades, ship.id])
  
  const categories = useMemo(() => {
    const cats = SHIPS[ship.type]?.display.statusCategories ?? []
    return cats.map(cat => ({
      ...cat,
      installed: cat.parts.filter(part => 
        installedUpgrades.some(u => u.shipId === ship.id && u.partName === part)
      ).length,
      total: cat.parts.length,
    }))
  }, [ship.type, ship.id, installedUpgrades])
  
  return (
    <div style={shipStatusPanelStyle}>
      <div style={shipStatusHeaderStyle}>
        <div style={{
          ...shipStatusIconStyle,
          background: `${shipColor}20`,
        }}>
          <ProgressRing 
            progress={progress} 
            size="md" 
            color={shipColor}
          />
        </div>
        <div>
          <div style={shipStatusTitleStyle}>Ship Status</div>
          <div style={{ ...shipStatusNameStyle, color: shipColor }}>
            {ship.name || ship.type}
          </div>
        </div>
      </div>
      
      <div style={upgradeProgressContainerStyle}>
        <div style={upgradeProgressHeaderStyle}>
          <span style={upgradeProgressLabelStyle}>Upgrade Progress</span>
          <span style={upgradeProgressValueStyle}>{progress.toFixed(0)}%</span>
        </div>
      </div>
      
      <div style={upgradeCategoriesContainerStyle}>
        {categories.map(cat => (
          <div key={cat.name} style={upgradeCategoryStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
              <span style={categoryIconStyle}>{cat.icon}</span>
              <div style={categoryBarContainerStyle}>
                <div 
                  style={{
                    ...categoryBarStyle,
                    width: `${(cat.installed / Math.max(1, cat.total)) * 100}%`,
                    background: shipColor,
                  }}
                />
              </div>
            </div>
            <span style={categoryLabelStyle}>{cat.name}</span>
            <span style={categoryCountStyle}>{cat.installed}/{cat.total}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
