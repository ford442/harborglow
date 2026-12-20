# Operator-cabin camera dashboard

The crane-mode operator cabin (`src/components/operatorCabin/`) shows four 2D
canvas feeds: **crane**, **hook**, **drone**, **underwater**
(`DashboardViewportId`). They are schematic feeds drawn with Canvas 2D by
default. One feed, **hook**, can instead show a live 3D picture-in-picture
behind `?dash3d=1` (a Stage 2 spike, default off; see "Stage 2" below).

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

## Stage 2 spike: 3D picture-in-picture (hook feed, `?dash3d=1`)

**Verdict: conditional GO for one technique, and no verdict yet on cost.**
A second WebGPU canvas on the same device, fed by a secondary camera and an own
render target, runs on this stack, leaves the main view and its `RenderPipeline`
alone and falls back to the 2D feed on every failure we could provoke. Two
things were **not** verified, because this session's only WebGPU is SwiftShader
(software Vulkan): that the picture is *correct* (no readback path can see a
WebGPU canvas there) and what it costs on a real GPU. Both need one run on
real hardware; the 30-second check is at the end of this section.

### What is built

- `?dash3d=1` turns it on for the **hook** feed only (`DASH3D_VIEWPORTS`). Any
  other value, or no flag, is the unchanged 2D feed.
- `systems/dashboard/dashboardFeed3d.ts` is the pure decision (flag, viewport,
  viewport width, quality, WebGPU, earlier failure) plus the frame throttle
  (`DASH3D_MAX_FPS` = 30). It is covered by `systems/__tests__/dashboardFeed3d.test.ts`.
- `operatorCabin/feedRenderer.ts` draws one frame: with a ready PiP it clears the
  panel's 2D canvas and draws only the hook HUD (`drawHookOverlay`, now split out
  of `drawHookView`); otherwise it runs the 2D drawer in the same call, so a feed
  never shows a blank frame. Tests: `components/__tests__/feedRenderer.test.ts`.
- `operatorCabin/pipLoader.ts` is the only path to the 3D code (`import()` of
  `operatorCabin/dash3d/pipFeed.ts`, a ~4 KB lazy chunk; three's WebGPU build is
  already in the vendor chunks). `game-initial` stays at 549 KB gzip (budget 580).
- The panel (`panels/CameraPanel.tsx`) renders a second `<canvas>` *under* the 2D canvas only
  when the decision says 3D. The browser composites the two; nothing is read back
  to the CPU. The PiP canvas stays `visibility: hidden` until a 3D frame has
  actually been presented.

### Fallback ladder (first match wins; `Feed3dReason`)

| Reason | Meaning |
| --- | --- |
| `flag-off` | no `?dash3d=1` (the default) |
| `not-3d-feed` | crane / drone / underwater always stay 2D |
| `narrow` | viewport at or below `DASHBOARD_NARROW_MAX_WIDTH` |
| `low-quality` | `qualityPreset === 'low'` (see "frame-buffer target" below) |
| `no-webgpu` | no `navigator.gpu` |
| `error` | the PiP failed to load or threw while rendering; 2D until remount |

A load failure, a render exception and a handle that reports `error()` all end in
the same place: the handle is disposed, the PiP canvas hidden, the 2D drawer
used. Production builds strip `console.*` (terser `drop_console`), so the state is
mirrored on the panel element: `data-feed-renderer="pip" | "2d"` and, after a
failure, `data-feed-error="load: …" | "render: …"`. Exercised for real in the
sandbox: with the harness polyfill off, the PiP's first render fails (below), the
panel shows `data-feed-renderer="2d"` with the error text, there are no uncaught
errors, and the rest of the game is unaffected.

### Techniques considered

