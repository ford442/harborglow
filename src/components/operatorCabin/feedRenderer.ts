import type { DashboardViewportId } from '../../types/CameraPreset'
import type { PipFeedHandle } from '../../systems/dashboard/dashboardFeed3d'
import {
  drawCraneCabView,
  drawDroneView,
  drawHookOverlay,
  drawHookView,
  drawUnderwaterView,
  type FeedFrame,
} from './canvasDrawers'

// =============================================================================
// FEED RENDERER — draws one feed frame, from the live 3D PiP when there is one
// and otherwise (always, by default) from the 2D schematic drawers.
//
// Pure with respect to Three/React: it only sees the narrow `PipFeedHandle`
// type, so the panel and its tests never import the lazy 3D chunk.
// =============================================================================

export type FeedPath = 'pip' | '2d'

function asError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e))
}

/**
 * Draw `frame` into `ctx`.
 *
 * With a `pip` handle for the hook feed the newest 3D frame is painted and the
 * hook HUD drawn over it. Anything else falls through to the 2D drawer *in the
 * same call*, so a feed never shows a blank frame: no handle, a handle with no
 * frame yet, a handle that reports an error, or one that throws. Errors are
 * reported once through `onPipError` so the caller can drop the handle for good.
 */
export function drawFeedFrame(
  ctx: CanvasRenderingContext2D,
  viewportId: DashboardViewportId,
  width: number,
  height: number,
  frame: FeedFrame,
  nowSeconds: number,
  pip: PipFeedHandle | null,
  onPipError?: (error: Error) => void,
): FeedPath {
  if (pip && viewportId === 'hook') {
    try {
      const failure = pip.error()
      if (failure) {
        onPipError?.(failure)
      } else {
        pip.setCamera(frame.camera)
        if (pip.paint(ctx, width, height)) {
          drawHookOverlay(ctx, width, height, frame, true)
          return 'pip'
        }
      }
    } catch (e) {
      onPipError?.(asError(e))
    }
  }

  switch (viewportId) {
    case 'crane': drawCraneCabView(ctx, width, height, frame); break
    case 'hook': drawHookView(ctx, width, height, frame); break
    case 'drone': drawDroneView(ctx, width, height, frame); break
    case 'underwater': drawUnderwaterView(ctx, width, height, frame, nowSeconds); break
  }
  return '2d'
}
