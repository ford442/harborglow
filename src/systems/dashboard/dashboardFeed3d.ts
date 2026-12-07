// =============================================================================
// DASHBOARD FEED 3D — pure flag, fallback and throttle decisions for the
// Stage 2 spike (one 3D picture-in-picture feed, docs/systems/DASHBOARD.md).
//
// No React, no Three, no store, no window access: callers pass the inputs. The
// 3D renderer itself lives in a lazy chunk (components/operatorCabin/dash3d);
// this module is what the panel consults every frame to decide whether to use
// it, so it must stay tiny and import-cheap (it ships in the GameShell chunk).
// =============================================================================

import type { DashboardViewportId } from '../../types/CameraPreset'

/** URL flag that opts in: `?dash3d=1`. Anything else (or absent) keeps the 2D feeds. */
export const DASH3D_QUERY_PARAM = 'dash3d'

/** Feeds that may render in 3D. The spike covers exactly one: the HOOK CAM panel. */
export const DASH3D_VIEWPORTS: ReadonlyArray<DashboardViewportId> = ['hook']

/** Extra scene render cap for the PiP (the main view is not throttled by it). */
export const DASH3D_MAX_FPS = 30

/** PiP canvas drawing-buffer size. Matches the panel's 2D canvas (320×240). */
export const DASH3D_WIDTH = 320
export const DASH3D_HEIGHT = 240

/** `?dash3d=1` → true. Strict: `0`, `true`, empty, repeated-with-other-value etc. are all off. */
export function isDash3dFlagEnabled(search: string | null | undefined): boolean {
  if (!search) return false
  try {
    return new URLSearchParams(search).get(DASH3D_QUERY_PARAM) === '1'
  } catch {
    return false
  }
}

/** Why a feed is (not) rendering in 3D. First matching reason wins, in this order. */
export type Feed3dReason =
  | 'flag-off'
  | 'not-3d-feed'
  | 'narrow'
  | 'low-quality'
  | 'no-webgpu'
  | 'error'
  | 'enabled'

export interface Feed3dInput {
  /** `isDash3dFlagEnabled(location.search)`. */
  flag: boolean
  viewportId: DashboardViewportId
  /** Viewport at or below DASHBOARD_NARROW_MAX_WIDTH. */
  narrow: boolean
  /**
   * Quality preset is 'low'. At 'low' the main view has no RenderPipeline and tone-maps
   * straight to the canvas through three's single shared frame-buffer target, which every
   * tone-mapped output render resizes to *its* canvas: a 320×240 PiP render between main
   * frames would make it reallocate its full-size texture twice a frame.
   */
  lowQuality: boolean
  /** `navigator.gpu` is present. The app is WebGPU-only, so this is a belt-and-braces check. */
  webgpu: boolean
  /** The 3D feed failed to load or threw while rendering; stays 2D until remount. */
  failed: boolean
}

export interface Feed3dDecision {
  use3d: boolean
  reason: Feed3dReason
}

/**
 * Single place that decides 3D vs the existing 2D drawer. Default is 2D: every
 * input that is missing, false or unknown resolves to `use3d: false`.
 */
export function decideFeedRenderer(input: Feed3dInput): Feed3dDecision {
  if (!input.flag) return { use3d: false, reason: 'flag-off' }
  if (!DASH3D_VIEWPORTS.includes(input.viewportId)) return { use3d: false, reason: 'not-3d-feed' }
  if (input.narrow) return { use3d: false, reason: 'narrow' }
  if (input.lowQuality) return { use3d: false, reason: 'low-quality' }
  if (!input.webgpu) return { use3d: false, reason: 'no-webgpu' }
  if (input.failed) return { use3d: false, reason: 'error' }
  return { use3d: true, reason: 'enabled' }
}

/** `navigator.gpu` present. Safe in SSR / test environments with no `navigator`. */
export function hasWebgpuSurface(nav: { gpu?: unknown } | null | undefined = typeof navigator !== 'undefined' ? navigator : null): boolean {
  return !!nav && !!nav.gpu
}

/**
 * Whether a new PiP frame should be rendered now: not while one is still
 * outstanding (`inFlight`, for any async variant), and no faster than `maxFps`
 * (a little slack for rAF jitter, so a 60 Hz display really gets 30 fps instead
 * of rounding down to 20).
 */
export function pipFrameDue(
  nowMs: number,
  lastRenderMs: number | null,
  inFlight: boolean,
  maxFps: number = DASH3D_MAX_FPS,
): boolean {
  if (inFlight) return false
  if (!Number.isFinite(nowMs)) return false
  if (lastRenderMs === null || !Number.isFinite(lastRenderMs)) return true
  // Clock went backwards (time-origin change): render rather than stall forever.
  if (nowMs < lastRenderMs) return true
  const fps = Number.isFinite(maxFps) && maxFps > 0 ? maxFps : DASH3D_MAX_FPS
  return nowMs - lastRenderMs >= 1000 / fps - 1
}

/**
 * What the panel needs from the lazy 3D feed. Kept here (types only) so the
 * panel and its tests never import the Three-dependent chunk.
 */
export interface PipFeedHandle {
  /** Aim the PiP camera (smoothed pose + fov from the resolved view). Cheap; called every feed tick. */
  setCamera(cam: { position: readonly [number, number, number]; lookAt: readonly [number, number, number]; fov: number }): void
  /**
   * True once the PiP canvas has presented at least one frame. Until then (and
   * after a failure) the panel keeps drawing the 2D feed and hides the PiP canvas.
   */
  ready(): boolean
  /** Pause/resume rendering (hidden panel, immersive cab). A paused feed keeps its last frame. */
  setActive(active: boolean): void
  /** First failure, if any. Once set the feed is dead and the panel must stay 2D. */
  error(): Error | null
  dispose(): void
}
