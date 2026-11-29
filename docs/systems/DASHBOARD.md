# Operator-cabin camera dashboard

The crane-mode operator cabin (`src/components/operatorCabin/`) shows four 2D
canvas feeds: **crane**, **hook**, **drone**, **underwater**
(`DashboardViewportId`). They are schematic feeds drawn with Canvas 2D, not
extra 3D renders. 3D picture-in-picture views are Stage 2 and not built yet
(see "Stage 2" below).

## Two toggles, two jobs

| State | Values | Owner | Meaning |
|---|---|---|---|
| `cabinViewMode` | `'multiview'` \| `'immersive'` | cabin `PANELS`/`IMMERSE` button, `C` key, Leva "Cabin View" | Whether the HTML dashboard is shown at all. `immersive` hides it and `MainScene` renders the 3D `ControlBooth` cab instead. |
| `dashboardLayout.mode` | `'focus'` \| `'2up'` \| `'quad'` \| `'single'` | HUD camera panel (`hud/CameraMultiviewControls.tsx`), Leva "Dashboard" folder | How feeds are arranged *inside* the dashboard. `focus` ("Main+Side" in the HUD): big main feed plus a stack (the original layout). `2up`: two feeds side by side. `quad`: 2×2. `single`: main feed only. |

Picking a layout in the HUD camera panel also sets `cabinViewMode` to
`'multiview'`, because a layout change is invisible while the dashboard is
hidden. The old `multiviewMode: 'single' | 'quad'` did nothing (no reader
rendered differently for `'quad'`). `dashboardLayout` replaces it.

## HUD per-feed controls

Each feed row in the HUD camera panel has:

- a **target** `<select>` listing the harbor `CAMERA_PRESETS` (tug presets
  excluded). It calls `setDashboardPreset(viewportId, presetId)`.
- a **FOLLOW / HOLD** toggle: `dashboardFollow[viewportId]`, set with
  `setDashboardFollow`. Follow is **independent of the preset's `mode`**. The
  mode decides *what* the feed tracks. Follow decides *whether* the camera
  keeps moving: with HOLD the camera keeps its last pose, and the scene inside
  the feed (ships, spreader, lights) keeps updating. A promoted feed (install
  auto-promotion) always follows, so the close-up is visible even when held.

## Narrow screens

At or below `DASHBOARD_NARROW_MAX_WIDTH` (768 px, `matchMedia` in
`operatorCabin/useNarrowViewport.ts`), the cabin draws `single`. This is
`effectiveDashboardMode`, a render-time choice: the stored `dashboardLayout`
is unchanged, so a wider window brings the chosen layout and order back. The
HUD shows a note and keeps the user's layout button highlighted.

## Where a feed's camera comes from

Each feed's camera is built from two store entries:

1. `dashboardPresets[viewportId]` is a `CameraPresetId` (`CAMERA_PRESETS` in
   `systems/cameraSystem.ts`, changed with `setDashboardPreset`, persisted).
   It supplies the camera offset (`position`), the look offset (`target`), the
   `fov` and a `mode`.
2. `dashboardViews[viewportId]` is a `DashboardViewEntry`
   (`types/CameraPreset.ts`, changed with `setDashboardView`, session-only).
   It names the **target resolver** and can override `fov` / `offset`. It also
   sets the follow `smoothing` rate.

`resolver: null` means the resolver comes from the preset's mode:

| Preset mode | Resolver | Anchor |
|---|---|---|
| `spreader-relative` | `hook` | spreader pose (`getCraneKinematics().spreaderPos`) |
| `crane-relative` | `crane` | ground under the trolley; offset rotated by `craneRotation` |
| `ship-relative` | `ship` | `entry.shipId` ship, or the current ship |
| `drone-orbit` | `orbit` | circles that ship (or the harbor centre) |
| `world-static`, `tug-relative` | `free` | harbor origin |
| (explicit only) | `install-point` | `ship.position + attachmentPoint.position` for `entry.shipId` / `entry.partName` |

Defaults: crane → `gantry-top-down` (crane), hook → `cable-tip-follow`
(hook), drone → `drone-chase` (orbit), underwater → `dock-level` (ship).

The resolvers live in `systems/dashboard/dashboardTargets.ts`. They are pure
functions over a read-only snapshot (spreader, `craneHeight`, `craneRotation`,
`ships`, `currentShipId`, and a caller-supplied clock for the orbit). They
**never return null**. A missing ship, an attachment point that no longer
exists, or non-finite input falls back to the next anchor in this order:
install point → its ship → hook, and ship → harbor. The result then has
`fallback: true`, and the feed shows `NO TARGET` in amber. Every vector is
finite and the fov is clamped to 10–120°.

The panel draws the schematic scene (water grid, ships, the tracked ship's
attachment points, spreader, target reticle) through the resolved camera with
`projectToFeed`, a pinhole projection. Changing a preset, fov or offset
therefore changes what the feed shows.

## Per-frame loop and smoothing

- `operatorCabin/feedTicker.ts` runs **one** `requestAnimationFrame` loop for
  all panels. Each mounted `CameraPanel` subscribes once on mount. The old code
  ran one rAF loop per panel and restarted it whenever crane or ship state
  changed.
- Each frame, a panel reads `useGameStore.getState()` and
  `getCraneKinematics()`, resolves its view, and smooths it. It writes nothing
  to the store and causes no React re-render.
