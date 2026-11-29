// =============================================================================
// CAMERA SLICE — Camera modes, spectator sequences, multiview viewports, and dashboard presets.
// =============================================================================

import type { StateCreator } from 'zustand';
import type { CameraSlice } from '../sliceTypes';
import {
    type GameState,
    type CabinViewMode,
} from '../gameStoreTypes';
import {
    DASHBOARD_PROMOTION_MS,
    DASHBOARD_PROMOTION_OFFSET,
    DASHBOARD_PROMOTION_SMOOTHING,
    DASHBOARD_PROMOTION_VIEWPORT,
    normalizeDashboardLayout,
    normalizeDashboardViewEntry,
    promoteInOrder,
} from '../../systems/dashboard/dashboardLayout';

// Single promotion slot's restore timer. UI-side wall-clock timer (same pattern
// as setSpectatorTarget below), never sim code. Cleared by endDashboardPromotion,
// which the dashboard calls on unmount and resetGame calls on New Game.
let dashboardPromotionTimer: ReturnType<typeof setTimeout> | null = null

/** Test hook: whether the promotion restore timer is armed. */
export function isDashboardPromotionTimerPending(): boolean {
    return dashboardPromotionTimer !== null
}

function clearDashboardPromotionTimer(): void {
    if (dashboardPromotionTimer !== null) {
        clearTimeout(dashboardPromotionTimer)
        dashboardPromotionTimer = null
    }
}

