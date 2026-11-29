// =============================================================================
// CAMERA PRESETS — pure preset data (no three / R3F imports).
//
// Re-exported by cameraSystem.ts. UI code (the operator-cabin dashboard)
// imports from here directly so it does not drag cameraSystem's three/R3F
// graph into the GameShell chunk.
// =============================================================================

import type {
  CameraPreset,
  CameraPresetId,
  DashboardPresets,
  TugboatDashboardPresets,
  TugboatViewportId,
} from '../types/CameraPreset'

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'orbit-overview',
    label: 'Orbit Overview',
    position: [30, 20, 30],
    target: [0, 0, 0],
    fov: 50,
    mode: 'ship-relative'
  },
  {
    id: 'gantry-top-down',
    label: 'Gantry Top-Down',
    position: [0, 28, 0],
    target: [0, -12, 0],
    fov: 46,
    mode: 'crane-relative'
  },
  {
    id: 'cable-tip-follow',
    label: 'Cable Tip Follow',
    position: [0, 4, 0],
    target: [0, -10, 0],
    fov: 68,
    mode: 'spreader-relative'
  },
  {
    id: 'dock-level',
    label: 'Dock Level',
    position: [20, 5, 25],
    target: [0, 6, 0],
    fov: 58,
    mode: 'ship-relative'
  },
  {
    id: 'drone-chase',
    label: 'Drone Chase',
    position: [0, 16, 0],
    target: [0, 5, 0],
    fov: 52,
    mode: 'drone-orbit'
  },
  {
    id: 'ship-interior',
    label: 'Ship Interior',
    position: [0, 8, 0],
    target: [18, 8, 0],
    fov: 72,
    mode: 'ship-relative'
  },
  {
    id: 'tug-helm',
    label: 'Tug Helm',
    position: [0, 2.15, 0.25],
    target: [0, 1.5, 5],
    fov: 75,
    mode: 'tug-relative'
  },
  {
    id: 'tug-deck',
    label: 'Tug Deck',
    position: [0, 3.5, -3],
    target: [0, 2, 5],
    fov: 80,
    mode: 'tug-relative'
  },
  {
    id: 'tug-chase',
    label: 'Tug Chase',
    position: [0, 6, -12],
    target: [0, 2, 0],
    fov: 55,
    mode: 'tug-relative'
  },
  {
    id: 'tug-prop',
    label: 'Tug Prop Wash',
    position: [0, 1.5, -5],
    target: [0, 0, -8],
    fov: 90,
    mode: 'tug-relative'
  },
  {
    id: 'tug-towline',
    label: 'Tug Towline',
    position: [0, 4, -8],
    target: [0, 2, -20],
    fov: 60,
    mode: 'tug-relative'
  }
]

const CAMERA_PRESET_MAP: Record<CameraPresetId, CameraPreset> = Object.fromEntries(
  CAMERA_PRESETS.map((preset) => [preset.id, preset])
) as Record<CameraPresetId, CameraPreset>

export const DEFAULT_DASHBOARD_PRESETS: DashboardPresets = {
  crane: 'gantry-top-down',
  hook: 'cable-tip-follow',
  drone: 'drone-chase',
  underwater: 'dock-level'
}

export const TUGBOAT_DASHBOARD_PRESETS: TugboatDashboardPresets = {
  'tug-helm': 'tug-helm',
  'tug-deck': 'tug-deck',
  'tug-chase': 'tug-chase',
  'tug-prop': 'tug-prop'
}

export const TUGBOAT_VIEWPORT_ORDER: TugboatViewportId[] = ['tug-helm', 'tug-deck', 'tug-chase', 'tug-prop']

export function getCameraPresetById(id: CameraPresetId): CameraPreset {
  const preset = CAMERA_PRESET_MAP[id]
  if (!preset) {
    console.warn(`⚠️ Unknown camera preset "${id}", falling back to orbit-overview`)
    return CAMERA_PRESET_MAP['orbit-overview']
  }
  return preset
}

