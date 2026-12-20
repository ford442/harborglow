// =============================================================================
// SETTINGS MODAL
// =============================================================================

import { useState } from 'react'
import Modal from './Modal'
import { useGameStore } from '../../store/useGameStore'
import type { QualityMode } from '../../store/gameStoreDomainTypes'
import {
    settingsContainerStyle,
    settingGroupStyle,
    settingGroupTitleStyle,
    sliderContainerStyle,
    sliderLabelStyle,
    sliderValueStyle,
    sliderStyle,
    qualityButtonsStyle,
    qualityButtonStyle,
    checkboxLabelStyle,
    checkboxStyle,
    settingsNoteStyle,
} from './modalStyles'

interface SettingsModalProps {
    onClose: () => void
}

export default function SettingsModal({ onClose }: SettingsModalProps) {
    const [volume, setVolume] = useState(80)
    const quality = useGameStore((s) => s.qualityMode)
    const setQuality = useGameStore((s) => s.setQualityMode)
    const [bloom, setBloom] = useState(true)
    
    return (
        <Modal title="Settings" icon="⚙️" onClose={onClose}>
            <div style={settingsContainerStyle}>
                <div style={settingGroupStyle}>
                    <h3 style={settingGroupTitleStyle}>🔊 Audio</h3>
                    <div style={sliderContainerStyle}>
                        <label style={sliderLabelStyle}>
                            Master Volume
                            <span style={sliderValueStyle}>{volume}%</span>
                        </label>
                        <input
                            type="range"
                            min="0"
                            max="100"
                            value={volume}
                            onChange={(e) => setVolume(Number(e.target.value))}
                            style={sliderStyle}
                        />
                    </div>
                </div>
                
                <div style={settingGroupStyle}>
                    <h3 style={settingGroupTitleStyle}>🎨 Graphics</h3>
                    <div style={qualityButtonsStyle}>
                        {(['auto', 'low', 'medium', 'high'] as const satisfies readonly QualityMode[]).map(q => (
                            <button
                                key={q}
                                style={{
                                    ...qualityButtonStyle,
                                    background: quality === q ? '#00d4aa' : 'rgba(255,255,255,0.1)',
                                    color: quality === q ? '#000' : '#fff',
                                }}
                                onClick={() => setQuality(q)}
                                title={q === 'auto' ? 'Adapts resolution, then effects, to hold 60 fps' : undefined}
                            >
                                {q.charAt(0).toUpperCase() + q.slice(1)}
                            </button>
                        ))}
                    </div>
                    <p style={settingsNoteStyle}>
                        {quality === 'auto'
                            ? 'Auto lowers resolution first, then effects, to hold 60 fps.'
                            : 'Fixed preset: quality never changes on its own.'}
                    </p>
                    <label style={checkboxLabelStyle}>
                        <input
                            type="checkbox"
                            checked={bloom}
                            onChange={(e) => setBloom(e.target.checked)}
                            style={checkboxStyle}
                        />
                        <span>Bloom Effect</span>
                    </label>
                </div>
                
                <p style={settingsNoteStyle}>
                    💡 Settings are automatically saved to your browser.
                </p>
            </div>
        </Modal>
    )
}
