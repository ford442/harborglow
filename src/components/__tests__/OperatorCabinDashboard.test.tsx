// Mount bookkeeping for the operator-cabin dashboard: a layout switch (and a
// cabin view toggle) must keep every CameraPanel and its <canvas> mounted, and
// unmounting the cabin must clear an install promotion's restore timer.
// react-dom/client runs on a tiny DOM shim (src/test/miniDom.ts); it is
// imported after the shim is installed because react-dom detects the DOM at
// module load.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMiniDom, type MiniDomHandle } from '../../test/miniDom'

vi.mock('../../utils/storage_manager', () => ({
  saveGameState: vi.fn(),
  loadGameState: vi.fn(() => null),
  clearSave: vi.fn(),
}))
vi.mock('../../hooks/useCompletionGlow', () => ({ useCompletionGlow: () => null }))
vi.mock('../operatorCabin/panels', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../operatorCabin/panels')>()),
  // The status panel pulls in economy/weather/moon hooks unrelated to feeds.
  OperatorStatusPanel: () => null,
}))
const subscribeSpy = vi.hoisted(() => ({ calls: 0 }))
vi.mock('../operatorCabin/feedTicker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../operatorCabin/feedTicker')>()
  return {
    ...actual,
    subscribeFeedFrame: (cb: Parameters<typeof actual.subscribeFeedFrame>[0]) => {
      subscribeSpy.calls++
      return actual.subscribeFeedFrame(cb)
    },
  }
})

import { createElement } from 'react'
import { useGameStore } from '../../store/useGameStore'
import { createDefaultDashboardLayout, createDefaultDashboardViews, DASHBOARD_PROMOTION_MS } from '../../systems/dashboard/dashboardLayout'
import { isDashboardPromotionTimerPending } from '../../store/slices/cameraSlice'
import { feedSubscriberCount } from '../operatorCabin/feedTicker'
import { DASHBOARD_VIEWPORT_IDS } from '../../types/CameraPreset'

type ReactDomClient = typeof import('react-dom/client')
type ReactModule = typeof import('react')

let dom: MiniDomHandle
let client: ReactDomClient
let React: ReactModule
let OperatorCabinUI: typeof import('../operatorCabin/OperatorCabinUI').OperatorCabinUI

beforeAll(async () => {
  dom = installMiniDom()
  // The shim's canvas has no 2D context; give feeds a stub so they subscribe
  // to the ticker (which never ticks here: node has no requestAnimationFrame).
  const proto = Object.getPrototypeOf(dom.document.createElement('canvas'))
  proto.getContext = () => ({})
  client = await import('react-dom/client')
  React = await import('react')
  ;({ OperatorCabinUI } = await import('../operatorCabin/OperatorCabinUI'))
})

afterAll(() => {
  dom.uninstall()
})

beforeEach(() => {
  useGameStore.getState().endDashboardPromotion(false)
  useGameStore.setState({
    ships: [],
    currentShipId: null,
    cabinViewMode: 'multiview',
    dashboardLayout: createDefaultDashboardLayout(),
    dashboardViews: createDefaultDashboardViews(),
    dashboardLocked: false,
    dashboardPromotion: null,
  })
  subscribeSpy.calls = 0
})

function panels() {
  return dom.container.queryAllByAttribute('data-dashboard-panel')
}

type Node = { nodeName: string; childNodes: Node[] }
function findCanvas(n: Node): Node | null {
  if (n.nodeName === 'CANVAS') return n
  for (const c of n.childNodes) {
    const hit = findCanvas(c)
    if (hit) return hit
  }
  return null
}

function act(fn: () => void): void {
  React.act(fn)
}

function mountCabin() {
  const root = client.createRoot(dom.container as unknown as Element)
  act(() => root.render(createElement(OperatorCabinUI)))
  return root
}

describe('operator cabin dashboard mounting', () => {
  it('switching layout keeps every CameraPanel and canvas mounted', () => {
    const root = mountCabin()
    const before = panels()
    expect(before).toHaveLength(DASHBOARD_VIEWPORT_IDS.length)
    const canvasesBefore = before.map((p) => findCanvas(p as unknown as Node))
    expect(canvasesBefore.every(Boolean)).toBe(true)
    expect(subscribeSpy.calls).toBe(4)
    expect(feedSubscriberCount()).toBe(4)

    const store = useGameStore.getState()
    for (const step of [
      () => store.setDashboardLayout({ mode: 'quad' }),
      () => store.setDashboardLayout({ mode: 'single' }),
      () => store.setDashboardLayout({ mode: 'focus', order: ['hook', 'drone'] }),
      () => store.setCabinViewMode('immersive'),
      () => store.setCabinViewMode('multiview'),
      () => store.promoteDashboardView({ shipId: 's1', partName: 'bow' }),
      // Current ship changes the crane feed's accent colour: still no resubscribe.
      () => useGameStore.setState({
        ships: [{ id: 's1', type: 'tanker', modelName: 'x', position: [0, 0, 0], length: 80, attachmentPoints: [] }],
        currentShipId: 's1',
      }),
    ]) {
      act(step)
      const after = panels()
      expect(after).toHaveLength(before.length)
      after.forEach((p, i) => {
        expect(p).toBe(before[i])
        expect(findCanvas(p as unknown as Node)).toBe(canvasesBefore[i])
      })
      // No panel re-ran its mount effect.
      expect(subscribeSpy.calls).toBe(4)
      expect(feedSubscriberCount()).toBe(4)
    }

    act(() => root.unmount())
    expect(feedSubscriberCount()).toBe(0)
  })

  it('hides panels outside the layout via CSS, not by unmounting', () => {
    const root = mountCabin()
    act(() => useGameStore.getState().setDashboardLayout({ mode: 'single', order: ['hook', 'crane'] }))
    const display = Object.fromEntries(panels().map((p) => [p.getAttribute('data-dashboard-panel'), (p.style as unknown as Record<string, string>).display]))
    expect(display).toEqual({ crane: 'none', hook: 'flex', drone: 'none', underwater: 'none' })

    act(() => useGameStore.getState().setCabinViewMode('immersive'))
    expect(panels().every((p) => (p.style as unknown as Record<string, string>).display === 'none')).toBe(true)
    act(() => root.unmount())
  })

  it('unmounting the cabin clears a pending promotion timer and restores the layout', () => {
    vi.useFakeTimers()
    try {
      const root = mountCabin()
      act(() => { useGameStore.getState().promoteDashboardView({ shipId: 's1', partName: 'bow' }) })
      expect(isDashboardPromotionTimerPending()).toBe(true)
      expect(useGameStore.getState().dashboardLayout.order[0]).toBe('drone')

      act(() => root.unmount())
      expect(isDashboardPromotionTimerPending()).toBe(false)
      expect(useGameStore.getState().dashboardPromotion).toBeNull()
      expect(useGameStore.getState().dashboardLayout).toEqual(createDefaultDashboardLayout())

      // Nothing fires later against the unmounted dashboard.
      vi.advanceTimersByTime(DASHBOARD_PROMOTION_MS * 2)
      expect(useGameStore.getState().dashboardLayout).toEqual(createDefaultDashboardLayout())
    } finally {
      vi.useRealTimers()
    }
  })
})
