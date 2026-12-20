# Deterministic simulation core

HarborGlow's living harbor is a **seeded, fixed-step simulation**. Time and
entropy are injected through `SimContext`; they are not read from the wall
clock or `Math.random()` inside sim systems.

This is the contract that makes replays, headless balance tests, and
input-log multiplayer (#183) possible. Store ownership stays in
[STORE.md](../STORE.md). Tick registration stays in
[SYSTEM_BOOTSTRAP.md](./SYSTEM_BOOTSTRAP.md).

## SimContext

```ts
interface SimContext {
  rng: Rng          // xoshiro128** (Blackman & Vigna 2018)
  simTime: number   // seconds since seed, advanced only by the scheduler
  dt: number        // always 1/60
  tick: number      // ordinal since reset
  alpha: number     // leftover accumulator / dt for interpolated rendering
}
```

Access from sim code via `getSim()`, `simRandom()`, and `simNowMs()`
(`src/systems/sim/`).

### Randomness and clocks outside the sim (lint-enforced)

ESLint bans `Math.random()`, `Date.now()` and `performance.now()` in
`src/systems/**`, `src/scenes/**` and `src/components/**` (tests excepted).
Pick by what the value feeds:

| Feeds | Use |
|---|---|
| State the sim hashes, or gameplay | `simRandom()` / `getSim().rng`, `simNowMs()` |
| Render-rate physics jitter (Rapier impulses in `useFrame`) | `simNoise(salt)` — a hash of the tick; draws **nothing** from the sim RNG, so frame rate cannot shift the RNG stream |
| Looks only (particles, sparkle, menu, audio jitter) | `fxRandom()` from `src/utils/fx.ts` |
| A cosmetic layout that must not jump between renders | `fxRng(seed)` — seeded stream independent of the sim RNG |
| UI timers, timestamps / frame + audio timing | `wallClockMs()` / `fxNowMs()` from `src/utils/fx.ts` |

`src/utils/fx.ts` is the one file allowed to call the banned functions.
A name from it marks the call as cosmetic: it may differ between clients.
Never call `simRandom()` from React render or a getter a component calls
during render: the render count would then change the RNG stream
(`harborEventSystem.getDistantShipQueue()` used to; `simHash.test.ts` now
pins it as pure).

### RNG

`Rng` is **xoshiro128\*\*** with splitmix32 seeding from a single uint32.
Same seed ⇒ same `nextUint32()` stream. Unit tests freeze a known vector
for seed `42`.

## Fixed-step scheduler

`simScheduler` (`FixedStepScheduler`) lives under `src/systems/sim/` and is
driven from `MainScene` `useFrame`:

1. Accumulate render `delta` (clamped).
2. While accumulator ≥ `SIM_DT` (1/60 s), increment `tick` / `simTime` and
   call `systemRegistry.tick(SIM_DT, ctx)`.
3. Expose `alpha` for render interpolation.

Storm escalation, waves, economy-adjacent traffic, and wildlife therefore
do not change with monitor refresh rate.

The `high`-tier FFT ocean rides on the same contract: its spectrum is seeded
through `Rng.fork()` (which does not advance the sim RNG) and its transform
cadence is driven by accumulated `SIM_DT`, so enabling it cannot change the sim
hash. See [OCEAN_FFT.md](./OCEAN_FFT.md#determinism).

## Replay file

```json
{ "version": 1, "seed": 42, "dt": 0.016666..., "inputs": [{ "tick": 12, "action": "storm.start", "payload": { "duration": 180 } }] }
```

Leva folder **Determinism**: seed, reset, record (writes
`localStorage['harborglow.replay']`), replay stored session.

A replay is kilobytes. Shared-harbor WebRTC sends this artifact on the
reliable `sim` channel (`hello`) plus live `input` packets — not per-entity
transforms.

## System contract

Every system the registry knows declares a **category** (`bootstrap/types.ts`):

| | `sim` | `presentation` |
|---|---|---|
| Meaning | Part of the deterministic lockstep | Audio, visuals, local-only state |
| `reset(seed)` | Required — called by `systemRegistry.resetAll()` | Optional (lighting drops a running preview) |
| `snapshot()` | Required — hashed by `snapshotAll()` | Never hashed |
| `restore(snapshot)` / `dispose()` | Optional | Optional |

`register()` throws for a `sim` entry without `reset` and `snapshot`. Sim
state that does not tick on its own (the store's sim fields, ship-name
counters, moon, performed cues) is registered with `registerState()` from
`bootstrap/simState.ts`.

There is **no hand-written list** of systems to reset or hash:
`resetDeterministicSystems()` is `systemRegistry.resetAll(seed)` and
`captureSimSnapshot()` is `{ clock, ...systemRegistry.snapshotAll() }`.
Registering a system covers it.

`bootstrap/__tests__/systemCoverage.test.ts` scans `src/systems` for
`export const x = new X()` singletons. Each must either be a registry entry
(matched through the entry's `instance` field) or appear in the test's
`NOT_REGISTERED` table with a reason (audio, progression ledgers, sim
infrastructure). A new singleton fails the test until it is classified.

Currently `presentation` though gameplay-adjacent: `sway` (crane-cab feel on
the wall clock, paused outside crane mode), `training` and `crane-b`
(training runs are local and never synced; training's `reset()` would wipe
progress). Moving them onto sim time is follow-up work.

## Sim hash

`hashSimState()` returns `{ total, bySystem }`: FNV-1a of the whole snapshot,
plus one hash per snapshot key in registry order (`clock` = tick, sim time,
RNG state, first). `hashSimSnapshot()` is `total`. `firstDivergingSystem(a, b)`
names the first key that differs. Note the RNG is shared: a system that draws
an extra number shows up as `clock` first.

## Headless harness

```ts
import { runHeadlessTicks } from '../systems/sim'
runHeadlessTicks(42, 10_000, 60) // → FNV-1a hash of the core snapshot
```

Running the harness twice in one process gives identical hashes, whatever ran
in between (`simHash.test.ts` dirties ships, events and festivals between two
runs).

### Golden replays

`src/systems/sim/__tests__/golden/*.golden.json` hold recorded input logs and
their expected `{ total, bySystem }` for three scenarios: **crane-install**
(spawn, crane axes, every rig installed), **storm-rescue** (distressed hull,
a full storm build and end) and **ice-escort** (seeded pack ice to mission
completion). `golden.test.ts` replays each headlessly in `gate-test` and
fails naming the first system that moved; it also re-records each scenario
from `golden/scenarios.ts` and checks the live run lands on the same state.
After an intentional sim change run `npm run test:golden:update`, review
the diff, and say in the PR which systems moved.

`npm test` includes `src/systems/sim/__tests__/determinism.harness.test.ts`:
same seed is byte-identical; 30 / 60 / 144 Hz frames produce the same hash
after 10,000 sim ticks (core groups: time, weather, lighting, waves, storm).
Spawn-heavy traffic / wildlife / harbor events are covered by the shorter
same-seed identity run.

## Converted systems

Storm, waves, time, moon, weather, traffic, wildlife, harbor events,
dynamic events, sea events, ship spawner, crane kinematics, performed
light-show cues, lighting-show clocks. Storm chaos impulses on the tugboat,
distressed ship and tug target use `simNoise()`.

## #183

Host and spectator share `{ seed, replay }` on wire protocol **v2**. Each
side runs the same fixed-step core (`simScheduler.reset(seed)` then
`applyReplayInput` for the log and live inputs). Render interpolates with
`SimContext.alpha`.

Packets (msgpack `WireEnvelope.v === 2`) on a reliable ordered `sim`
channel:

- `hello` — `{ seed, tick, replay }` on join and after desync
- `input` — `{ tick, action, payload }` (host authority: crane axes, spawn,
  install, storm start/stop)
- `hash` — `{ tick, fnv, bySystem }` from `hashSimState` about once a second
  (`bySystem` is optional on the wire; older hosts omit it)
- `resync` — spectator asks for a new `hello`
- `ping` / `pong` / `chat` — stay on the `chat` channel

On FNV mismatch the spectator logs the tick and the first diverging system
(`[multiplayer] desync at tick N in system "storm"`), keeps it in
`multiplayerSystem.getLastDesync()`, and requests `hello`. It does
**not** rubber-band hulls or apply `NetworkSyncState` transform patches.

`multiplayerSystem.ts` is transport (presence, signalling, chat, attach).
Do not replicate foam, wildlife, or traffic meshes at 10 Hz. Cosmetic
`fxRandom()` in `src/scenes/**` stays local. Music starts from the local
store (install completion); the beat transport is clocked by `simTime`, so
peers land on the same beat. Audio only reads sim time — see [AUDIO.md](./AUDIO.md).

Creating a shared harbor reseeds the sim. Production `VITE_SIGNAL_URL` and
optional TURN (`VITE_TURN_URL` / `_USERNAME` / `_CREDENTIAL`, env only) are
documented in `workers/signalling/README.md` and
[ADR 0003](../adr/0003-turn-relay-via-env.md); local default remains
`localhost:8787`, STUN-only.
