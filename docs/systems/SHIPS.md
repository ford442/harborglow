# Ship registry

Every vessel type is one definition file. Systems and UI read per-ship values
from the registry instead of keeping their own `Record<ShipType, …>` tables.

## Files

| File | Role |
|---|---|
| `src/ships/definitions/<type>.ts` | `defineShip({...})`: display (name, colours, rig colour, spawner menu entry, status-panel categories), spawn (names, traffic profile), audio (BPM, room, bus, instruments, song, lyrics, band), show (festival title, emitter bindings, lazy cues + cutaway), upgrades + `upgradeTarget`, spectator camera, model (`glb`, length, beam, bob, impostor, silhouette, water light), ops (tug tonnage, rescue reward) |
| `src/ships/content/<type>.ts` | Heavy authored content: `show` (`classic` V1 cues, optional `native` V2 show) and `cutaway`. `content/songs/` holds songs. Only reached through the definitions' `() => import(...)` thunks, so it lands in the lazy `ship-content` chunk, not `game-initial` |
| `src/ships/registry.ts` | `SHIPS`, `SHIP_TYPES`, `ShipType` (derived), `SHIP_TYPE_ALIASES` (retired save ids), `mapShips()`. A leaf module: safe to import from the store, the music system and the menu at init |
| `src/ships/content.ts` | `loadShipContent()` (idempotent; awaited by `App.tsx` before the game shell mounts, by `MusicSystem.startMusic`, and by the Vitest setup file) and `getShipContent(type)` for synchronous readers |
| `src/ships/types.ts` | `ShipDefinition` and the content types (`LyricEntry`, `BandInfo`, `Song`, `ShipShowContent`, `ShowEmitterBinding`) |
| `src/blueprints/ships.json` | Geometry and attachment points (unchanged; read through `getBlueprint`) |

## Adding a ship

1. Write `src/ships/definitions/<type>.ts` (copy a similar ship) and
   `src/ships/content/<type>.ts` for its light show and cutaway.
2. Add one import and one key to `DEFINITIONS` in `src/ships/registry.ts`.
3. Add its blueprint (attachment points) to `src/blueprints/ships.json`.
4. Optional assets: a GLB in `public/models/` named by `model.glb`, a song in
   `content/songs/`.
5. Run `npm test`. `src/ships/__tests__/registry.test.ts` checks that upgrade
   part names, status-panel parts and emitter bindings exist on the blueprint,
   that `upgradeTarget` matches, and prints the content-completeness report.
   Any gap (no lyrics, no GLB, no native V2 show, no song, …) must be listed in
   `KNOWN_GAPS` in that file with a reason; a stale entry fails too.

The same test fails if a file outside `src/ships/` grows a per-ship table
(more than three ship-type keys or `case` labels), so new per-ship data goes
in the definition.

## Lazy content

`song`, `show.cues` and `show.cutaway` are thunks. Before `loadShipContent()`
resolves, synchronous readers (`lightShowRegistry`, `getCutawayPlan`, …) see
empty views or the default cutaway; the boot path awaits it, so gameplay never
does. Ships without their own song play the cruise harbor theme (#295).