export const createCameraSlice: StateCreator<GameState, [], [], CameraSlice> = (set, get, _api) => ({
    setSpectatorTarget: (shipId, duration = 10) => {
        const state = get()
        if (state.spectatorState.isActive) return

        set({
            spectatorState: {
                isActive: true,
                targetShipId: shipId,
                startTime: Date.now(),
                duration
            },
            cameraMode: 'spectator'
        })

        setTimeout(() => {
            const currentState = get()
            if (currentState.spectatorState.targetShipId === shipId) {
                get().endSpectatorMode()
            }
        }, duration * 1000)
    },

    endSpectatorMode: () => set({
        spectatorState: {
            isActive: false,
            targetShipId: null,
            startTime: 0,
            duration: 10
        },
        cameraMode: 'orbit'
    }),

    setCameraMode: (mode) => {
        set({ cameraMode: mode })
    },

    setUnderwaterIntensity: (intensity) => {
        const newIntensity = Math.max(0, Math.min(2, intensity))
        set({ underwaterIntensity: newIntensity })
    },

    setDashboardPreset: (viewportId, presetId) => {
        set((state) => {
            const dashboardPresets = {
                ...state.dashboardPresets,
                [viewportId]: presetId
            }
            const newState = { dashboardPresets }
            return newState
        })
    },

    // Operator-cabin dashboard (docs/systems/DASHBOARD.md)

    // A user layout change wins over an install promotion: the promotion is
    // dropped without restoring, so the user's choice is what stays on screen.
    setDashboardLayout: (patch) => {
        clearDashboardPromotionTimer()
        set((state) => ({
            dashboardLayout: normalizeDashboardLayout(state.dashboardLayout, patch),
            dashboardPromotion: null,
        }))
    },

    setDashboardView: (viewportId, patch) => {
        const promotion = get().dashboardPromotion
        if (promotion?.viewportId === viewportId) clearDashboardPromotionTimer()
        set((state) => ({
            dashboardViews: {
                ...state.dashboardViews,
                [viewportId]: normalizeDashboardViewEntry(state.dashboardViews[viewportId], patch),
            },
            dashboardPromotion: state.dashboardPromotion?.viewportId === viewportId ? null : state.dashboardPromotion,
        }))
    },

    setDashboardFollow: (viewportId, follow) => {
        set((state) => ({ dashboardFollow: { ...state.dashboardFollow, [viewportId]: follow === true } }))
    },

    // Locking keeps what is on screen: an active promotion stops (no restore)
    // and further promotions are ignored until unlocked.
    setDashboardLocked: (locked) => {
        if (locked) clearDashboardPromotionTimer()
        set((state) => ({
            dashboardLocked: locked,
            dashboardPromotion: locked ? null : state.dashboardPromotion,
        }))
    },

    promoteDashboardView: (request) => {
        const state = get()
        if (state.dashboardLocked) return false
        const viewportId = request.viewportId ?? DASHBOARD_PROMOTION_VIEWPORT
        const durationMs = Number.isFinite(request.durationMs) && (request.durationMs as number) >= 0
            ? (request.durationMs as number)
            : DASHBOARD_PROMOTION_MS

        // Supersede: keep the ORIGINAL pre-promotion snapshot so restore goes
        // back to the user's layout, not to the previous promotion's.
        const active = state.dashboardPromotion
        let previousLayout = state.dashboardLayout
        let views = state.dashboardViews
        if (active) {
            previousLayout = active.previousLayout
            if (active.viewportId !== viewportId) {
                views = { ...views, [active.viewportId]: active.previousView }
            }
        }
        const previousView = active && active.viewportId === viewportId
            ? active.previousView
            : views[viewportId]

        clearDashboardPromotionTimer()
        set({
            dashboardLayout: {
                mode: previousLayout.mode,
                order: promoteInOrder(previousLayout.order, viewportId),
            },
            dashboardViews: {
                ...views,
                [viewportId]: {
                    ...previousView,
                    resolver: 'install-point',
                    shipId: request.shipId,
                    partName: request.partName,
                    offset: [...DASHBOARD_PROMOTION_OFFSET],
                    smoothing: DASHBOARD_PROMOTION_SMOOTHING,
                },
            },
            dashboardPromotion: {
                viewportId,
                shipId: request.shipId,
                partName: request.partName,
                endsAt: Date.now() + durationMs,
                previousLayout,
                previousView,
            },
        })
        dashboardPromotionTimer = setTimeout(() => {
            dashboardPromotionTimer = null
            get().endDashboardPromotion(true)
        }, durationMs)
        return true
    },

    endDashboardPromotion: (restore = true) => {
        clearDashboardPromotionTimer()
        const promotion = get().dashboardPromotion
        if (!promotion) return
        if (!restore) {
            set({ dashboardPromotion: null })
            return
        }
        set((state) => ({
            dashboardLayout: promotion.previousLayout,
            dashboardViews: { ...state.dashboardViews, [promotion.viewportId]: promotion.previousView },
            dashboardPromotion: null,
        }))
    },

    // Viewport-local camera history stack (Alt A)

    pushViewportHistory: (viewportId, transform) => {
        set((state) => {
            const vp = state.viewportCameras[viewportId]
            const newHistory = vp.history.slice(0, vp.historyIndex + 1)
            newHistory.push(transform)
            if (newHistory.length > 20) newHistory.shift()
            const newIndex = newHistory.length - 1
            return {
                viewportCameras: {
                    ...state.viewportCameras,
                    [viewportId]: {
                        ...vp,
                        history: newHistory,
                        historyIndex: newIndex
                    }
                }
            }
        })
    },

    navigateViewportHistory: (viewportId, direction) => {
        set((state) => {
            const vp = state.viewportCameras[viewportId]
            const newIndex = Math.max(0, Math.min(vp.history.length - 1, vp.historyIndex + direction))
            if (newIndex === vp.historyIndex) return state
            return {
                viewportCameras: {
                    ...state.viewportCameras,
                    [viewportId]: { ...vp, historyIndex: newIndex }
                }
            }
        })
    },

    pinViewportCamera: (viewportId, transform) => {
        set((state) => {
            const vp = state.viewportCameras[viewportId]
            const newPinned = [...vp.pinned, transform]
            if (newPinned.length > 6) newPinned.shift()
            return {
                viewportCameras: {
                    ...state.viewportCameras,
                    [viewportId]: { ...vp, pinned: newPinned }
                }
            }
        })
    },

    recallPinnedViewportCamera: (viewportId, pinIndex) => {
        set((state) => {
            const vp = state.viewportCameras[viewportId]
            const snapshot = vp.pinned[pinIndex]
            if (!snapshot) return state
            const newHistory = vp.history.slice(0, vp.historyIndex + 1)
            newHistory.push(snapshot)
            if (newHistory.length > 20) newHistory.shift()
            return {
                viewportCameras: {
                    ...state.viewportCameras,
                    [viewportId]: {
                        ...vp,
                        history: newHistory,
                        historyIndex: newHistory.length - 1
                    }
                }
            }
        })
    },

    setFocusedViewport: (viewportId) => set({ focusedViewport: viewportId }),

    // Wildlife and sea event actions

    setCabinViewMode: (mode: CabinViewMode) => {
        set({ cabinViewMode: mode })
        console.log(`🎮 Cabin view mode: ${mode}`)
    },

    // Time system - update game time from timeSystem

    setTugSpectatorActive: (active: boolean) => set({ tugSpectatorActive: active }),
});
