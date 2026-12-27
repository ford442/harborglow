# HarborGlow - Agent Documentation

## Project Overview

HarborGlow is a 3D browser-based crane-operator simulation built with React, Three.js, and TypeScript. Players spawn ships into a living harbor, operate a physics-based gantry crane to install light upgrades at attachment points, and trigger synchronized procedural music with lyrics when a vessel is fully upgraded. The project has evolved from a simple three-ship prototype into a feature-rich harbor simulation with eight vessel types, training modules, economy and reputation systems, dynamic weather and wildlife, sea events, multiview camera dashboards, tiered control booth themes, a day/night cycle, tugboat operations, and moon phases.

### Core Gameplay Loop
1. Spawn a ship from the harbor menu.
2. Use the crane to position the spreader near attachment points.
3. Install light rigs on each attachment point.
4. When all upgrades are installed, a band-reveal cinematic plays, music starts, and the spectator drone orbits the ship.

### Living Fleet
Ships automatically depart after 45–90 seconds, sail away (hidden), and return to dock after ~10 seconds. The fleet cycles continuously in sandbox mode.

### Tugboat Operations
The game includes an alternate operation mode where players control a tugboat to assist distressed ships, adding a secondary gameplay layer beyond crane operation.

## Technology Stack

| Category | Technology | Version |
|----------|------------|---------|
| Framework | React | ~19.2.8 |
| Language | TypeScript | ~5.9.3 |
| Build Tool | Vite (rolldown) | ^8.3.0 |
| 3D Rendering | @react-three/fiber | ^9.7.0 |
| 3D Helpers | @react-three/drei | ^10.7.8 |
| 3D Physics | @react-three/rapier | ^2.2.0 |
| 3D Core | three | 0.183.1 |
| 3D Stdlib | three-stdlib | ^2.36.1 |
| Audio | in-tree WASM AudioWorklet (`src/systems/audio/`) | — |
| State Management | zustand | ^4.4.7 |
| Debug UI | leva | ^0.10.1 |
| Styling | Tailwind CSS | ^3.4.19 |
| CSS Processing | PostCSS + Autoprefixer | ^8.5.6 / ^10.4.27 |
| Linting | ESLint + typescript-eslint | ^9.39.4 / ^8.59.2 |
| Bundle Analysis | rollup-plugin-visualizer | ^5.12.0 |
| Minification | terser | ^5.46.1 |

## Renderer (WebGPU required)

The app is **WebGPU-only at boot** (Three.js `WebGPURenderer` + R3F). A failed adapter/device/canvas probe shows a blocking overlay and does **not** start WebGL as the scene renderer. Force-GL URL flags (`?renderer=webgl`), Leva backend switching, and a stored `webgl` preference are **disabled this phase**. WebGL/R3F restore is a later wave.

**Boot probe** (`src/rendering/webgpuProbe.ts`):
1. `requestAdapter` + `requestDevice` + canvas `configure` (one device)
2. Optional trivial compute (recorded; not a hard-fail)
3. `window.webgpuProbe` — `{ ok, browser, adapterInfo, limits, compute, reason, ignoredForceGl }`

Work that is pointless without WebGPU (ship-model preloads) gates on `hasWebgpuAdapter()` in the same file: adapter request only, no device, never publishes `window.webgpuProbe`. Don't start those fetches before it resolves.

**Debug helpers** (WebGPU session):
- `G` — wireframe overlay on all meshes
- `F` — Rapier `<Debug />` collider visualization
- `window.webgpuProbe`, `window.harborglowRenderer`, `<canvas>.dataset.renderer`

See:
- `docs/RENDERER.md` — probe, hard-fail overlay, deferred WebGL
- `src/rendering/` — `webgpuProbe.ts`, `createRenderer.ts`, gpu-chores (adopt-only device)
- `src/GameShell.tsx` — probe before Canvas
- `src/components/WebGPUFatalOverlay.tsx`

When adding graphics work, target WebGPU. Do not add a silent GL rescue.

## Build and Development Commands

```bash
# Install dependencies
npm install

# Start development server (host: 0.0.0.0, port: 5173)
npm run dev

# Type-check and build for production (outputs to dist/)
npm run build

# Build and open bundle visualizer
npm run build:analyze

# Run ESLint
npm run lint

# Run ESLint with auto-fix
npm run lint:fix

# Playwright E2E + visual regression (WebGL2 / software rasterizer; build first)
npm run build
npm run test:e2e:install   # once per machine / CI image
npm run test:e2e

# Refresh visual baselines after intentional rendering changes
npm run test:e2e:update

# Smoke test: check git status, grep TODO/FIXME, then run build
npm run heartbeat

# Preview production build locally
npm run preview
```

### Build Output Details
- Production build is output to `dist/`.
- Vite handles TypeScript compilation and bundling.
- Static assets from `public/` are copied to `dist/`.
- `base: './'` in `vite.config.ts` enables relative-path deployment.
- Manual chunk splitting creates:
  - `vendor-3d-core` / `vendor-3d-webgpu` / `vendor-3d-post` / `vendor-3d-rapier` — three, its WebGPU/TSL modules, the post stack and rapier, split so the WebGPU half is not pulled in eagerly
  - `MainScene` — lazy-loaded scene chunk (~188 KB raw / ~49 KB gzip)
- React, React-DOM, Leva, and Zustand are intentionally kept in the main bundle to avoid `__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED` errors.
- Terser drops `console.log` and `debugger` in production (`passes: 2`).
- Sourcemaps are generated only in development mode.

### Recent Bundle Metrics (measured 2026-09-14)
| Chunk | Raw | gzip | Budget (gzip) | Headroom |
|-------|-----|------|---------------|----------|
| vendor-3d-rapier | 2,207 kB | 822 kB | 900 kB | 9% |
| vendor-3d-core | 1,188 kB | 327 kB | 600 kB | 45% |
| vendor-3d-webgpu | 605 kB | 170 kB | 600 kB | 72% |
| GameShell | 436 kB | 127 kB | 600 kB | 79% |
| MainScene (lazy) | 316 kB | 88 kB | 600 kB | 85% |
| index | 284 kB | 79 kB | 200 kB | 61% |
| vendor-react | 187 kB | 58 kB | — | — |
| vendor-3d-post | 12 kB | 3.5 kB | 600 kB | 99% |
| index.css | 36 kB | 8 kB | 200 kB | 96% |
| **All `assets/` JS+CSS** | **5,398 kB** | **1,722 kB** | — | — |

