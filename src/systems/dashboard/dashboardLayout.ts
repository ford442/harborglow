// =============================================================================
// DASHBOARD LAYOUT — defaults and pure normalisers used by cameraSlice.
// =============================================================================

import {
  DASHBOARD_LAYOUT_MODES,
  DASHBOARD_VIEWPORT_IDS,
  MAX_DASHBOARD_VIEWS,
  type DashboardLayout,
  type DashboardLayoutMode,
  type DashboardViewEntry,
  type DashboardViewportId,
  type DashboardViews,
} from '../../types/CameraPreset'

/** How long an install keeps its promoted feed in the main slot. */
export const DASHBOARD_PROMOTION_MS = 6000
/** The viewport an install retargets and promotes. */
export const DASHBOARD_PROMOTION_VIEWPORT: DashboardViewportId = 'drone'
/** Follow rate the promoted install-point view uses (1/s). */
export const DASHBOARD_PROMOTION_SMOOTHING = 5
/** Angled close-up the promoted view uses, relative to the install point. */
export const DASHBOARD_PROMOTION_OFFSET: [number, number, number] = [10, 7, 14]

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayout = {
  mode: 'focus',
  order: ['crane', 'hook', 'drone', 'underwater'],
}

function entry(smoothing: number): DashboardViewEntry {
  return { resolver: null, shipId: null, partName: null, fov: null, offset: null, smoothing }
}

/** Resolver `null` → each viewport follows its preset's mode (see DEFAULT_DASHBOARD_PRESETS). */
export const DEFAULT_DASHBOARD_VIEWS: DashboardViews = {
  crane: entry(4),
  hook: entry(8),
  drone: entry(2),
  underwater: entry(3),
}

export function createDefaultDashboardLayout(): DashboardLayout {
  return { mode: DEFAULT_DASHBOARD_LAYOUT.mode, order: [...DEFAULT_DASHBOARD_LAYOUT.order] }
}

export function createDefaultDashboardViews(): DashboardViews {
  return {
    crane: { ...DEFAULT_DASHBOARD_VIEWS.crane },
    hook: { ...DEFAULT_DASHBOARD_VIEWS.hook },
    drone: { ...DEFAULT_DASHBOARD_VIEWS.drone },
    underwater: { ...DEFAULT_DASHBOARD_VIEWS.underwater },
  }
}

function isDashboardViewportId(value: unknown): value is DashboardViewportId {
  return typeof value === 'string' && (DASHBOARD_VIEWPORT_IDS as readonly string[]).includes(value)
}

export function isDashboardLayoutMode(value: unknown): value is DashboardLayoutMode {
  return typeof value === 'string' && (DASHBOARD_LAYOUT_MODES as readonly string[]).includes(value)
}

/**
 * Dedupe, drop unknown ids, and cap at `cap` (default MAX_DASHBOARD_VIEWS).
 * Never returns an empty order: an empty result falls back to the first
 * default viewport so the dashboard always has a main feed.
 */
export function clampDashboardOrder(
  order: ReadonlyArray<unknown>,
  cap: number = MAX_DASHBOARD_VIEWS,
): DashboardViewportId[] {
  const limit = Math.max(1, Math.min(MAX_DASHBOARD_VIEWS, Math.floor(Number.isFinite(cap) ? cap : MAX_DASHBOARD_VIEWS)))
  const out: DashboardViewportId[] = []
  for (const id of order) {
    if (out.length >= limit) break
    if (isDashboardViewportId(id) && !out.includes(id)) out.push(id)
  }
  if (out.length === 0) out.push(DEFAULT_DASHBOARD_LAYOUT.order[0])
  return out
}

/** Order with `count` feeds: keeps the current order, tops up from the defaults. */
export function dashboardOrderWithCount(current: ReadonlyArray<DashboardViewportId>, count: number): DashboardViewportId[] {
  const filled = clampDashboardOrder([...current, ...DASHBOARD_VIEWPORT_IDS])
  return clampDashboardOrder(filled, count)
}

/** Order with `viewportId` moved to the main slot (added when absent), capped. */
export function promoteInOrder(order: ReadonlyArray<DashboardViewportId>, viewportId: DashboardViewportId): DashboardViewportId[] {
  return clampDashboardOrder([viewportId, ...order.filter((id) => id !== viewportId)])
}

/** Feeds a layout mode can show at once. */
export function dashboardLayoutCapacity(mode: DashboardLayoutMode): number {
  return mode === 'single' ? 1 : MAX_DASHBOARD_VIEWS
}

export function normalizeDashboardLayout(
  current: DashboardLayout,
  patch: Partial<DashboardLayout>,
): DashboardLayout {
  return {
    mode: isDashboardLayoutMode(patch.mode) ? patch.mode : current.mode,
    order: patch.order !== undefined ? clampDashboardOrder(patch.order) : clampDashboardOrder(current.order),
  }
}

/** Sanitise an entry patch: finite fov / smoothing / offset only. */
export function normalizeDashboardViewEntry(
  current: DashboardViewEntry,
  patch: Partial<DashboardViewEntry>,
): DashboardViewEntry {
  const next: DashboardViewEntry = { ...current, ...patch }
  if (next.fov !== null && !Number.isFinite(next.fov)) next.fov = current.fov
  if (!Number.isFinite(next.smoothing) || next.smoothing < 0) next.smoothing = current.smoothing
  if (next.offset !== null) {
    const o = next.offset
    next.offset = Array.isArray(o) && o.length === 3 && o.every(Number.isFinite)
      ? [o[0], o[1], o[2]]
      : current.offset
  }
  return next
}
