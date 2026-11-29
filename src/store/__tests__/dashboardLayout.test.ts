import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../utils/storage_manager', () => ({
  saveGameState: vi.fn(),
  loadGameState: vi.fn(() => null),
  clearSave: vi.fn(),
}))

import { useGameStore } from '../useGameStore'
import { getSerializableState } from '../gameStoreTypes'
import {
  DASHBOARD_PROMOTION_MS,
  DASHBOARD_PROMOTION_VIEWPORT,
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_DASHBOARD_VIEWS,
  clampDashboardOrder,
  createDefaultDashboardLayout,
  createDefaultDashboardViews,
  dashboardOrderWithCount,
} from '../../systems/dashboard/dashboardLayout'
import { MAX_DASHBOARD_VIEWS } from '../../types/CameraPreset'
import { isDashboardPromotionTimerPending as timerPending } from '../slices/cameraSlice'

const store = () => useGameStore.getState()

function resetDashboard(): void {
  store().endDashboardPromotion(false)
  useGameStore.setState({
    dashboardLayout: createDefaultDashboardLayout(),
    dashboardViews: createDefaultDashboardViews(),
    dashboardLocked: false,
    dashboardPromotion: null,
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  resetDashboard()
})

afterEach(() => {
  resetDashboard()
  vi.useRealTimers()
})

describe('dashboard view-count cap', () => {
  it('MAX_DASHBOARD_VIEWS is the named cap and the default fits it', () => {
    expect(MAX_DASHBOARD_VIEWS).toBe(4)
    expect(DEFAULT_DASHBOARD_LAYOUT.order.length).toBeLessThanOrEqual(MAX_DASHBOARD_VIEWS)
  })

  it('clampDashboardOrder dedupes, drops unknown ids, caps, and never empties', () => {
    expect(clampDashboardOrder(['hook', 'hook', 'nope', 'drone', 'crane', 'underwater'], 3)).toEqual(['hook', 'drone', 'crane'])
    expect(clampDashboardOrder(['crane', 'hook', 'drone', 'underwater'], 99)).toHaveLength(MAX_DASHBOARD_VIEWS)
    expect(clampDashboardOrder([])).toEqual(['crane'])
    expect(clampDashboardOrder(['x', 1, null])).toEqual(['crane'])
    expect(clampDashboardOrder(['hook', 'drone'], 0)).toEqual(['hook'])
  })

  it('the store clamps whatever order it is given', () => {
    store().setDashboardLayout({ order: ['underwater', 'hook', 'hook', 'bogus', 'crane', 'drone', 'crane'] as never })
    const { order } = store().dashboardLayout
    expect(order.length).toBeLessThanOrEqual(MAX_DASHBOARD_VIEWS)
    expect(order).toEqual(['underwater', 'hook', 'crane', 'drone'])

    store().setDashboardLayout({ order: [] })
    expect(store().dashboardLayout.order).toEqual(['crane'])
  })

  it('dashboardOrderWithCount tops up from defaults and respects the cap', () => {
    expect(dashboardOrderWithCount(['drone'], 3)).toEqual(['drone', 'crane', 'hook'])
    expect(dashboardOrderWithCount(['drone'], 10)).toHaveLength(MAX_DASHBOARD_VIEWS)
    expect(dashboardOrderWithCount(['drone', 'hook'], 1)).toEqual(['drone'])
  })

  it('ignores an unknown layout mode', () => {
    store().setDashboardLayout({ mode: 'hexa' as never })
    expect(store().dashboardLayout.mode).toBe('focus')
    store().setDashboardLayout({ mode: 'quad' })
    expect(store().dashboardLayout.mode).toBe('quad')
  })
})

describe('dashboard view entries', () => {
  it('sanitises non-finite overrides', () => {
    store().setDashboardView('hook', { fov: Number.NaN, smoothing: -2, offset: [1, Number.NaN, 3] })
    expect(store().dashboardViews.hook).toEqual(DEFAULT_DASHBOARD_VIEWS.hook)
    store().setDashboardView('hook', { fov: 70, offset: [1, 2, 3], resolver: 'ship', shipId: 's1' })
    expect(store().dashboardViews.hook).toMatchObject({ fov: 70, offset: [1, 2, 3], resolver: 'ship', shipId: 's1' })
  })
})

describe('dashboard install promotion', () => {
  it('promotes the install view to the main slot, then restores the previous layout on timeout', () => {
    store().setDashboardLayout({ mode: 'quad', order: ['hook', 'crane', 'underwater'] })
    const before = store().dashboardLayout
    const viewBefore = store().dashboardViews[DASHBOARD_PROMOTION_VIEWPORT]

    expect(store().promoteDashboardView({ shipId: 's1', partName: 'bow_light' })).toBe(true)
    const promoted = store()
    expect(promoted.dashboardLayout.mode).toBe('quad')
    expect(promoted.dashboardLayout.order[0]).toBe(DASHBOARD_PROMOTION_VIEWPORT)
    expect(promoted.dashboardLayout.order.length).toBeLessThanOrEqual(MAX_DASHBOARD_VIEWS)
    expect(promoted.dashboardViews[DASHBOARD_PROMOTION_VIEWPORT]).toMatchObject({
      resolver: 'install-point', shipId: 's1', partName: 'bow_light',
    })
    expect(promoted.dashboardPromotion?.previousLayout).toEqual(before)

    vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS - 1)
    expect(store().dashboardPromotion).not.toBeNull()

    vi.advanceTimersByTime(1)
    expect(store().dashboardPromotion).toBeNull()
    expect(store().dashboardLayout).toEqual(before)
    expect(store().dashboardViews[DASHBOARD_PROMOTION_VIEWPORT]).toEqual(viewBefore)
    expect(timerPending()).toBe(false)
  })

  it('a second install supersedes the first: one timer, restart, restore to the ORIGINAL layout', () => {
    const before = store().dashboardLayout
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS - 100)

    store().promoteDashboardView({ shipId: 's2', partName: 'b' })
    expect(timerPending()).toBe(true)
    expect(store().dashboardViews.drone).toMatchObject({ shipId: 's2', partName: 'b' })
    expect(store().dashboardPromotion?.previousLayout).toEqual(before)

    // The first promotion's deadline passes without restoring.
    vi.advanceTimersByTime(200)
    expect(store().dashboardPromotion?.partName).toBe('b')

    vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS)
    expect(store().dashboardPromotion).toBeNull()
    expect(store().dashboardLayout).toEqual(before)
    expect(store().dashboardViews.drone).toEqual(DEFAULT_DASHBOARD_VIEWS.drone)
  })

  it('superseding with a different viewport restores the first viewport\'s view', () => {
    store().promoteDashboardView({ viewportId: 'drone', shipId: 's1', partName: 'a' })
    store().promoteDashboardView({ viewportId: 'underwater', shipId: 's1', partName: 'b' })
    expect(store().dashboardViews.drone).toEqual(DEFAULT_DASHBOARD_VIEWS.drone)
    expect(store().dashboardLayout.order[0]).toBe('underwater')
    vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS)
    expect(store().dashboardViews.underwater).toEqual(DEFAULT_DASHBOARD_VIEWS.underwater)
    expect(store().dashboardLayout).toEqual(DEFAULT_DASHBOARD_LAYOUT)
  })

  it('is ignored while the user has locked the dashboard', () => {
    store().setDashboardLocked(true)
    const before = store().dashboardLayout
    expect(store().promoteDashboardView({ shipId: 's1', partName: 'a' })).toBe(false)
    expect(store().dashboardPromotion).toBeNull()
    expect(store().dashboardLayout).toBe(before)
    expect(timerPending()).toBe(false)
  })

  it('locking mid-promotion keeps what is on screen and cancels the restore', () => {
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    const onScreen = store().dashboardLayout
    store().setDashboardLocked(true)
    expect(timerPending()).toBe(false)
    vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS * 2)
    expect(store().dashboardLayout).toBe(onScreen)
    expect(store().dashboardPromotion).toBeNull()
  })

  it('a user layout change mid-promotion wins: no restore later', () => {
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    store().setDashboardLayout({ mode: 'single' })
    expect(store().dashboardPromotion).toBeNull()
    expect(timerPending()).toBe(false)
    vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS * 2)
    expect(store().dashboardLayout.mode).toBe('single')
  })

  it('a user edit of the promoted view ends the promotion without restoring that view', () => {
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    store().setDashboardView('drone', { fov: 33 })
    expect(store().dashboardPromotion).toBeNull()
    expect(timerPending()).toBe(false)
    expect(store().dashboardViews.drone.fov).toBe(33)
  })

  it('endDashboardPromotion clears the timer (cleanup path) and restores', () => {
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    expect(timerPending()).toBe(true)
    store().endDashboardPromotion()
    expect(timerPending()).toBe(false)
    expect(store().dashboardLayout).toEqual(DEFAULT_DASHBOARD_LAYOUT)
    expect(store().dashboardViews.drone).toEqual(DEFAULT_DASHBOARD_VIEWS.drone)
    // Idempotent with nothing active.
    store().endDashboardPromotion()
    expect(store().dashboardPromotion).toBeNull()
  })

  it('resetGame drops a pending promotion and its timer', () => {
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    store().resetGame()
    expect(timerPending()).toBe(false)
    expect(store().dashboardPromotion).toBeNull()
    expect(store().dashboardLayout).toEqual(DEFAULT_DASHBOARD_LAYOUT)
  })
})

describe('dashboard persistence', () => {
  it('layout, views, lock and promotion are session-only (not in the save)', () => {
    store().promoteDashboardView({ shipId: 's1', partName: 'a' })
    const saved = getSerializableState(store()) as Record<string, unknown>
    for (const key of ['dashboardLayout', 'dashboardViews', 'dashboardLocked', 'dashboardPromotion', 'multiviewMode']) {
      expect(saved).not.toHaveProperty(key)
    }
    // The existing per-viewport preset choice is still saved.
    expect(saved).toHaveProperty('dashboardPresets')
  })
})