First-load profiles (what `check:bundle` gates):

| Profile | Raw | gzip | Budget | Headroom |
|---------|-----|------|--------|----------|
| `menu-eager` (index + vendor-react + css) | 506 kB | 145 kB | 400 kB | 64% |
| `game-initial` (GameShell + vendor-3d-core + MainScene) | 1,940 kB | 542 kB | 580 kB | **7%** |

`game-initial` (7% headroom) and `vendor-3d-rapier` (9%) are the two budgets that
actually bind; the per-chunk 600 kB ceilings on `vendor-3d-post` (3.5 kB) and
`MainScene` (88 kB) cannot fire and are decorative. `dist/` totals **15.85 MB** on
disk, of which **9.54 MB is `audio/`** — unbudgeted, and currently two byte-identical
5 MB MP3s (see `public/audio/README.md`). Models total 0.87 MB against the GLB
budgets in `scripts/check-glb-size.mjs` (largest: `lng_carrier.glb`, 115 kB gzip
against an 800 kB stretch budget).

## Project Structure

```
src/
├── components/              # React UI components (~42 files)
│   ├── MainMenu/            # Menu modals, buttons, styles, types
│   │   ├── CreditsModal.tsx
│   │   ├── HowToPlayModal.tsx
│   │   ├── MenuButton.tsx
│   │   ├── Modal.tsx
│   │   ├── SettingsModal.tsx
│   │   ├── index.ts
│   │   ├── modalStyles.ts
│   │   ├── styles.ts
│   │   └── types.ts
│   ├── controls/            # Crane input handling
│   │   ├── JoystickControl.tsx
│   │   └── useCranePhysics.ts
│   ├── dashboard/           # Monitor feeds and telemetry
│   │   ├── Arctic360Cam.tsx
│   │   ├── DownwardSpreaderCam.tsx
│   │   ├── HeatedWindow.tsx
│   │   ├── MonitorFeed.tsx
│   │   ├── SystemStatusMonitor.tsx
│   │   ├── TelemetryGraph.tsx
│   │   ├── ThermalCam.tsx
│   │   ├── TwistlockCam.tsx
│   │   ├── WeatherMonitor.tsx
│   │   └── WinchCam.tsx
│   ├── hud/                 # Heads-up display elements
│   │   ├── CameraMultiviewControls.tsx
│   │   ├── CraneControlIndicators.tsx
│   │   ├── HotkeyHints.tsx
│   │   ├── MissionHUD.tsx
│   │   ├── ModeToggle.tsx
│   │   ├── RewardAnimation.tsx
│   │   ├── ShipStatusPanel.tsx
│   │   ├── TimeDisplay.tsx
│   │   ├── TopBar.tsx
│   │   ├── TugboatHUD.tsx
│   │   ├── WaveHeightDebug.tsx
│   │   ├── index.ts
│   │   └── styles.ts
│   ├── AttachmentSystemManager.tsx
│   ├── CraneControls.tsx
│   ├── CraneDashboard.tsx
│   ├── CreditFeedback.tsx
│   ├── DesignSystem.ts      # Shared glassmorphism / cyber styles
│   ├── DynamicEventNotifier.tsx
│   ├── ErrorBoundary.tsx
│   ├── HUD.tsx              # Main HUD container
│   ├── InstallationFeedback.tsx
│   ├── InteractiveFeedback.tsx
│   ├── LoadingScreen.tsx
│   ├── LyricsDisplay.tsx
│   ├── MainMenu.tsx
│   ├── OperatorCabin.tsx
│   ├── ReputationPanel.tsx
│   ├── ShipSpawner.tsx
│   ├── ShipVersionDisplay.tsx
│   ├── TrainingHUD.tsx
│   ├── TrainingMode.tsx
│   ├── UpgradeMenu.tsx
│   ├── VisualFeedback.tsx
│   └── WebGPUFatalOverlay.tsx
│   src/rendering/              # WebGPU-required renderer (probe, createRenderer, gpu-chores)
│       ├── webgpuProbe.ts
│       ├── createRenderer.ts
│       ├── rendererConfig.ts
│       ├── rendererState.ts
│       ├── WireframeDebug.tsx
│       ├── RendererDiagnosticsMonitor.tsx
│       └── index.ts
├── scenes/                  # R3F 3D scene components
│   ├── AttachmentPoint.tsx
│   ├── AudioReactiveLightShow.tsx
│   ├── ControlBooth.tsx
│   ├── Crane.tsx
│   ├── CraneCable.tsx
│   ├── DistressedShip.tsx
│   ├── DistantShipQueue.tsx
│   ├── Dock.tsx
│   ├── FoamSystem.tsx
│   ├── GlobalIllumination.tsx
│   ├── HolographicUI.tsx
│   ├── LightFlareSystem.tsx
│   ├── MainScene.tsx        # Scene composition (lazy-loaded)
│   ├── OnDockRail.tsx
│   ├── PostProcessing.tsx
│   ├── ProceduralShip.tsx   # Blueprint-driven procedural ships
│   ├── SeaBirds.tsx
│   ├── SeaEvents.tsx
│   ├── Ship.tsx             # Ship rendering (procedural + GLB fallback)
│   ├── Tugboat.tsx
│   ├── TugboatTargetShip.tsx
│   ├── UnderwaterCamera.tsx
│   ├── VolumetricLighting.tsx
│   ├── Water.tsx            # **Sole water authority** (Gerstner + WaveSystem + quality tiers)
│   └── Wildlife.tsx
│   # Archived parallel stacks → scripts/archive/scenes/ (FFTOcean, PBRWater, InteractiveWater, ExperimentalTech, MonitorMinimalExample, MultiviewSystem)
├── store/                   # State management (domain slices — see docs/STORE.md)
│   ├── useGameStore.ts      # create() + composition + selectors + save subscription (~85 lines)
│   ├── gameStoreTypes.ts    # canonical GameState types + defaultState + persistence projection
│   ├── sliceTypes.ts        # compile-time slice ownership guard
│   └── slices/              # ships, crane, camera, environment, economy, ops, session
├── systems/                 # Game logic singletons (~34 files)
│   ├── StormSystem.ts
│   ├── WaveSystem.ts
│   ├── ambientSoundSystem.ts
│   ├── attachmentSystem.ts  # Crane-to-ship attachment logic
│   ├── audioVisualSync.ts
│   ├── cameraSystem.ts
│   ├── cinematicSystem.ts
│   ├── craneSoundSystem.ts
│   ├── dynamicEventSystem.ts
│   ├── economySystem.ts     # Harbor Credits / shop logic
│   ├── eventSystem/         # Event helpers and configs
│   │   ├── HarborEventSystem.ts
│   │   ├── eventConfigs.ts
│   │   ├── index.ts
│   │   ├── speciesData.ts
│   │   └── types.ts
│   ├── introMusicSystem.ts
│   ├── lightingSystem.ts    # Beat-synced lighting
│   ├── moonSystem.ts
│   ├── musicSystem.ts       # re-export of music/ (MusicSystem, synth chains)
│   ├── performanceSystem.tsx
│   ├── reputationSystem.ts
│   ├── seaEventsSystem.ts
│   ├── sequencerSystem.ts
│   ├── shipSpawner.ts       # Ship factory with attachment points
│   ├── soundEffects.ts
│   ├── swaySystem.ts        # Ship sway physics
│   ├── techSystem.ts
│   ├── timeSystem.ts
│   ├── trafficSystem.ts
│   ├── trainingSystem.ts    # Training module definitions (~772 lines)
│   ├── weatherSystem.ts     # Weather state machine
│   └── wildlifeSystem.ts
├── shaders/                 # Custom shaders
│   └── lightShowNodes.ts    # God-ray shader + TSL fallback
├── types/                   # Type definitions
│   ├── CameraPreset.ts      # Dashboard camera presets
│   └── ShipBlueprint.ts     # Blueprint registry loader (ships.json)
├── utils/                   # Utilities
│   └── storage_manager.ts   # localStorage persistence wrapper
├── hooks/                   # Custom React hooks
│   ├── useCameraTransition.ts
│   └── useScreenShake.ts
├── blueprints/              # Procedural definitions
│   └── ships.json           # Ship geometry blueprints (8 vessels)
├── App.tsx                  # Root app component
├── App.css
├── main.tsx                 # Entry point
└── index.css                # Global styles + crane dashboard CSS

public/
├── models/                  # Hero GLB hulls (cruise/container/tanker) + procedural fallback for other types
│   ├── cruise_liner.glb
│   ├── container_vessel.glb
│   └── oil_tanker.glb
├── audio/                   # Audio assets (intro MP3s, etc.)
├── wasm/                    # C++→WASM DSP binaries (when built)
└── vite.svg

docs/
├── plans/                   # Implementation plans
├── research/
│   ├── DAY_NIGHT_CYCLE.md
│   ├── EXPERIMENTAL_PORT_TECH.md
│   ├── MOON_PHASES.md
│   └── REAL_DOCK_CAMERA_SYSTEMS.md
└── systems/
    ├── ECONOMY_SYSTEM.md
    └── WEATHER_AND_SWAY.md

research/                    # External research notes for agent swarm
├── SWARM_STATUS.md
├── SYNTHESIS.md
├── marine_biology.md
├── maritime_operations.md
├── meteorology.md
├── naval_architecture.md
├── port_geography.md
└── specialized_vessels.md

Root files:
├── .github/
│   ├── workflows/
│   │   └── copilot-setup-steps.yml  # Playwright MCP setup workflow
│   ├── copilot-instructions.md
│   └── playwright-mcp.json
├── deploy.py                # Python SFTP deployment script
├── scripts/archive/           # One-shot codemods from Apr 2026 refactor (see README)
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tsconfig.node.json
├── tailwind.config.js
├── postcss.config.js
├── eslint.config.js
└── .gitignore
```

