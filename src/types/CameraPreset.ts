export type CameraPresetId =
  | 'orbit-overview'
  | 'gantry-top-down'
  | 'cable-tip-follow'
  | 'dock-level'
  | 'drone-chase'
  | 'ship-interior'
  | 'tug-helm'
  | 'tug-deck'
  | 'tug-chase'
  | 'tug-prop'
  | 'tug-towline'

export type CameraPresetMode =
  | 'ship-relative'
  | 'crane-relative'
  | 'spreader-relative'
  | 'drone-orbit'
  | 'world-static'
  | 'tug-relative'

export interface CameraPreset {
  id: CameraPresetId
  label: string
  position: [number, number, number]
  target: [number, number, number]
  fov: number
  mode: CameraPresetMode
}

export type DashboardViewportId = 'crane' | 'hook' | 'drone' | 'underwater'
export type TugboatViewportId = 'tug-helm' | 'tug-deck' | 'tug-chase' | 'tug-prop'
export type DashboardPresets = Record<DashboardViewportId, CameraPresetId>
export type TugboatDashboardPresets = Record<TugboatViewportId, CameraPresetId>

export const CAMERA_PRESET_IDS: CameraPresetId[] = [
  'orbit-overview',
  'gantry-top-down',
  'cable-tip-follow',
  'dock-level',
  'drone-chase',
  'ship-interior',
  'tug-helm',
  'tug-deck',
  'tug-chase',
  'tug-prop',
  'tug-towline'
]

export const isCameraPresetId = (value: unknown): value is CameraPresetId =>
  typeof value === 'string' && CAMERA_PRESET_IDS.includes(value as CameraPresetId)

// =============================================================================
// DASHBOARD VIEWS (operator cabin multiview feeds)
//
// A dashboard viewport's camera = its CameraPreset (DashboardPresets, picked via
// setDashboardPreset) + a DashboardViewEntry saying WHAT the preset is relative
// to. The preset supplies offset / look offset / fov; the entry picks the
// target resolver (systems/dashboard/dashboardTargets.ts) and may override fov,
// offset and smoothing. See docs/systems/DASHBOARD.md.
// =============================================================================

export const DASHBOARD_VIEWPORT_IDS: readonly DashboardViewportId[] = ['crane', 'hook', 'drone', 'underwater']

/**
 * Most feeds the dashboard shows at once. Store actions clamp the layout order
 * to this. Stage 2 (3D picture-in-picture) reuses it as its render-target cap.
 */
export const MAX_DASHBOARD_VIEWS = 4

/** What a feed tracks. `null` on an entry means "derive from the preset's mode". */
export type DashboardTargetResolverId =
  | 'hook'          // spreader pose
  | 'crane'         // ground under the trolley, offset rotated with the crane
  | 'ship'          // a ship (entry.shipId, or the current ship)
  | 'install-point' // an attachment point on a ship (entry.shipId + entry.partName)
  | 'orbit'         // circles a ship (or the harbor centre when none)
  | 'free'          // world-static, relative to the harbor origin

export interface DashboardViewEntry {
  resolver: DashboardTargetResolverId | null
  /** Ship for 'ship' / 'install-point' / 'orbit'; null = current ship. */
  shipId: string | null
  /** Attachment point for 'install-point'. */
  partName: string | null
  /** Overrides the preset's fov when set (degrees). */
  fov: number | null
  /** Overrides the preset's camera offset when set. */
  offset: [number, number, number] | null
  /** Exponential follow rate in 1/s; 0 snaps every frame. */
  smoothing: number
}

export type DashboardViews = Record<DashboardViewportId, DashboardViewEntry>

/**
 * 'focus' = big main feed + side stack ("main + side"), '2up' = two feeds side
 * by side, 'quad' = 2×2, 'single' = main feed only. `order` is slot order: order[0] is the main feed,
 * viewports not listed stay mounted but hidden.
 */
export type DashboardLayoutMode = 'focus' | '2up' | 'quad' | 'single'
export const DASHBOARD_LAYOUT_MODES: readonly DashboardLayoutMode[] = ['focus', '2up', 'quad', 'single']

/**
 * Per-feed follow flag. true: the feed camera tracks its resolved target every
 * frame (with the entry's smoothing). false: the camera holds its last pose
 * while the scene inside the feed stays live. Independent of the preset's
 * `mode`, which still decides *what* is tracked once follow is back on.
 */
export type DashboardFollow = Record<DashboardViewportId, boolean>

export interface DashboardLayout {
  mode: DashboardLayoutMode
  order: DashboardViewportId[]
}
