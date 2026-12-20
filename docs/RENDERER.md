# Renderer — WebGPU required

HarborGlow boots on **WebGPU only**. A failed adapter/device/canvas probe shows a blocking overlay and **does not** construct a `WebGLRenderer` or accept Three’s internal WebGL2 fallback. WebGL/R3F restore is a **later wave** — not a live toggle.

Game state (ships, crane, upgrades, Rapier, camera, music, weather, time-of-day) still lives in Zustand and is independent of the GPU probe.

## Boot probe

Before `<Canvas>` mounts, [`src/rendering/webgpuProbe.ts`](../src/rendering/webgpuProbe.ts) runs:

1. `navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })`
2. `adapter.requestDevice()` — **one device** for the whole session
3. `canvas.getContext('webgpu')` + `configure({ format, alphaMode: 'opaque', usage: RENDER_ATTACHMENT | COPY_SRC })` — the same surface Three configures on the harbor canvas (see [Canvas surface](#canvas-surface))
4. Optional trivial compute dispatch (recorded; does not hard-fail)

That device is passed into `WebGPURenderer({ device })` so Three does **not** call `requestDevice()` again (Chrome/Edge flake). gpu-chores (#193) adopt `backend.device` and never call `requestAdapter` / `requestDevice`.

Failed probe → [`WebGPUFatalOverlay`](../src/components/WebGPUFatalOverlay.tsx). No harbor canvas.

### Device lost

`device.lost` with `reason !== 'destroyed'` goes through one path, `reportWebgpuDeviceLost()` (idempotent — the probe's watcher and Three's `renderer.onDeviceLost` both route into it):

1. Republish the probe as `ok: false`, `reason: 'device-lost'`, `device: null`, `deviceLostMessage`
2. Notify `onWebgpuDeviceLost` listeners — `createGameRenderer` sets `_isDeviceLost`, stops the animation loop and `dispose()`s the renderer (R3F's unmount never calls `gl.dispose()`)
3. Dispatch `gpu-fatal` — `GameShell` unmounts `<Canvas>`

**Recovery (once per session).** On the first `gpu-fatal`, `GameShell` shows "Reconnecting to the GPU" (`data-testid="webgpu-recovering"`), waits 300 ms (driver resets take a moment), re-runs `runWebgpuBootProbe()` and, if it succeeds, remounts `<Canvas>` with a new `key`. The factory then builds a renderer on the new device; gpu-chores (`session.attach(gl)` on PostProcessing mount), the GPU ocean (`OceanFFTCompute`, per Water instance) and the particle layer all adopt the device on mount, so none of them keeps the dead one. Zustand state is untouched. A failed re-probe or a second loss shows the overlay ("GPU device lost") with a Reload button.

**Test double:** in screenshot mode, `window.harborglowDebug.forceDeviceLost()` calls `reportWebgpuDeviceLost({ reason: 'unknown' })` — the exact path a real loss takes, without destroying the device (a real `device.destroy()` reports `'destroyed'`, which is deliberately ignored). Unit coverage: `src/rendering/__tests__/webgpuProbe.test.ts`.

### `window.webgpuProbe`

Always published (success and failure):

```ts
{
  ok: boolean
  browser: { brand: string; version?: string; ua: string }  // Chrome vs Edge
  adapterInfo: { vendor?, architecture?, device?, description? } | null
  limits: Record<string, number> | null
  compute: 'not-run' | 'passed' | 'failed' | 'unsupported'
  reason: string | null  // no-gpu | adapter-null | requestDevice-rejected | configure-failed | webgl2-fallback | device-lost
  ignoredForceGl: boolean  // ?renderer=webgl / stored webgl preference — disabled this phase
  canvas?: { format: string; alphaMode: 'opaque' | 'premultiplied'; usage: number }  // validated surface
  deviceLostMessage?: string
}
```

Also: `getWebgpuProbe()` in module scope (includes the live `device` on success; not copied onto `window`).

## Force-GL flags (disabled this phase)

| Old switch | This phase |
|---|---|
| `?renderer=webgl` | Ignored (`ignoredForceGl: true`). Still WebGPU or hard-fail. |
| Leva **Renderer Backend** | Removed |
| `localStorage` `harborglow.renderer.preference=webgl` | Ignored; not written |

`parseRendererPreference()` always returns `'webgpu'`.

## Debug helpers (WebGPU session)

- **G** / `&wireframe=1` — scene-wide wireframe
- **F** / `&physicsDebug=1` — Rapier `<Debug />`
- `?screenshot=1` — exposes `window.harborglowDebug.captureCanvasPng()` (swapchain readback) and `.forceDeviceLost()`. Also still requests `preserveDrawingBuffer`, which is a WebGL-era flag and a WebGPU no-op
- `window.harborglowRenderer`, `<canvas>.dataset.renderer`

## Architecture (R3F + Three.js)

```
App.tsx (menu / loading)
  └─ GameShell
       ├─ runWebgpuBootProbe()          // before Canvas
       ├─ WebGPUFatalOverlay            // probe fail — no Canvas
       └─ <Canvas gl={createGameRenderer}>   // probed device only
            Physics / MainScene / diagnostics
```

Core files under `src/rendering/`:

- `webgpuProbe.ts` — adapter + device + configure + `window.webgpuProbe`
- `createRenderer.ts` — WebGPURenderer with probed `device`; throws on `webgl2-fallback`; disposes on device loss
- `canvasSurface.ts` — swapchain usage / alphaMode contract shared by probe, factory, readback
- `canvasReadback.ts` — `readScreenshotPixelsAsync` (COPY_SRC swapchain → RGBA8)
- `rendererConfig.ts` — preference always `webgpu`; screenshot / expose helpers
- `rendererState.ts` — diagnostics store
- `gpuChores/` — histogram / blur helpers; adopt-only device

## Context Options & Color Management

Every live renderer still goes through `configureRendererDefaults` (`src/rendering/rendererDefaults.ts`):

| Setting | Value |
|---|---|
| `THREE.ColorManagement.enabled` | `true` |
| `outputColorSpace` | `SRGBColorSpace` |
| `toneMapping` / `toneMappingExposure` | `ACESFilmicToneMapping` / `1.0` |
| `shadowMap.enabled` / `.type` | quality-preset driven |
| `setClearColor` | `0x0a0f14` |

### WebGPU Options Matrix (r183 asked-vs-honoured)
Three's `WebGPURenderer` does not currently support or exposes a different API for some WebGL context options:

| Option | Status |
|--------|--------|
| `device` | Honoured (passed from probe) |
| `canvas` | Honoured |
| `antialias` | Honoured |
| `alpha` | Honoured → swapchain `alphaMode` (`false` → `opaque`) |
| `preserveDrawingBuffer` | Ignored (use `readScreenshotPixelsAsync`) |
| `logarithmicDepthBuffer` | Honoured (passed through since the quality-tier work; default off) |
| `trackTimestamp` | Honoured when the probe was granted `timestamp-query` (`gpuTiming: true`) |
| `samples` | Only 0 or 4: r183 computes `samples \|\| antialias ? 4 : 0`; we drive MSAA through `antialias` |
| `stencil` | Ignored |
| `premultipliedAlpha` | Not read by Three; `resolveContextOptions` reports it as derived from `alpha` |

`depth: true` (god-rays / DOF / SSAO). `logarithmicDepthBuffer: false`.

### Canvas surface

**Decision: opaque harbor.** The harbor canvas is `alpha: false` → `alphaMode: 'opaque'`. HUD, menus and overlays are DOM layered above the canvas, so nothing needs the canvas itself to composite with the page. Three r183 derives `alphaMode` from `alpha` alone and never reads `premultipliedAlpha`, so `resolveContextOptions` no longer accepts it as an input: it reports `premultipliedAlpha === alpha` (i.e. `false`). If a future transparent overlay canvas is needed, it sets `alpha: true` and gets `premultiplied` — do not flip `premultipliedAlpha` alone. `createGameRenderer` warns if the probe validated a different `alphaMode` than the renderer will configure.

**Usage: `RENDER_ATTACHMENT | COPY_SRC`** (`HARBOR_CANVAS_USAGE`). Three's WebGPUBackend configures exactly this on the harbor canvas; the probe now configures the same so the boot check validates the surface we actually use. `COPY_DST` is not added: the post stack renders into its own targets and presents with a render pass, never copies into the swapchain.

### Screenshot readback

`readScreenshotPixelsAsync(renderer)` (`canvasReadback.ts`) returns `{ width, height, format, data }` — tightly packed RGBA8, top row first, alpha forced to 255 (opaque swapchain).

A WebGPU canvas texture is only valid until the task yields and the frame is presented; after that `getCurrentTexture()` returns a fresh, empty texture. So the helper encodes `copyTextureToBuffer` inside R3F's `addAfterEffect` tick (same rAF callback as the render) and only awaits `mapAsync`. It rejects with `CanvasReadbackError` when the swapchain lacks `COPY_SRC`, and times out (5 s) if no frame renders (`frameloop="demand"` with nothing invalidated).

Screenshot mode (`?screenshot=1`, `?preserveDrawingBuffer=1`, or a Playwright/headless UA) exposes it as `window.harborglowDebug.captureCanvasPng()`. `preserveDrawingBuffer` is still recorded in diagnostics but is a WebGL-era flag and does nothing under WebGPU.

## Post-Processing Contract

`src/scenes/PostProcessing.tsx` uses Three r183 TSL `RenderPipeline` + `pass` / `bloom` / optional `ssr` (not JSM `EffectComposer`). God-rays are a TSL radial-blur node sampling the scene-pass depth texture. Quality `low` skips the pipeline and uses the default R3F present. `supportsSSR` is true only when the WebGPU compute capability is present **and** the TSL SSR pass is constructed (high/cinema).

## GPU chores vs domain compute

Generic image helpers live in [`src/rendering/gpuChores/`](../src/rendering/gpuChores/)
(foundation **#193**). They are **not** ocean FFT or god-rays.

Rules:

1. **One device.** Probe owns `requestDevice()`. Helpers adopt `WebGPURenderer.backend.device`. After a **failed** probe they must not call `requestDevice()`.
2. **No dual-hot GL+WebGPU.** There is no GL scene this phase.
3. **`?no_gpu_compute=1`** kills gpuChores image helpers **and** forces the
   ocean FFT onto the CPU/WASM path (issue #219). God-rays keep their own gates.
4. Backend order: WebGPU (boot probe ok + compute probe `passed`) → WASM → JS.
5. Histogram readback is **256 bins** only.

Breadcrumbs: `window.harborglowRenderer.gpuChores`, `window.webgpuProbe`.

Domain compute users:

- **Ocean FFT** ([OCEAN_FFT.md](./systems/OCEAN_FFT.md)) adopts the probe device and runs
  raw WGSL.
- **GPU particles** ([PARTICLES.md](./systems/PARTICLES.md), #248) dispatch TSL kernels
  through `renderer.compute` on the renderer's own device, gated by
  `canUseGpuParticles()`. They also honour `?no_gpu_compute=1`, and add `?particles=0`.

`hasGpuFeature(name)` in `webgpuProbe.ts` reads the probe's `grantedFeatures`
(e.g. `float32-filterable`).

## three.js upgrade notes

Pinned: `three@0.183.1` / `@types/three@0.183.1`. Imports: `three/webgpu`, `three/tsl`.

`WebGPURenderer` still installs an internal `getFallback` → WebGL2. HarborGlow **rejects** that path after `init()` (`backend.isWebGPUBackend` required) and never returns it to R3F.

Hybrid GLSL/TSL materials remain the longer-term plan in [ADR 0001](./adr/0001-webgpu-tsl-vs-glsl-first.md); the **runtime** WebGL/R3F fallback is deferred (foundation **#194**).

### Bundle budget (`vendor-3d`)

| Metric | Budget |
|--------|--------|
| Soft ceiling (gzip) | **~1.1 MB** |
| Review gate | past **~1.25 MB** gzip needs a measured win |

## CI / Playwright

Headless Chromium + SwiftShader typically has **no WebGPU**. This phase:

- Menu tests still run
- After New Game, assert **fatal overlay** + `window.webgpuProbe.ok === false` (`e2e/webgpu-probe.spec.ts`)
- Harbor overview / wireframe pixel snapshots are **skipped** by decision — [ADR 0002](./adr/0002-harbor-visual-review-without-gpu-ci.md): human visual review is mandatory on `src/scenes/**` until a WebGPU runner lands
- Do not pin `?renderer=webgl` to “still look like a harbor”

## Quality tiers

[`src/rendering/qualityTiers.ts`](../src/rendering/qualityTiers.ts) is the one table from preset to every render budget: dpr cap, MSAA, shadow type, post pipeline (bloom + god rays + grade), SSR, god-ray samples, particle and laser budgets, ocean FFT size, water segments, rig light slots. `PARTICLE_BUDGET`, `LASER_BUDGET`, `OCEAN_FFT_SIZE_BY_QUALITY`, `shadowQualityForPreset`, PostProcessing and Water read it; add a new per-preset number there, not as another `Record<QualityPreset, …>`.

| | low | medium | high |
|---|---|---|---|
| dpr cap | 1 | 1.5 | 2 |
| MSAA | 0 | 4 | 4 |
| shadows | basic | pcf | soft |
| post (bloom/rays/grade) | off | on | on |
| SSR | off | off | on |
| particles | 30k | 100k | 250k |
| ocean FFT | Gerstner | Gerstner | 128² |
| rig light slots | 4 | 8 | 16 |

Canvas dpr = `min(devicePixelRatio, tier.dprCap) × renderScale` (`resolveCanvasDpr`), re-read when the window moves to another display. MSAA is fixed when the renderer is created, so it follows the player's choice (auto → high) and applies from the next Canvas mount, never from an adaptive step.

### Quality mode and adaptive quality

The store keeps two fields: `qualityMode` (the player's choice: `auto`, `low`, `medium`, `high`; persisted in the save, survives New Game) and `qualityPreset` (what everything renders at). Settings → Graphics sets the mode.

- An explicit preset pins `qualityPreset` and `renderScale = 1`. `applyAdaptiveQuality` is a no-op, so nothing overrides it.
- `auto` starts at `high`. [`AdaptiveQualityDriver`](../src/rendering/AdaptiveQualityDriver.tsx) feeds wall frame time and GPU time into [`AdaptiveQualityController`](../src/rendering/adaptiveQuality.ts), which walks the ladder `high@1 → high@0.85 → high@0.7 → medium@0.7 → low@0.7 → low@0.5`: resolution first, then effects.
- Down: smoothed load above 1.12 × 16.7 ms for 2 s. If GPU time shows the frame is CPU-bound (< 0.55 × budget), it holds instead: fewer pixels would not help.
- Up: GPU time under 0.7 × budget for 4 s. Without timestamp queries, wall time cannot show headroom (vsync), so it probes up after 20 s of steady frames and doubles that wait (up to 8×) whenever a probe is undone within 8 s.
- 3 s cooldown after every change and at start (shader compiles hitch); samples over 250 ms (tab hidden, debugger) are ignored.
- Not mounted in screenshot mode: visual specs need a fixed tier.

Tests: `src/rendering/__tests__/adaptiveQuality.test.ts`, `qualityTiers.test.ts`, `src/store/__tests__/persistence.test.ts` ("graphics quality mode").

## GPU timing

`createGameRenderer({ gpuTiming: true })` sets `trackTimestamp` when the probe was granted `timestamp-query`. [`GpuTimingMonitor`](../src/rendering/GpuTimingMonitor.tsx) then resolves the render and compute query pools every frame (one resolve in flight; Three's pool overflows and warns if nobody resolves) into [`gpuTiming.ts`](../src/rendering/gpuTiming.ts): last render ms, last compute ms and a smoothed total. FrameBudgetMonitor shows a `gpu` line and puts `gpuMs` / `gpuRenderMs` / `gpuComputeMs` in its snapshot. Values lag one or two frames (async buffer map). Chrome quantises timestamps to 100 µs unless started with unsafe WebGPU features.

## Rig lights

Each installed rig used to mount its own `<pointLight>`. In the WebGPU renderer the light list is part of every lit material's cache key, so each install (and each ship sailing out of view, which hides its lights) changed the light set and recompiled materials, and forward shading cost grew with every rig.

Now a rig only submits its light each frame (`submitRigLight` in [`rigLightPool.ts`](../src/scenes/lightRigs/rigLightPool.ts): world position, cue-tinted colour, music-driven intensity; 0 when its ship is hidden). [`RigLightPool`](../src/scenes/lightRigs/RigLightPool.tsx) owns a fixed set of point lights (capacity = the player's tier's `maxDynamicLights`, auto → 16) and gives the lit slots (the current tier's count) to the strongest rigs near the camera. A rig that keeps its light keeps its slot; held rigs get a 1.3× score bonus so near-ties do not swap every frame; a slot that changes rig fades in over ~80 ms. Unused slots sit at intensity 0. Installing a rig changes data, never the light count. Adaptive steps change only how many slots are lit.

### Measuring (needs the reference GPU)

```bash
npm run build && npm run preview -- --port 4173
npm run bench:lights -- --url http://localhost:4173/ --quality high
npm run bench:lights -- --url http://localhost:4173/ --quality high --lighting tiled
```

[`scripts/bench-rig-lights.mjs`](../scripts/bench-rig-lights.mjs) spawns 1 and then 3 fully rigged ships (3 also starts the festival) and prints mean/p95 GPU ms (timestamp queries) and wall frame ms per scenario. Software adapters (SwiftShader) are not a baseline. Record the numbers here.

| Scenario | Lighting | GPU ms mean / p95 | Frame ms mean / p95 |
|---|---|---|---|
| 1 ship rigged, high | forward pool | _not yet measured_ | |
| 3 ships rigged + festival, high | forward pool | _not yet measured_ | |
| 3 ships rigged + festival, high | tiled | _not yet measured_ | |

`?lighting=tiled` swaps in three's `TiledLighting` (`three/addons/lighting/TiledLighting.js`, r183): a compute pass bins point lights into 32 px screen tiles (at most 8 lights per tile) and lit materials read only their tile's lights. It is an evaluation flag only: it handles point lights only (spot/directional/hemisphere stay on the forward path), sizes its tile grid from the drawing buffer, so the off-screen dashboard and reflection passes need checking, and costs one compute dispatch per rendered view. Make it the default only if the bench shows a win with the ~40 hand-placed scene point lights plus the pool.

## Related Files

- `src/rendering/webgpuProbe.ts`, `createRenderer.ts`, `canvasSurface.ts`, `canvasReadback.ts`, `gpuChores/`
- `src/rendering/qualityTiers.ts`, `adaptiveQuality.ts`, `AdaptiveQualityDriver.tsx`, `gpuTiming.ts`, `GpuTimingMonitor.tsx`
- `src/scenes/lightRigs/rigLightPool.ts`, `RigLightPool.tsx`, `scripts/bench-rig-lights.mjs`
- `src/components/WebGPUFatalOverlay.tsx`
- `src/GameShell.tsx`
- `e2e/webgpu-probe.spec.ts`

---

Last updated: 2026-12 (quality tiers, adaptive quality, GPU timing, rig light pool, one-shot device-loss recovery).
Previously: 2026-09 (canvas surface COPY_SRC + opaque, screenshot readback, device-lost disposal; ADR 0002).
Earlier: 2026-08 (WebGPU-required boot probe #194; gpu-chores one-device #193).
WebGL/R3F fallback deferred.