## Code Organization Patterns

### State Management (Zustand)
- Game state is composed from **domain slices** in `src/store/slices/`; see [docs/STORE.md](docs/STORE.md).
- `useGameStore.ts` (~85 lines) wires slices together and owns the **one** `subscribe → scheduleSave` path.
- `gameStoreTypes.ts` is the single canonical type module; `sliceTypes.ts` enforces action ownership at compile time.
- Store includes: ships, upgrades, crane kinematics, camera modes, weather, wildlife, harbor events, training progress, reputation, **Harbor Credits wallet** (`harborCredits`), booth tier, time of day, sea events, operation mode (crane/tugboat), tugboat state, wave params, wind state, and attachment system config.
- Auto-persistence to `localStorage` via `storage_manager.ts` with a debounced save triggered by `.subscribe()`.
- Save data: key `harborglow-save-v4`, `SAVE_VERSION` 4. Loads run the migration ladder (`migrations` in `storage_manager.ts`; v3 → v4 merges `money` into `harborCredits`) and the valibot check in `src/schemas/saveGame.ts`. An unreadable save is kept as `harborglow-save-backup-<ts>`, never overwritten. A version bump needs a migration and a fixture — see docs/STORE.md "Save versions".
- Derived-state selectors (`selectCurrentShip`, `selectShipUpgrades`, `selectUpgradeProgress`, `selectIsShipFullyUpgraded`) are exported as plain functions.

### 3D Component Patterns
- All 3D components use `@react-three/fiber` JSX syntax.
- Physics bodies use `@react-three/rapier` `RigidBody` components.
- `useFrame` drives per-frame animations (ship bobbing, crane trolley, drone orbit, sway).
- `useMemo` caches expensive objects (geometries, materials, fog).
- `MainScene.tsx` is lazy-loaded with a `Suspense` fallback inside `App.tsx`.
- Ships are procedurally generated from `ships.json` blueprints; a colored box impostor is used as a LOD fallback at distance.

### System Singletons
- `MusicSystem`, `LightingSystem`, `WeatherSystem`, `SwaySystem`, `TrainingSystem`, `EconomySystem`, `ReputationSystem`, `TrafficSystem`, `WildlifeSystem`, `SeaEventsSystem`, `HarborEventSystem`, `TimeSystem`, `MoonSystem`, etc. are ES6 classes or objects instantiated as module-level singletons.
- Some systems expose React hooks (e.g., `useCameraTransition`, `useAudioVisualSync`) that subscribe to internal listeners.

