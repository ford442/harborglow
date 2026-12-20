# System Bootstrap Lifecycle

MainScene previously called ~13 singleton `.update()` methods directly inside `useFrame`. That pattern made ordering implicit, offered no start/stop contract, and forced every new ambient system to edit `MainScene.tsx`.

The bootstrap layer centralizes registration, tick order, and mode-aware pausing.

## Entry points

| Module | Role |
|--------|------|
| `src/systems/bootstrap/SystemRegistry.ts` | Registry singleton (`systemRegistry`) with `register`, `registerState`, `startAll`, `stopAll`, `pauseGroup`, `tick`, `resetAll`, `snapshotAll`, `restoreAll` |
| `src/systems/bootstrap/mainSceneSystems.ts` | Registers all living-harbor systems with explicit `order` and `category` |
| `src/systems/bootstrap/simState.ts` | Sim state with no tick of its own (store sim fields, ship names, moon, performed cues) |
| `src/systems/bootstrap/modeLifecycle.ts` | `syncSystemModeLifecycle` + `useMainSceneSystemBootstrap` hook |
| `src/scenes/MainScene.tsx` | Calls `useMainSceneSystemBootstrap()` once and `simScheduler.advance` → `systemRegistry.tick(SIM_DT, …)` from `useFrame` |

Simulation time and RNG: [DETERMINISM.md](./DETERMINISM.md).

## Tick order table

Lower `order` runs first. Gaps leave room for insertions.

| order | id | groups | category | notes |
|------:|----|--------|----------|-------|
| 0 | `store` | — (state) | sim | Store sim fields: reset first; hashes ship + upgrade ids |
| 1 | `ship-names` | — (state) | sim | `ShipSpawner` name counters |
| 10 | `time` | `core` | sim | Accelerated day/night |
| 15 | `moon` | — (state) | sim | Advanced by the time system |
| 20 | `traffic` | `traffic` | sim | NPC ship queue / deadlines |
| 30 | `lighting` | `core` | presentation | Beat-synced dock lighting (reset drops previews; never hashed) |
| 40 | `weather` | `core` | sim | Weather state machine |
| 50 | `sway` | `crane` | presentation | Crane hook pendulum physics (wall clock) |
| 52 | `crane-player` | `crane` | sim | Player crane kinematics from recorded axes |
| 55 | `crane-b` | `crane` | presentation | NPC Crane B for multi-crane training (`shouldTick` gated) |
| 57 | `training` | — | presentation | Training module metrics (local progress) |
| 60 | `wildlife` | `ambient` | sim | Whales, dolphins, sharks |
| 70 | `ambient-marine-life` | `ambient` | presentation | Density-driven schools / particles |
| 80 | `sea-events` | `ambient` | sim | Milky seas, meteor shower, etc. |
| 90 | `harbor-events` | `harbor-events` | sim | Tariffs, labor actions, arrivals |
| 100 | `dynamic-events` | `harbor-events` | sim | Scripted harbor story beats |
| 110 | `experimental-tech` | `harbor-events` | presentation | Booth-tier experimental upgrades |
| 120 | `waves` | `core` | sim | FFT ocean + physics sync |
| 125 | `ice` | `ice` | sim | Polar pack layout + client transit (`IceFieldSystem`) |
| 130 | `storm` | `storm` | sim | Tugboat / emergency training storms |
| 140 | `performance` | — (state) | sim | Performed light-show cues |

`category` and the `reset` / `snapshot` contract: [DETERMINISM.md](./DETERMINISM.md#system-contract).

## System groups & mode pausing

| Group | Paused when |
|-------|-------------|
| `core` | Never (time, lighting, weather, waves always run) |
| `traffic` | `gameMode === 'training'` |
| `crane` | `operationMode !== 'crane'` |
| `ambient` | `gameMode === 'training'` |
| `harbor-events` | Training mode **or** `activeMission.status === 'active'` |
| `storm` | Not in tugboat mode and not emergency crane training |
| `ice` | No active `ice-escort` mission |

`storm` also defines a `shouldTick` guard so updates only run when tugboat helm or emergency training is active, even if the group is resumed.

Storm **duration** start/stop (`stormSystem.start(180)` etc.) remains in MainScene's tugboat-mode `useEffect` — the registry only gates per-frame `update` calls.

## Adding a new system

1. Implement your singleton in `src/systems/` with an `update(dt, …)` method (and optional `start`/`stop` if it owns timers or subscriptions).
2. Register it in `mainSceneSystems.ts` with a unique `id`, an `order` between neighbors, a `groups` entry if it should pause off-mode, `instance: mySystem`, and a `category`. A `sim` system also needs `reset(seed)` and `snapshot()` (rounded, sorted, JSON-safe); then it is reset and hashed with no other edit. A singleton that is not a registry entry goes in `NOT_REGISTERED` in `bootstrap/__tests__/systemCoverage.test.ts` with a reason.
3. If it needs per-frame context beyond `delta`, extend `FrameContext` in `types.ts` and populate it in `buildFrameContext`.
4. Add a row to the table above (this file).
5. Extend `syncSystemModeLifecycle` if the new system needs mode-specific pause rules.

Example:

```ts
systemRegistry.register({
    id: 'my-ambient-system',
    order: 85,
    groups: ['ambient'],
    instance: myAmbientSystem,
    category: 'sim',
    reset: () => myAmbientSystem.reset(),
    snapshot: () => myAmbientSystem.snapshotIds(),
    update: (dt) => myAmbientSystem.update(dt),
    start: () => myAmbientSystem.start(),
    stop: () => myAmbientSystem.stop(),
})
```

## Testing

```bash
npm test -- src/systems/bootstrap
```

`SystemRegistry.test.ts` covers tick ordering, duplicate-id rejection, start/stop idempotency, and the reset/snapshot/dispose contract. `systemCoverage.test.ts` fails on an unclassified singleton. `modeLifecycle.test.ts` covers group pause rules for operation/training/mission transitions.

## Out of scope

Rewriting individual system internals; gameplay logic that is not a singleton tick (e.g. tugboat win checks) stays in `MainScene` `useFrame` or dedicated hooks.
