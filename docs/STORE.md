# Game Store — Domain Slices & Persistence

All shared game state lives in one Zustand store (`src/store/useGameStore.ts`).
Everything else — scenes, systems, HUD — reads it through selectors and writes it
through actions.

## Layout

```
src/store/
  useGameStore.ts     # create() + composition order + selectors + the ONE save subscription
  gameStoreTypes.ts   # the single canonical type module: GameState, domain types,
                      # defaultState, getSerializableState, scheduleSave
  sliceTypes.ts       # one Pick<GameState, …> per slice + the ownership guard
  slices/
    shipsSlice.ts        # fleet lifecycle, upgrades, sail schedule, per-ship music/lyrics
    craneSlice.ts        # twistlock/heater, joysticks, contracts, install queue (pose is craneKinematics)
    cameraSlice.ts       # camera modes, spectator, dashboard layout/views/promotion, presets
    environmentSlice.ts  # time, season, weather, storm, waves, wildlife, harbor events
    economySlice.ts      # money, reputation, salvage contracts, tugboat upgrade purchases
    opsSlice.ts          # operation mode, missions, training, tugboat ops, comms
    sessionSlice.ts      # resetGame / loadSavedState
    index.ts
```

There is exactly **one** canonical type module. `src/store/types.ts` used to be a
second, drifting copy of the same types — it is gone; import from
`gameStoreTypes` (or from `useGameStore`, which re-exports it).

## Slice ownership is enforced at compile time

Each slice declares its surface in `sliceTypes.ts` as `Pick<GameState, …>`, and
`sliceTypes.ts` ends with:

```ts
type UnownedActions = Exclude<GameStateActionKey, OwnedActionKey>;
const _actionsAllOwned: UnownedActions extends never ? true : UnownedActions = true;
```

Add an action to `GameState` and forget to give it a slice, and the build fails
naming the orphaned key. `GameStateActionKey` is *derived* from `GameState`
(function-valued keys), so nothing has to be hand-maintained in parallel.

Slices contribute **actions only**. Every initial state field comes from
`defaultState`, spread first in `useGameStore`. Because no key is owned twice,
composition order is not behaviourally significant — it is kept stable for
readable diffs.

## Persistence: one write path

`useGameStore.subscribe(...)` in `useGameStore.ts` is the **only** caller of
`scheduleSave`. Actions just `set(...)`.

Slices used to call `scheduleSave({ ...state, ...newState })` themselves *as well
as* the subscription firing — every setter did the work twice, and the answer to
"what actually gets persisted?" was spread across ~33 call sites. Don't
reintroduce that: if a field needs saving, it needs to be in the state, and the
subscription handles the rest.

Saves are debounced 500 ms (`scheduleSave` in `gameStoreTypes.ts`), so a burst of
actions produces one write.

### Save versions and the migration ladder

`src/utils/storage_manager.ts` owns the on-disk format.

- The key is fixed (`harborglow-save-v4`); the version lives in
  `_meta.version`. Older builds' keys (`harborglow-save-v3`) are read, never
  written.
- `migrations[n]` turns a version-n save into version n+1. `readSave()` runs
  them in order from the save's version to `SAVE_VERSION`, then checks the
  result against the valibot schema in `src/schemas/saveGame.ts`. That schema
  is the one valibot module imported statically (the save is read
  synchronously at boot); it rejects only structural breakage and leaves
  defaulting to `loadSavedState`.
- A save that cannot be loaded (bad JSON, missing or newer version, a gap or
  throw in the ladder, wrong shape) is copied verbatim to
  `harborglow-save-backup-<ts>` and the main menu tells the player where it
  is. Autosave and New Game may replace the original only once that copy has
  been written and read back; if storage refuses the copy, the original is
  left untouched and nothing is written over it. A save that is migrated is
  backed up the same way before the first write.

**Bumping the version:** add the field(s), bump `SAVE_VERSION`, add
`migrations[SAVE_VERSION - 1]`, and add
`src/utils/__tests__/fixtures/save-v<new>.json` (a real save at the new
version). `saveLadder.test.ts` fails if a version between the oldest
supported one and the current one has no fixture or no migration.

### Persisted vs ephemeral

`getSerializableState()` (`gameStoreTypes.ts`) is the authoritative projection —
if a field is not listed there, it is not saved.

| Persisted | Ephemeral (never saved) |
|---|---|
| Ships, installed upgrades, ship versions, sail/dock schedule | Winch, joysticks, twistlock, `installAttemptStartedAt` (spreader pose is `craneKinematics`, not this store) |
| `harborCredits` (single Harbor Credits wallet), reputation, economy serialization | Camera transforms, viewport history/pins, focused viewport |
| Booth tier, harbor, quality preset, BPM/lyrics/light settings | Live wildlife entities, active sea events, harbor events |
| Season, wildlife density, marine-life toggle, weather, time of day | In-flight mission state, install queue, spectator sequence |
| Tugboat career stats, upgrades, salvage contracts, wave params | Music playback map, transient installation feedback |

Ephemeral fields are recomputed every frame or every session; restoring them
would resume a half-finished pick or a dead mission on load.

## Per-frame kinematics

Per-frame kinematics never live in `useGameStore`; they live in a vanilla store
with subscribe; the global store holds only state that survives a frame.

`spreaderPos`, `spreaderRotation`, `cableDepth`, `trolleyPosition` and
`loadTension` change every sim tick while the crane moves. They live in
`src/systems/crane/craneKinematics.ts` (`createStore` from `zustand/vanilla`).
Writers call `set*` on that store. Per-frame 3D readers call
`getCraneKinematics()` inside `useFrame` or `update()`. HUD and dashboards use
`useSampledCraneKinematics`, which publishes at 10 Hz so a moving crane does not
re-render React at frame rate. `hashSimSnapshot` and network patches read the
same store, so the crane block of the sim hash stays the live pose.

## Install metrics

`installUpgrade(shipId, partName, metrics?)` takes optional measured quality:

```ts
interface InstallMetrics { timeSeconds?: number; swayPercent?: number; damage?: number }
```

`triggerInstallation` (`systems/attachmentSystem.ts`) supplies real values — time
from the twistlock engaging to the install, and live sway magnitude from
`swaySystem`. When a caller does not measure, the fields stay `undefined` and
`reputationSystem.recordInstallation` awards base completion only, rather than
scoring against invented numbers (it previously received a hard-coded
`timeSeconds: 30` / `swayPercent: 0.2`).

## Economy wallet

`harborCredits` is the **one** player-facing currency (Harbor Credits). The legacy
`money` field and the in-memory `economySystem.state.harborCredits` duplicate were
unified in PR #146; v3 saves migrate forward via `storage_manager.ts`. Install
rewards, shop purchases (`HarborShop`), salvage contracts, and mission payouts all
read/write `harborCredits` through `economySlice` actions.

Time and entropy for systems that *read* the store are documented in
[docs/systems/DETERMINISM.md](./systems/DETERMINISM.md): `SimContext` +
fixed-step `simScheduler`, not `Date.now()` / `Math.random()`.

## Adding state

1. Add the field to `GameState` and a value to `defaultState` (`gameStoreTypes.ts`).
2. Add the action to `GameState`, then list it on exactly one slice in `sliceTypes.ts`
   — the build tells you if you forget.
3. Implement the action in that slice. Call `set(...)` only; **never** `scheduleSave`.
4. If it should survive a reload, add it to `getSerializableState` *and* restore it
   in `sessionSlice.loadSavedState`.