### System Bootstrap (living-harbor tick registry)
- Per-frame singleton updates are **not** called directly from `MainScene` `useFrame`. They register in `src/systems/bootstrap/mainSceneSystems.ts` and tick via `systemRegistry.tick(...)`.
- `useMainSceneSystemBootstrap()` (from `src/systems/bootstrap/modeLifecycle.ts`) runs `startAll` on mount, `stopAll` on unmount, and syncs group pause rules on operation/training/mission transitions.
- **To add a new ambient system:** register it in `mainSceneSystems.ts` with an explicit `order` and `groups` entry; see [docs/systems/SYSTEM_BOOTSTRAP.md](docs/systems/SYSTEM_BOOTSTRAP.md) for the ordered table and pause rules.

### Audio Architecture
- Audio runs on `audioRuntime` (WASM AudioWorklet, shared-memory ring buffers) — see `docs/systems/AUDIO.md`. There is no Tone.js; `src/test/__tests__/audioSetup.test.ts` fails if `tone` is imported or re-added.
- `MusicSystem` (`music/MusicSystem.ts`) is a singleton. Each ship type has instruments + bus effects (declared in its `src/ships/definitions/<type>.ts`, built by `music/musicSynthChains.ts`) played on the shared beat `transport` (`audio/transport.ts`), clocked by sim time.
- Lyrics are arrays of `{ time: 'bars:beats', text }` compared against `transport.beats`.
- BPM is globally adjustable; climax mode temporarily boosts BPM and volume.
- Additional audio layers: `ambientSoundSystem.ts`, `craneSoundSystem.ts`, `audioVisualSync.ts`, `introMusicSystem.ts`.
- Audio requires user interaction to start (browser autoplay policy). A click/keydown listener in `App.tsx` calls `audioRuntime.resume()`.

### Ship Upgrades & Attachment Points
- Ships have `attachmentPoints` derived from blueprint `parts`.
- `attachmentSystem.ts` calculates distance from crane spreader to each point.
- States cycle through: `available | hovered | snapping | installing | installed`.
- When within `installDistance` and `twistlockEngaged`, the upgrade is installed into the Zustand store.
- Completion triggers a band-reveal cinematic, music start, and spectator drone camera.

### Design System
- `src/components/DesignSystem.ts` exports shared glassmorphism constants (`GLASSMORPHISM`), typography (`TYPOGRAPHY`), animations (`ANIMATIONS`), ship color palettes (`SHIP_COLORS`), and utility functions (`createGlassPanelStyles`, `createButtonStyles`, `createProgressRingStyles`, `injectDesignSystem`).
- Components heavily rely on inline `React.CSSProperties` objects with `Style` suffix naming (e.g., `containerStyle`).

## Development Conventions

### File Naming
- Components: `PascalCase.tsx` (e.g., `ShipSpawner.tsx`).
- Utilities / systems: `camelCase.ts` (e.g., `musicSystem.ts`).
- Store hooks: `camelCase` with `use` prefix (e.g., `useGameStore.ts`).

### Component Structure
- One component per file, default export.
- Props interfaces defined at the top of the file.
- Inline styles used for dynamic values.
- CSS-in-JS objects named with `Style` suffix (e.g., `containerStyle`).

### Comments
- File headers use `// === TITLE ===` format.
- Section separators use `// -------------------------------------------------------------------------`.
- JSDoc comments for public functions.

### TypeScript Configuration
- `strict: true`
- `moduleResolution: bundler`
- `jsx: react-jsx`
- `noUnusedLocals: true` and `noUnusedParameters: true`
- `noImplicitOverride: true`
- `noFallthroughCasesInSwitch: true`
- `target: ES2022`
- `isolatedModules: true`