- `systems/dashboard/dashboardSmoothing.ts` (`stepFeedCamera`) is an
  exponential follow that is safe against NaN. It clamps dt to
  `DASHBOARD_MAX_DT`, treats a zero/negative/NaN dt as "hold", snaps when the
  target jumps more than `DASHBOARD_JUMP_DISTANCE` (ship teleport, retarget,
  promotion), snaps when the previous pose is non-finite, and holds the
  previous pose when the target is non-finite. The smoothed camera lives in
  the panel's effect closure, never in Zustand.
- Hidden panels skip drawing and reset their smoother, so they snap when shown
  again.

## Layout without remounting

`OperatorCabinUI` always mounts the grid and all four `CameraPanel`s. A
layout, view-count or cabin-view change only updates CSS: the grid template
(`styles.multiviewGridStyle`), each panel's `gridArea` (`s0`…`s3`, where `s0` is
the main slot) and its `display`. `dashboardLayout.order` is the slot order.
Viewports not listed in it stay mounted but hidden. Store actions clamp the
order to `MAX_DASHBOARD_VIEWS` (4). They also dedupe it, drop unknown ids and
never leave it empty.

## Install auto-promotion

- **Trigger (the only one):** the `lastInstall` effect in
  `components/AttachmentSystemManager.tsx`, the same effect that fires the
  `installBurst` emitter. It runs once per real install
  (`triggerInstallation` returned true), on the UI side, with the ship and
  part known. It calls `promoteDashboardView({ shipId, partName })`. The
  `installUpgrade` store action was not used as the trigger because it also
  runs inside sim/replay paths. `onInstall` was not used because it is only a
  callback parameter of `checkInstallationTrigger`.
- **Store owns it** (`cameraSlice.ts`). The action retargets
  `DASHBOARD_PROMOTION_VIEWPORT` (`drone`) to the `install-point` resolver,
  moves that viewport into the main slot, and stores the previous layout and
  view in the single `dashboardPromotion` slot. After `DASHBOARD_PROMOTION_MS`
  (6 s) a timer restores both.
- **Supersede:** a second install during a promotion restarts the single timer
  and keeps the *original* snapshot, so the restore returns to the user's
  layout and not to the first promotion.
- **User wins:**
  - While `dashboardLocked` is set (cabin 🔒 button, Leva "Lock Dashboard"),
    promotions are ignored.
  - Locking during a promotion keeps what is on screen and cancels the
    restore.
  - A manual `setDashboardLayout` during a promotion, or a `setDashboardView`
    of the promoted viewport, ends the promotion without restoring.
- **Cleanup:** `endDashboardPromotion()` clears the timer. `OperatorCabinUI`
  calls it on unmount (leaving crane mode or becoming a spectator) and restores
  the layout. `resetGame` also calls it, without restoring.
- The timer is wall-clock and UI/store-side only, like `setSpectatorTarget`.
  No sim code is involved (DETERMINISM.md).

## Persistence

The save format is versioned (`storage_manager.ts`, `_meta.version` `4.0`).
Saved: `dashboardPresets`, `dashboardLayout` (mode + order) and
`dashboardFollow`. The last two are optional fields, so the save version is
still v4. A v4 save without them loads the defaults.
`loadSavedState` validates them with `parseSavedDashboardLayout` /
`parseSavedDashboardFollow`. An unknown mode falls back to `focus`. An order
with no valid viewport id falls back to the default order. A non-boolean
follow flag falls back to `true`. While an install promotion is active, the
*previous* (user) layout is saved, not the promoted one.

The save is loaded in `App.startGame` before `GameShell` (and therefore the
cabin) mounts, so the first frame already shows the saved layout.

`dashboardViews`, `dashboardLocked` and `dashboardPromotion` stay
session-only and reset on reload and on New Game (New Game also resets the
layout and follow flags).

## Dev controls

The Leva **Dashboard** folder (`scenes/mainScene/levaControls.ts`, next to
"Cabin View") has these controls:

- Layout
- View count (1…`MAX_DASHBOARD_VIEWS`)
- Lock
- "Test Install Promotion": promotes the first attachment point of the current
  ship.

## Stage 2 (not built): 3D picture-in-picture

The feeds are live (redrawn every animation frame from the store and the crane
kinematics), but they are schematic Canvas 2D drawings, not 3D renders. The 3D
pass is still not built. drei `<View>` is a `WebGLRenderer` scissor technique.
This app renders with `WebGPURenderer` plus a full-canvas `RenderPipeline`, and
`<View>` has not been verified on that stack. The booth's `RenderTexture`
monitors are the existing 3D precedent. A 2×2 30 fps target therefore only
applies once Stage 2 exists.

Decision notes carried forward:

- The renderer is `WebGPURenderer` with a `three/webgpu` `RenderPipeline`
  (`PostProcessing.tsx`: bloom + SSR on one full-canvas output).
  WebGL-centric approaches (drei `<View>`, `EffectComposer`, `setScissor` on
  `WebGLRenderer`) must be checked against this stack before use.
- Render targets without the pipeline are cheaper and keep PiPs independent of
  bloom/SSR. For a precedent on reduced-size targets see
  `rendering/gpuChores/sampleTiny.ts`. A scissor approach would either run the
  pipeline once per view or lose bloom/SSR.
- Cap views with `MAX_DASHBOARD_VIEWS`, use reduced resolution and per-view
  frame throttling, dispose render targets on unmount, account for DPR, and
  make no per-frame Zustand writes. The resolvers here already produce the
  camera pose a PiP needs.