| Technique | Result |
| --- | --- |
| drei `<View>` | Not run. It is a `WebGLRenderer` scissor/viewport technique; this app is `WebGPURenderer` plus a full-canvas `RenderPipeline`. |
| drei `<RenderTexture>` (the booth monitors) | Not suitable, by reading its code, not by running it: it renders its **own** portal scene, so it cannot show the live harbor. Whether the existing booth monitors render on this stack was not checked either. |
| Secondary camera → render target → `mapAsync` readback → `putImageData` into the 2D canvas | Built, then dropped. A CPU round trip per frame; three 0.183.1's `readRenderTargetPixelsAsync` creates a `MAP_READ` buffer per call and never unmaps or destroys it, so it needs an own staging ring; and `mapAsync` cannot be exercised in the sandbox once a canvas presents (below). Commit `824e7de` has it. |
| Secondary camera → `renderer.render()` straight into a second `CanvasTarget` | Runs, but thrashes (see "frame-buffer target"). |
| **Secondary camera → own `RenderTarget` (320×240, HalfFloat, 4× MSAA) → `QuadMesh` with `renderOutput(ACES, sRGB)` into a second `CanvasTarget`** | **Chosen.** Two passes per PiP frame, no readback. Runs in `addAfterEffect`, i.e. after R3F's own render, so the main `RenderPipeline` (bloom + SSR + god rays) is never interleaved with it. The PiP is a plain tone-mapped scene render: **no bloom, no SSR**. |

The scene is reached without touching `MainScene`/`GameShell`: `getLiveRenderer()`
gives the renderer and its canvas, and R3F's `_roots` maps that canvas to the
store, whose `scene` the PiP renders. R3F is imported only inside the lazy chunk.

### What went wrong on the way (each is a hazard for Stage 2 proper)

1. **Shared frame-buffer target.** three renders any canvas output that needs tone
   mapping or an sRGB conversion through *one* internal render target
   (`Renderer._getFrameBufferTarget()`), resized to the current canvas on every
   such render. The main view uses it too, so a PiP drawn straight into a
   `CanvasTarget` made it flip between 1440×900 and 320×240 every frame.
   Measured (GPU objects created over one ~25 s session): **872 textures with the
   direct render, 33 with the own-target + output-quad design, 6 without any
   PiP**. The output quad sets `toneMapping = NoToneMapping` and the working colour
   space while it draws (what three's own `RenderPipeline.render()` does), so the
   shared target is never involved. At `low` quality the main view has no
   `RenderPipeline`, so the PiP is switched off there as a precaution
   (`low-quality`); that case was not measured.
2. **A second camera exposes objects the main camera never drew.** The first
   PiP frame drew four instanced quad meshes (6 indices, normal instance counts
   5/6/8/19; very likely the troika ship-name text, not confirmed) that were at
   three's default `InstancedBufferGeometry.instanceCount = Infinity` at that
   moment. `WebGLRenderer` clamps that;
   `WebGPURenderer` passes it to `drawIndexed()`, which throws and aborts the
   whole pass. `pipFeed.ts` hides such objects for the one pass and restores them
   straight after (`hideUndrawable`; a `traverseVisible` per PiP frame, inside the
   CPU numbers below). Other first-draw states may exist; the fallback ladder is
   what catches them.
3. **A burst of new GPU objects when the PiP first draws.** In the sandbox the
   PiP's first seconds created about **56–68 more render pipelines** (58–70 in
   total vs 2 without it) and roughly 1,200 small buffers (per-object uniforms,
   geometry attributes) that the main camera had not needed yet. One or two PiP
   frames blocked the main thread for **9–11 s** (synchronous pipeline compile on
   SwiftShader's software compiler); a real GPU compiles far faster, but a
   first-appearance hitch per new material is expected, and again whenever a new
   kind of object enters the hook's view. `compileAsync` on the first frame is the
   obvious mitigation and was not tried. **Steady state creates nothing:** over a
   15 s window after warm-up, pipelines, textures and buffers created were all 0.
4. **Unverified, worth checking before a second PiP:** `nodeFrame.renderId`
   advances per `render()`, so `RENDER`-scoped node updates (and possibly shadow
   updates) may run once more per PiP frame. Anything that assumes one scene
   render per frame should be checked then.

### Measured (sandbox; SwiftShader, software rendering)

These are **not** real-GPU numbers, and the main view is not a usable baseline:
without the PiP it issues only ~9 draw calls and ~18 passes a second (about one
draw per page frame), so the scene is evidently not being drawn here (cause not
investigated; the one boot-time `Instance dropped in popErrorScope` is the
suspect). The page ran at ~8–9 fps with and without the PiP (8.5–9.3 vs 8.9–9.5
in 15 s windows), so there is nothing meaningful to subtract; do not read it as
"free".

What the PiP itself did (two 15–20 s windows, after warm-up):

- CPU time to record and submit one PiP frame: median **1.3 ms**, p95
  **2.3–2.5 ms**, including the `Infinity` guard's scene traversal.
- Added work: +16–19 passes/s and +16–18 draws/s at ~9 PiP frames/s, i.e. **2
  passes and 2 draws per PiP frame** (one scene draw of ~23 triangles plus the
  output quad). The hook camera mostly sees open water here; a busier view
  costs more and was not measured.
- Steady-state allocation: none (see 3 above). First-appearance burst and
  hitch: see 3 above.
- No GPU time: nothing here can measure it.

The 2×2 at 30 fps target is **unproven**. Each extra PiP is a further full scene
traversal and pass, plus whatever new pipelines its camera pulls in.

### Sandbox limits (so the next person does not repeat the detour)

- On this SwiftShader build, once a canvas presents, **every** buffer-mapping
  operation on its device fails: `mapAsync`, and `createBuffer({ mappedAtCreation: true })`
  (the error reads "size (288) is too large for the implementation", whatever the
  size). `onSubmittedWorkDone` and `popErrorScope` fail with "Instance dropped".
  Reproduced with no app code and no Chrome flag changed it (`--in-process-gpu`,
  `--disable-gpu-sandbox`, watchdog flags). This is the same artefact as the
  baseline's single `Instance dropped in popErrorScope`.
- three uploads each new geometry with `mappedAtCreation`, so a PiP that draws
  anything the main camera has not drawn yet **fails on its first frame here**.
  To see it render at all, the probe polyfilled `mappedAtCreation` (CPU staging
  array plus `queue.writeBuffer` on `unmap`) in an init script. That polyfill
  lives outside the repo and is the only reason the PiP ran in these runs; it
  is *not* needed on a real GPU as far as we know.
- `page.screenshot`, same-task `drawImage`, `toDataURL` and `createImageBitmap`
  all return a blank for a WebGPU canvas here (even a bare red clear), so **the
  PiP's pixels were never seen**: orientation, colour and framing are
  unverified. Pose handling reuses `projectToFeed`'s pole rule (looking straight
  down uses −Z as up) and clamps fov to 10–120°.