### ESLint Rules
- Config: `eslint.config.js` (ESLint 9 flat config; `.eslintrc.json` removed)
- Extends: `eslint:recommended`, `@typescript-eslint/recommended`, `react-hooks/recommended`
- `@typescript-eslint/no-explicit-any`: **off**
- `@typescript-eslint/no-unused-vars`: **off**
- `@typescript-eslint/ban-ts-comment`: **error** — blocks `@ts-nocheck` and `@ts-ignore`; `@ts-expect-error` allowed only with a ≥10-char description (prevents hiding duplicate declarations from `tsc`, see #114)
- `@typescript-eslint/no-redeclare`: **error**
- `react-refresh/only-export-components`: **warn**
- Ignores: `dist`

### Recent Cleanup
- Commit `3674266c` addressed React hook dependency arrays and converted mutable `let` declarations to immutable `const`s across several files (codemods now in `scripts/archive/`).
- As of April 2026, there are **zero** `TODO` or `FIXME` comments remaining in `src/`.

## Testing Strategy

**Vitest** is configured (`npm test`) with store, system, and integration smoke tests.

### Smoke Test
- `npm run heartbeat` runs `git status`, a TODO/FIXME grep, `npm run build`, and `npm test`.
- Recent heartbeat runs: build succeeds (~1760 modules), **338/338** Vitest tests pass (25 files), 0 TODO/FIXME in `src/`.

### Manual Testing Checklist
1. Spawn each ship type and verify unique appearance.
2. Install all upgrades on a ship and verify music starts.
3. Verify lyrics sync with music.
4. Check spectator drone activates after completion.
5. Test day/night cycle affects lighting.
6. Verify the WebGPU fatal overlay appears when the boot probe fails (`window.webgpuProbe`).
7. Test `G` (wireframe) and `F` (physics debug) on a real WebGPU session. Force-GL URL flags are disabled this phase.
8. Test training module flow (open hub, start module, complete, return).
9. Verify save/load persistence across page reloads.
10. Test tugboat mode toggle and tugboat HUD.
11. Verify moon phase display in time system.
12. **Playwright E2E (local):** `npm run build && npm run test:e2e` — menu → New Game → WebGPU probe overlay on SwiftShader (no GL harbor). Harbor pixel snapshots are deferred until WebGL restore or a WebGPU CI runner. See `e2e/webgpu-probe.spec.ts`.

### Rapier RigidBody and the ship-spawn spec (#274)
- **Import `RigidBody` from `src/scenes/physics/SafeRigidBody`, never from `@react-three/rapier`** (`no-restricted-imports`; other rapier exports are fine). Rapier 2.2 applies every prop whose key is present, so `enabledRotations={undefined}` crashed late-mounted bodies (PR #273). The wrapper drops `undefined`-valued keys (not `null`/`false`). Limitation: a prop going from a value to `undefined` keeps its old value in rapier.
- With `?screenshot=1` only, `window.harborglowDebug` also has `shipTypes()`, `spawnShip(type)` → `{ id, name }`, `shipCount()`, `setOperationMode('crane'|'tugboat')`, `removeShip(id)`, `startFestival()`, `installCurrentShipUpgrades()`.
- `e2e/ship-spawn.spec.ts` spawns every ship type, switches modes and removes a ship, asserting no `error-boundary` testid and no `is not iterable` console error. `PLAYWRIGHT_WEBGPU=1` enables it; `PLAYWRIGHT_FESTIVAL=1` (plus `PLAYWRIGHT_WEBGPU=1`) adds the festival act-2 leg (~10 min). It skips in CI: run it on a GPU machine before touching `Ship.tsx`, `harborFestival.ts`, or the rapier version.

## Deployment

The project includes a Python deployment script (`deploy.py`) that zips `dist/` and uploads it
as a single bundle to a Contabo storage manager over HTTPS:

```bash
# Build first, then deploy
npm run build
export DEPLOY_TOKEN="your_long_token_from_vps_env"
python deploy.py
```

`python deploy.py --dry-run` lists exactly what would be uploaded and sends nothing. It needs no
token, so it is the safe way to inspect a bundle. A real run refuses to start when `DEPLOY_TOKEN`
is unset rather than building and sending an archive the server will reject.

**Preferred path: the `Deploy` workflow** (`.github/workflows/deploy.yml`, Actions → Deploy →
Run workflow). It is manual-only, builds the chosen ref the same way `gate-build` does, and is a
dry run by default. Untick `dry_run` for a real upload; that needs the `DEPLOY_TOKEN` repository
secret (Settings → Secrets and variables → Actions). After a real upload the job probes
`https://test.1ink.us/harborglow/` and fails unless the page answers 200, the served `index.html` is
byte-identical to the one just built, COOP is `same-origin`, COEP is `require-corp` or
`credentialless`, and a hashed asset referenced by the page resolves. Do not
commit helper scripts that pull, `add .`, commit and push in one go (the old `git.sh`); every change
to `main` goes through a PR and `merge-gate`.

**Deployment Configuration** (in `deploy.py`):
- Target: `https://storage.noahcohn.com/api/deploy/harborglow/bundle`
- Local source: `dist/`
- Auth: `DEPLOY_TOKEN` env var (sent as `X-Deploy-Token` header); no token is hardcoded in the script.
- Dotfiles under `dist/` are not published (Vite copies `public/models/.gitkeep` verbatim).

### Required hosting headers

The WASM audio engine runs in an AudioWorklet over `SharedArrayBuffer`, which the browser only
grants to a **cross-origin isolated** document. The host must send, on at least `index.html`:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

`vite.config.ts` sets these (plus `Cross-Origin-Resource-Policy: same-origin`) for both `npm run
dev` and `npm run preview`, so local runs match production. `require-corp` is safe here because
every runtime asset is same-origin — the last third-party fetch, the gstatic Draco decoder, was
removed with the Draco assets. Re-introducing any cross-origin asset means either serving it with
`Cross-Origin-Resource-Policy: cross-origin` or moving to `Cross-Origin-Embedder-Policy:
credentialless`.

**Without the headers the app still loads and plays**, but `AudioRuntime` silently takes its
native-oscillator fallback path (`src/systems/audio/AudioRuntime.ts`, the `supportsShared` gate):
no WASM DSP, no shared-memory ring, degraded analysis. It does not warn, so a host misconfiguration
is invisible — check `crossOriginIsolated === true` in the console after any hosting change.

Subpath hosting works: `base: './'` plus relative asset URLs (`MODEL_BASE = './models'`,
`import.meta.env.BASE_URL` for `wasm/`, `new URL('./worklet/…', import.meta.url)` for the worklet)
resolve against the document, so the whole app can live at `/harborglow/`. It must be served with
a **trailing slash** — at `/harborglow` with no slash, relative URLs resolve against `/` and every
asset 404s. Most static hosts redirect to add it; confirm yours does.

**Security Note**: Never hardcode `DEPLOY_TOKEN` (or any credential) back into `deploy.py` — always read it
from the environment. The old Paramiko/SFTP-based `deploy_old.py` (with a hardcoded plaintext password) has
been removed.

## GitHub Actions

- `.github/workflows/ci.yml`: **Merge gates** on PRs and pushes to `main` — see [CI merge gates](#ci-merge-gates) below.
- `.github/workflows/wasm-rebuild.yml`: **The only sanctioned producer of committed `public/wasm/**`** — see [Committed WASM: never build it locally](#committed-wasm-never-build-it-locally). `workflow_dispatch` with one input, `branch`. Installs the emsdk release that `ci.yml` pins (read via `node scripts/emsdk-pin.mjs`, not duplicated), runs `npm ci && npm run build:wasm && make -C cpp test && npm run check:wasm`, and commits `public/wasm/**` back to that branch only if the bytes changed. Its job has `contents: write` solely for that push; if the push is refused (protected branch, ruleset) it uploads a binary patch plus the files as a `public-wasm-<version>` artifact and prints apply instructions in the step summary instead of failing. Only branches of this repository are accepted (no fork branches).
- `.github/workflows/copilot-setup-steps.yml`: Sets up Node.js 22 (matching `ci.yml`), installs dependencies with `npm ci`, and installs Chromium for Playwright MCP integration. Triggered on workflow dispatch, push, or PR changes to the workflow or MCP config files.

### CI merge gates

Merge gates run as **parallel GitHub Actions jobs** in `.github/workflows/ci.yml`. Each gate reports independently so a red unit-test job does not skip dev-transform smoke or the production build. Job `merge-gate` aggregates all gate results and is the single required status check for PR merges.

| Job | Command | What it catches |
|------|---------|-----------------|
| `gate-lockfile` | `npm ci` + `npm ls three @react-three/fiber @react-three/drei @react-three/rapier` | `package-lock.json` drift from `package.json`, and any dep floating a `three` peer range past our pin (the class of bug that broke `npm ci` for two weeks — see git history on `package-lock.json`). Runs first and fast (~1 min) so a broken lockfile gives one clear signal instead of every other gate failing identically after its own multi-minute timeout; all other gates depend on it. |
| `gate-wasm` | `npm run build:wasm` + `make -C cpp test` + `npm run check:wasm` + `git diff --exit-code -- public/wasm` | Rebuilds WASM from source with a pinned Emscripten, runs native DSP tests, then fails on any drift between the rebuild and the committed `public/wasm/*.wasm` binaries. Committed binaries come from `wasm-rebuild.yml`, never a local build — see [Committed WASM: never build it locally](#committed-wasm-never-build-it-locally) |
| `gate-typecheck` | `npm run typecheck` + `npm run typecheck:tests` | Strict `tsc` errors in application code (`src/`, excluding `__tests__`) and in Vitest suites (`tsconfig.vitest.json`) |
| `gate-lint` | `npm run lint` + `npm run knip -- --include files` (+ full `npm run knip`, report-only) | Unused files anywhere outside `scripts/archive/` and `workers/` (config `knip.jsonc`); ESLint **errors** (e.g. banned `@ts-nocheck` / `@ts-ignore`, duplicate redeclarations); ~39 `react-refresh/only-export-components` **warnings** do not fail the job |
| `gate-test` | `npm run test` | Vitest regressions in systems and store |
| `gate-smoke` | `npm run smoke:dev-transform` | Real `vite dev` + HTTP fetch of every `src/scenes/**` and `src/store/**` module through the Babel pipeline — catches duplicate declarations and other dev-only parse errors that `tsc` and esbuild tolerate but break `npm run dev` |
| `gate-build` | `npm run build` | Full `tsc` + Vite bundle + terser + lazy chunks; `build:wasm` skips when Emscripten is absent because CI sets `ALLOW_MISSING_EMSDK=1` (locally it fails without em++ unless you set it) |
| `gate-size` | `npm run typecheck && vite build && npm run check:bundle` | Bundle size budget regressions |
| `gate-boot` | `npm run build` + `npx playwright test --project=boot --retries=0` (`e2e/boot.spec.ts`) | The production bundle fails to evaluate in a browser: menu never renders, an uncaught page error, a TDZ / `extends value undefined` console error, or any emitted chunk that throws when imported. 6-minute timeout, no retries — see [Chunk groups and boot](#chunk-groups-and-boot) |
| `merge-gate` | (aggregator) | Fails when any gate job above fails — use this job name as the required PR check |
| `e2e-visual` | `npm run build && npm run test:e2e` | Playwright: menu boot + WebGPU probe hard-fail overlay on SwiftShader. Harbor screenshots deferred. **Path-filtered on PRs**. Retries ×1 on failure (×2 once made a fully red run outlive the 20-minute job timeout, so GitHub reported it "cancelled", not "failed"). Uploads `playwright-report/` artifact on failure. Broad suite, **not** a merge gate — `gate-boot` is. |

### Chunk groups and boot

The production split is defined by `codeSplitting.groups` in `scripts/chunkGroups.mjs` (imported by `vite.config.ts`). It runs with `includeDependenciesRecursively: false` on purpose: the default drags every dependency of a matched module into that group (e.g. `three.core.js` into `vendor-3d-webgpu`), so each group claims only what its regex matches. The cost is that **a package no regex matches is emitted wherever rolldown first reaches it** — an app chunk such as `MainScene`, or a chunk of its own — and a vendor chunk that needs it imports it back. That is a chunk cycle, and from 2026-09-27 to 2026-10-04 one shipped: `GLTFLoader extends Loader` evaluated before `Loader` existed, the entry threw "Class extends value undefined is not a constructor or null", and main was a blank page for a week while every gate was green.

Rules:

- **Any new R3F-ecosystem dependency** (a new direct dep, or a new transitive `dependencies` entry of `@react-three/fiber`, `@react-three/drei`, `three-stdlib` or `troika-three-text` after an upgrade) **must be added to the `vendor-3d-core` list** in `scripts/chunkGroups.mjs`. `src/test/__tests__/viteChunkGroups.test.ts` walks that closure from `node_modules` and names every unclaimed package, so the fix is a one-line list edit. Its `KNOWN_UNCLAIMED` set lists closure packages no bundled module reaches today; claim them rather than adding to it.
- `npm run check:bundle` also runs `scripts/check-chunk-cycles.mjs` over `dist/assets`: it fails on any static import cycle between chunks (dynamic `import()` may close a loop) and on any `vendor-*` chunk statically importing a non-vendor chunk (except `rolldown-runtime-*`, `with-selector-*`, and a lazy vendor chunk importing only Vite's preload helper from the entry).
- **`gate-boot` is the merge gate that proves the production bundle evaluates.** It loads the preview build in headless Chromium, waits for the menu, imports every emitted chunk, and fails on any page error. Run it locally with `ALLOW_MISSING_EMSDK=1 npm run build && npx playwright test --project=boot` (`npm run test:e2e:install` once). Every Playwright spec imports `test` from `e2e/helpers.ts`, which fails a test on any uncaught page error; a spec that provokes one on purpose opts out with `test.use({ allowPageErrors: true })` and a comment.

### Local verify (`npm run verify`)

Run the same merge gates locally before pushing (fail-fast, cheapest first):

```bash
rm -rf node_modules && npm ci   # once per lockfile change, or when deps look wrong
npm run verify                  # ~3–5 min on a typical dev machine
```

`npm run verify` covers **7 of 9** merge gates: `gate-lockfile` through `gate-size` (see table above). It does **not** run `gate-boot` (needs Playwright Chromium; command in [Chunk groups and boot](#chunk-groups-and-boot)), nor:

- **`gate-wasm`** — requires Emscripten 6.0.6, and even with it installed **do not commit its output** (see [Committed WASM: never build it locally](#committed-wasm-never-build-it-locally)). If you changed `cpp/`, you may run `npm run build:wasm && make -C cpp test && npm run check:wasm` locally to test, then discard the binaries (`git checkout -- public/wasm`) and let the `WASM rebuild` workflow produce the committed ones.
  - `public/wasm/manifest.json` is **generated** by `scripts/write-wasm-manifest.mjs`; it must only ever change as the output of the workflow's `npm run build:wasm`. **Never hand-edit it** — three hand-edits have each cost a red `gate-wasm`. Its `toolchain` string must name the emsdk release pinned in `ci.yml` (6.0.6), because `gate-wasm` rebuilds with that release and then runs `git diff --exit-code`. `npm run check:wasm` fails locally on that drift (and warns when your local `em++` is not the pinned release); `ALLOW_WASM_TOOLCHAIN_DRIFT=1` downgrades it to a warning while iterating.
  - `npm run check:wasm` also fails when `public/wasm/*` differs from `origin/main` (merge base) while nothing under `cpp/`, `scripts/wasm-exports.mjs`, or the emsdk pin in `ci.yml` changed in the same diff (`scripts/check-wasm-drift.mjs`). `ALLOW_WASM_BINARY_DRIFT=1` downgrades it to a warning; `gate-wasm` and `wasm-rebuild.yml` set it because a from-source rebuild plus `git diff` is the stronger proof there. Never set it on a developer machine to get a commit through.

### Committed WASM: never build it locally

**Rule: `public/wasm/**` is produced by CI only. Never commit locally built WASM, and binaries must never change without a source change.**

Why: `gate-wasm` rebuilds `public/wasm` with the emsdk pinned in `ci.yml` and fails on any byte of `git diff`. On 2026-09-23, PR #254 committed binaries built outside CI that carried the *correct* toolchain string but different bytes (Emscripten output is only reproducible for an identical toolchain install, cache state, and host), so main went red and the string-only provenance guard could not catch it.

How to change the audio engine:

1. Edit `cpp/**` (or `scripts/wasm-exports.mjs`) on your branch. Test locally however you like, including `npm run build:wasm`, but **do not stage `public/wasm/`** — `git checkout -- public/wasm` before committing. `npm run check:wasm` will report the source digest as stale until step 3; that is expected.
2. Push the branch **to this repository**. The workflow checks out and pushes with the repo's own token, so branches on forks are not supported. With the opt-in pre-push hook installed, use `git push --no-verify` here: `verify` fails until step 3 has run.
3. Run the **WASM rebuild** workflow (Actions → *WASM rebuild* → *Run workflow*, input `branch` = your branch; or `gh workflow run wasm-rebuild.yml -f branch=<your-branch>`). It rebuilds with the pinned emsdk, runs the native tests and `check:wasm`, and pushes a `chore(wasm): rebuild public/wasm …` commit to your branch when the bytes changed.
4. Pull the bot commit. A push made with the default `GITHUB_TOKEN` does not trigger CI, and re-running the PR's existing Actions run does not help: a re-run reuses that run's original SHA and never sees the bot commit. Push a new commit to the branch (or dispatch a fresh run against it) and confirm the new run's head SHA is the bot commit or a descendant of it before trusting its `gate-wasm` result.
5. If the workflow's push was refused, download its `public-wasm-<version>` artifact and `git apply` the `public-wasm.patch` it contains (a binary patch, so it also carries deleted files) on a checkout of the same branch head, as the step summary describes. Then run `ALLOW_WASM_BINARY_DRIFT=1 npm run check:wasm` — the override is correct here because the bytes were built and checked by CI, and the drift guard exists to reject *local* builds — and commit the result with `git add -A public/wasm`.

A stale binary does not fail loudly in the game — `AudioRuntime` falls back to native Web Audio. `src/systems/audio/__tests__/committedWasm.test.ts` therefore instantiates both committed shared engine binaries and compares their protocol version and command size with `audioProtocol.ts`. It needs no emsdk and stays red between a protocol change and step 3.

Bumping the emsdk pin is the same flow: change `version:` under `setup-emsdk` in `ci.yml`, push, run the workflow. The drift guard treats a pin change as a source change.
- **`e2e-visual`** — Playwright + Chromium (CI only, path-filtered on PRs)

The lockfile step uses `npm ci --dry-run` (npm 10 semantics; npm 11 alone may miss incomplete lockfiles). Host npm ≥ 11 triggers an automatic `npx npm@10.9.2` for that step only.

`ALLOW_MISSING_EMSDK=1` is set for the build step so contributors without Emscripten get the same skip CI uses; verify runs `check:wasm` but prints a banner that the WASM rebuild itself was not checked.

**Faster subset** (~30–60s): `npm run verify:fast` — lockfile + `check:wasm` + typecheck + lint only (skips test, smoke, build).

**Opt-in pre-push hook** (nothing committed under `.git/hooks/`):

```bash
npm run setup:pre-push-hook   # installs scripts/pre-push.hook → .git/hooks/pre-push
git push --no-verify          # skip once
rm .git/hooks/pre-push        # remove
```

After a lockfile edit, run `rm -rf node_modules && npm ci` once — an existing `node_modules` from `npm install` can mask drift that `npm ci --dry-run` still catches, but a clean install proves reproducibility.

**Report-only / not in CI (yet):** `npm audit` advisories.

## Security Considerations

1. **`deploy.py`** reads `DEPLOY_TOKEN` from the environment only — never hardcode a token/password into this
   file (this repo is public). `deploy_old.py` (Paramiko/SFTP, hardcoded plaintext password) has been removed.
2. **No input validation** on ship spawn positions (currently random generation only).
3. **No rate limiting** on upgrade installation.
4. **No CSP headers** configured in the build output.
5. **Save game state** stored in `localStorage` without encryption or integrity checks beyond a version string check.

## Key Data Types

```typescript
// Ship types (13): derived from the registry in src/ships/registry.ts —
// add a type with one definition file + one registry line (docs/systems/SHIPS.md)
type ShipType = keyof typeof DEFINITIONS  // 'cruise' | 'container' | … | 'icebreaker'

// Ship definition with attachment points
interface Ship {
  id: string
  type: ShipType
  modelName: string          // GLB filename without extension
  position: [number, number, number]
  velocity?: [number, number, number]
  length: number
  attachmentPoints: AttachmentPoint[]
  name?: string
  sailTime?: number          // Timestamp when ship departs
  isDocked?: boolean         // Whether ship is currently docked
  version?: string           // Ship instance version (e.g., "1.0", "1.5", "2.0")
  blueprintVersion?: string  // The blueprint version this ship was created from
}

// Camera modes
type CameraMode = 'orbit' | 'crane-cockpit' | 'crane-shoulder' | 'crane-top' |
                  'ship-low' | 'ship-aerial' | 'ship-water' | 'ship-rig' |
                  'spectator' | 'transition' | 'crane' | 'booth'

// Dashboard / multiview (docs/systems/DASHBOARD.md)
type CabinViewMode = 'multiview' | 'immersive'          // dashboard shown at all?
type DashboardLayoutMode = 'focus' | 'quad' | 'single'  // arrangement inside it
type DashboardViewportId = 'crane' | 'hook' | 'drone' | 'underwater'
type CameraPresetId = 'orbit-overview' | 'gantry-top-down' | 'cable-tip-follow' |
                      'dock-level' | 'drone-chase' | 'ship-interior'

// Game & weather
type GameMode = 'sandbox' | 'training'
type OperationMode = 'crane' | 'tugboat'
type WeatherState = 'clear' | 'rain' | 'fog' | 'storm'
type QualityPreset = 'low' | 'medium' | 'high'

// Events & wildlife
type SeaEventType = 'milky_seas' | 'whale_migration' | 'shark_patrol' | 'meteor_shower' |
                    'bioluminescent_bloom' | 'none'

type HarborEventType =
  | 'whale_migration' | 'dolphin_pod' | 'porpoise_sighting' | 'shark_patrol'
  | 'sea_lion_haulout' | 'plankton_bloom' | 'ship_fire' | 'fireboat_response'
  | 'navy_fleet_week' | 'navy_resupply' | 'atmospheric_river'
  | 'cruise_arrival' | 'cruise_departure' | 'suspicious_vessel' | 'clear'

type WildlifeType = 'humpback_whale' | 'great_white_shark' | 'bottlenose_dolphin' | 'bioluminescent_plankton'

type HarborType = 'norway' | 'singapore' | 'dubai' | 'rotterdam' | 'yokohama' | 'longbeach' | 'santos'

// Training
type TrainingModuleId =
  | 'basic-hooks' | 'precision' | 'wind-sway' | 'night-ops'
  | 'multi-crane' | 'emergency' | 'light-show'

type TrainingRank = 'S' | 'A' | 'B' | 'C' | 'F'
type TrainingState = 'locked' | 'available' | 'in-progress' | 'completed'
```

## Upgrade Counts by Ship Type

| Ship Type | Upgrade Points |
|-----------|----------------|
| cruise | 8 |
| container | 10 |
| tanker | 8 |
| bulk | 9 |
| lng | 10 |
| roro | 8 |
| research | 7 |
| droneship | 6 |
| ferry | 4 |
| trawler | 4 |
| horizon | 4 |
| fireboat | 6 |
| icebreaker | 8 |

## TODOs and Future Work

### Missing Assets
- **GLB models**: Hulls in `public/models/`, named by each definition's `model.glb`, for every ship type except `icebreaker` (`glb: null`), which stays procedural until its asset lands.

### Partially Implemented Systems
- **Training System**: All 7 modules (`basic-hooks` through `light-show`) have full definitions and tutorials.
- **Economy System**: Harbor Credits wallet + `HarborShop` UI are wired; specialist purchases documented in `docs/systems/ECONOMY_SYSTEM.md`.
- **TSL Shaders**: `lightShowNodes.ts` has a placeholder fallback to `MeshStandardMaterial`; true WebGPU TSL nodes are commented out.
- **Experimental port tech**: `experimentalTechSystem` ticks in the bootstrap registry; 3D renderer archived to `scripts/archive/scenes/ExperimentalTech.tsx` until booth-tier visuals ship.

### Future Ideas (from README / docs)
- Multiplayer crane battles
- Ship naming by players
- Export light show as video
- VR mode for crane operation
- Mobile touch controls
- Voice synthesis for lyrics
- Daily contracts / market fluctuations

## Browser Requirements

- **Minimum**: Browser with WebGPU (Chrome 113+, Edge 113+). Probe fail → blocking overlay; no WebGL scene this phase.
- **Renderer**: WebGPU required. `?renderer=webgl` is ignored. See `docs/RENDERER.md`.
- **Audio**: Requires user interaction to start (browser autoplay policy)

---

*Last updated: Aug 2026 — orphan scene consolidation + domain-slice store docs.*

## Cursor Cloud specific instructions

Standard commands live in `package.json` (`dev`, `build`, `lint`, `test`, `preview`) and are described above; this section only records non-obvious caveats found while setting up the environment.

### Running the app / dev server
- Dev server: `npm run dev` (Vite, `host: 0.0.0.0`, port `5173`). Headless/SwiftShader sessions will hit the WebGPU fatal overlay (`window.webgpuProbe`) — there is no `?renderer=webgl` rescue this phase.
- `vite.config.ts` sets `optimizeDeps.esbuildOptions.target: 'esnext'`. This is required: three.js WebGPU modules (crawled via the lazy `WebGPURenderer` import) use top-level await, and Vite's dev dependency optimizer otherwise uses its default target (`es2020, chrome87, …`), which rejects TLA and makes `npm run dev` crash on a cold dependency scan. `build.target` was already `esnext`, so production builds were unaffected. If you `rm -rf node_modules/.vite`, the next `npm run dev` re-runs the scan — this must be present for it to succeed.

### CI locally
- Run merge gates locally: `npm run verify` (or `npm run verify:fast` for a quick check).
- `npm run smoke:dev-transform` boots a short-lived Vite dev server and fetches every module under `src/scenes/` and `src/store/` through the Babel pipeline — catches duplicate-declaration regressions that `tsc` misses. `npm run test:dev-transform` is an alias.

### Other notes
- `npm run lint` reports ~39 `react-refresh/only-export-components` warnings; only ESLint **errors** fail CI.
- The `build:wasm` step (`cpp/build.sh`) self-skips when Emscripten (`em++`) is absent, so `npm run build` succeeds without the Emscripten SDK.
