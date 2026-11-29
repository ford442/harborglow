// HUD dashboard controls: the layout buttons, per-feed target select and
// follow toggle reflect the store, and narrow screens show the fallback note.
// Runs on the mini DOM shim (events are inert there; clicks are covered by
// e2e/multiview-layout.spec.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMiniDom, type MiniDomHandle } from '../../test/miniDom'

vi.mock('../../utils/storage_manager', () => ({
  saveGameState: vi.fn(),
  loadGameState: vi.fn(() => null),
  clearSave: vi.fn(),
}))

import { createElement } from 'react'
import { useGameStore } from '../../store/useGameStore'
import { createDefaultDashboardFollow, createDefaultDashboardLayout } from '../../systems/dashboard/dashboardLayout'

type ReactDomClient = typeof import('react-dom/client')
type ReactModule = typeof import('react')
type El = { getAttribute(n: string): string | null; textContent: string; childNodes: El[]; nodeName: string; queryAllByAttribute(n: string): El[]; value?: string }

let dom: MiniDomHandle
let client: ReactDomClient
let React: ReactModule
let Controls: typeof import('../hud/CameraMultiviewControls').default
let narrow = false

beforeAll(async () => {
  dom = installMiniDom()
  ;(globalThis as unknown as { window: Record<string, unknown> }).window.matchMedia = () => ({
    get matches() { return narrow },
    addEventListener() {},
    removeEventListener() {},
  })
  client = await import('react-dom/client')
  React = await import('react')
  Controls = (await import('../hud/CameraMultiviewControls')).default
})

afterAll(() => dom.uninstall())

beforeEach(() => {
  narrow = false
  useGameStore.setState({
    cabinViewMode: 'multiview',
    dashboardLayout: createDefaultDashboardLayout(),
    dashboardFollow: createDefaultDashboardFollow(),
    dashboardPromotion: null,
  })
})

function mount() {
  const root = client.createRoot(dom.container as unknown as Element)
  React.act(() => root.render(createElement(Controls)))
  return root
}
const c = () => dom.container as unknown as El

function pressedLayout(): string[] {
  return c().queryAllByAttribute('data-layout').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-layout')!)
}

describe('CameraMultiviewControls', () => {
  it('offers all four layouts and marks the active one', () => {
    const root = mount()
    expect(c().queryAllByAttribute('data-layout').map((b) => b.getAttribute('data-layout'))).toEqual(['single', '2up', 'quad', 'focus'])
    expect(pressedLayout()).toEqual(['focus'])
    React.act(() => useGameStore.getState().setDashboardLayout({ mode: '2up' }))
    expect(pressedLayout()).toEqual(['2up'])
    React.act(() => useGameStore.getState().setCabinViewMode('immersive'))
    expect(pressedLayout()).toEqual([])
    React.act(() => root.unmount())
  })

  it('shows each feed target from dashboardPresets and its follow state', () => {
    const root = mount()
    const selects = c().queryAllByAttribute('data-feed-target')
    expect(selects.map((s) => s.getAttribute('data-feed-target'))).toEqual(['crane', 'hook', 'drone', 'underwater'])

    React.act(() => useGameStore.getState().setDashboardPreset('hook', 'orbit-overview'))
    const hookSelect = c().queryAllByAttribute('data-feed-target').find((s) => s.getAttribute('data-feed-target') === 'hook')!
    const selected = (hookSelect as unknown as { options: Array<{ selected: boolean; value: string }> }).options.filter((o) => o.selected).map((o) => o.value)
    expect(selected).toEqual(['orbit-overview'])

    const followText = () => Object.fromEntries(c().queryAllByAttribute('data-feed-follow').map((b) => [b.getAttribute('data-feed-follow'), b.textContent]))
    expect(followText()).toEqual({ crane: 'FOLLOW', hook: 'FOLLOW', drone: 'FOLLOW', underwater: 'FOLLOW' })
    React.act(() => useGameStore.getState().setDashboardFollow('drone', false))
    expect(followText().drone).toBe('HOLD')
    React.act(() => root.unmount())
  })

  it('narrow screens show the single-feed note and only the main feed as live', () => {
    narrow = true
    useGameStore.setState({ dashboardLayout: { mode: 'quad', order: ['hook', 'crane', 'drone', 'underwater'] } })
    const root = mount()
    expect(c().queryAllByAttribute('data-testid').some((n) => n.getAttribute('data-testid') === 'dashboard-narrow-note')).toBe(true)
    // Stored layout is untouched, so a wider screen gets quad back.
    expect(useGameStore.getState().dashboardLayout.mode).toBe('quad')
    expect(pressedLayout()).toEqual(['quad'])
    React.act(() => root.unmount())
  })
})