- Not tested: `<View>` on `WebGPURenderer`, whether the booth `RenderTexture`
  monitors render, `low` quality with the PiP forced on, real-GPU cost.

### Check on a real GPU (about 30 seconds)

1. Open the game with `?dash3d=1&screenshot=1` on Chrome 113+ with a real GPU,
   start a game and open the cabin dashboard. The HOOK CAM panel should show the
   live harbor from the hook (not the green schematic) with a `LIVE 3D` tag, and
   `document.querySelector('[data-dashboard-panel="hook"]').dataset.feedRenderer`
   should read `pip`.
2. `window.harborglowDash3d.stats()` gives frames, `cpuMsP50`/`cpuMsP95`,
   draw calls and triangles; `.snapshot()` then `.lastSnapshot()` returns a PNG
   data URL of the next frame (a same-task `drawImage`, which a real GPU can
   serve). The handle exists only with `?dash3d=1` and stays after a failure so
   `stats().error` is readable.
3. Compare frame time with and without the flag, on a loaded scene (ship docked,
   crane moving). That is the number this section is missing.

### Decision notes carried forward

- The renderer is `WebGPURenderer` with a `three/webgpu` `RenderPipeline`
  (`PostProcessing.tsx`: bloom + SSR on one full-canvas output). WebGL-centric
  approaches (`EffectComposer`, `setScissor` on `WebGLRenderer`, drei `<View>`)
  would have to be proven on this stack first.
- Own render targets keep PiPs independent of bloom/SSR and of three's shared
  frame-buffer target. For a precedent on reduced-size targets see
  `rendering/gpuChores/sampleTiny.ts`.
- Before a second PiP: cap views with `MAX_DASHBOARD_VIEWS`, share one scene
  traversal, dispose targets on unmount (done for the one PiP), account for DPR
  (the PiP is 1×), make no per-frame Zustand writes (none today) and prewarm
  pipelines. The resolvers already produce the pose a PiP needs.
