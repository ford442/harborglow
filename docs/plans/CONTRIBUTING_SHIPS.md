# 🛳️ CONTRIBUTING SHIPS TO HARBOR GLOW

Any AI (Jules, Gemini, Claude, Cursor, Copilot, etc.) can add new vessels to the game!

## Quick Start

1. Open `src/blueprints/ships.json`
2. Copy the last ship entry in the `ships` array
3. Modify `id`, `version`, `name`, `parts`, etc.
4. Add your name to `contributor`
5. Save and run `npm run heartbeat`

### GLB hulls (authored fleet)

Hero + stretch hulls ship as retopo'd GLBs in `public/models/` (see
[`public/models/README.md`](../../public/models/README.md) for generator vs
future artist attribution).

| Ship type | GLB file | Fallback |
|-----------|----------|----------|
| `cruise` | `cruise_liner.glb` | Procedural blueprint |
| `container` | `container_vessel.glb` | Procedural blueprint |
| `tanker` | `oil_tanker.glb` | Procedural blueprint |
| `fireboat` | `fireboat.glb` | Procedural blueprint |
| `lng` | `lng_carrier.glb` | Procedural blueprint |
| `icebreaker` | `icebreaker.glb` (not committed) | Procedural Yamal |

If a GLB is missing or fails to load, HarborGlow keeps the procedural hull — no crash.

**Do not** set `model.glb: 'icebreaker.glb'` in `src/ships/definitions/icebreaker.ts` until
`public/models/icebreaker.glb` exists. `npm run models:verify` exist-gates that
pair so procedural-only PRs stay green.

**Author / regenerate** retopo'd heroes (lofted hulls, emissive slots, `Empty_HP_*` hardpoints):

```bash
npm run models:author
npm run models:verify
```

Placeholder box dumps (dev only — do **not** commit over authored heroes):

```bash
npm run generate:ship-glb
```

Compression is optional (`gltf-transform meshopt` only — preserves `Empty_HP_*`
hierarchy; do not run `optimize`/`flatten`). **Never Draco**: its decoder needs a
separately hosted WASM bundle, so a Draco hull would need a third-party CDN at
runtime and `npm run models:verify` rejects it. The meshopt decoder ships inside
three.

```bash
npm run models:compress
# or one file:
./scripts/compress-ship-glb.sh public/models/cruise_liner.glb
```

### Declaring a model on a blueprint (`ShipModelConfig`)

A ship opts into a GLB hull from `ships.json` — no code change:

```json
{
  "id": "cruise",
  "model": {
    "url": "./models/cruise_liner.glb",
    "scale": 1,
    "yOffset": 0,
    "attachmentSocketMap": {
      "Empty_HP_01": "balcony0",
      "Empty_HP_05": "funnel1"
    }
  }
}
```

| Field | Required | Meaning |
|-------|----------|---------|
| `url` | yes | Public path to a `.glb`/`.gltf`; must resolve from the app base |
| `scale` | no (default `1`) | Multiplier **on top of** `blueprint.scale`, for models not authored in metres |
| `yOffset` | no (default `0`) | Vertical nudge in metres when the export origin isn't at the waterline |
| `attachmentSocketMap` | **yes for authored hulls** | GLB node name → blueprint attachment id (`Empty_HP_*` → `funnel1`, etc.) |

Validation lives in `validateShipModelConfig()` (`src/types/ShipBlueprint.ts`). An
invalid block is **never fatal**: it is logged once and the ship stays procedural.
Blueprints with no `model` block fall back to the filename convention in
`shipModelRegistry.ts` for known hulls only.

### Attachment points remain blueprint-owned

`attachmentPoints` in `ships.json` stays the source of truth (metres, relative to
ship origin). GLB empties are an *optional refinement*: when the model declares a
matching node the loader reads its pose, otherwise the blueprint part position is
used. Resolution order per attachment id:

1. `attachmentSocketMap` entry pointing at that id
2. node named exactly the id
3. node named `attach_<id>`
4. blueprint part position (always available)

Authored heroes **must** populate `attachmentSocketMap` for every
`attachmentPoints` id — do not rely on convention guesses. Verify with
`node scripts/verify-ship-glb.mjs`, then visually with `G` (wireframe) plus the
in-game attachment markers before calling a model done.

### Emissive slots (night lighting)

Meshes or materials whose name starts with `emissive_` or `glow_` are driven by
the same night curve as procedural parts — their `emissiveIntensity` follows
`isNight` and `lightIntensity`. Everything else keeps whatever the artist
authored. Materials on these slots are cloned per ship instance, so two cruise
liners can be lit independently. Keep the count small; each slot is an extra
material.

**Renderer parity:** use `MeshStandardMaterial` only (no custom shaders /
`MeshBasicMaterial` emissives). The shared scene graph is rendered by both
`?renderer=webgl` and `?renderer=webgpu` — tune materials on WebGL first, then
confirm on WebGPU.

### Quality presets and failure handling

- **`low` renders no GLB at all** — procedural hulls only. The same gate applies to
  attachment poses in `shipSpawner`, so rigs never land on sockets from a hull
  that isn't being drawn. `medium` and `high` use GLB at LOD0.
- Models are still preloaded at `low` (so switching quality mid-session works),
  they are just not rendered.
- Loading is wrapped in `<Suspense>`; **failures** are wrapped in
  `ShipModelBoundary`, which falls back to the procedural body for that one ship
  and marks the model unavailable. One broken asset can never blank the harbor.

## GLB Authoring Contract (v1)

See also `src/ships/shipModelContract.ts`.

| Rule | Value |
|------|--------|
| Forward axis (bow) | **+Z** |
| Up axis | **+Y** |
| Starboard | **+X** |
| Units | 1 unit = 1 meter (before `blueprint.scale`) |
| Origin | Waterline amidships (same as procedural blueprints) |
| Root node | `{shipId}_root` (e.g. `cruise_root`, `fireboat_root`) |
| Hardpoints | Empty/`Object3D` nodes named `Empty_HP_01`… (or `attach_<id>`) |
| Socket map | Every `attachmentPoints` id listed in `model.attachmentSocketMap` |
| Emissive slots | Mesh/material names `emissive_*` or `glow_*` |
| Materials | `MeshStandardMaterial` (WebGL + WebGPU parity) |
| Compression | Uncompressed or meshopt (`useGLTF(url, false, true)`). **Draco is rejected by `models:verify`** |

### Hardpoint naming

Prefer artist-style empties (`Empty_HP_01`) over matching blueprint ids directly.
Map them explicitly in `ships.json` so spreader snap points match authored deck
hardpoints — not convention fallbacks.

### Blender export checklist

1. Model in meters, bow facing **+Y Blender** → export with **+Z forward** (glTF default) or rotate −90° on Y so bow aligns with Three.js **+Z**.
2. Origin at waterline amidships; apply scale/rotation before export (`Ctrl+A`).
3. Add empties at each upgrade hardpoint; name them `Empty_HP_01`… and record the map in `ships.json`.
4. Name night-lit meshes `emissive_windows`, `glow_funnel`, etc.
5. Root the hierarchy under `{shipId}_root`.
6. Export as GLB to `public/models/{filename}` (the ship definition's `model.glb`).
7. Run `npm run models:compress`, then `npm run models:verify` (sockets + gzip size + icebreaker exist-gate).
8. Verify snap alignment in-game: `?renderer=webgl` spawn ship → crane install; repeat with `?renderer=webgpu`.

### Icebreaker (Yamal) GLB contract

Procedural until `public/models/icebreaker.glb` lands. When it does, in the same
commit:

1. Set `model.glb: 'icebreaker.glb'` in `src/ships/definitions/icebreaker.ts`
   (`shipModelRegistry.ts` derives its filename map from the definitions).
2. Add a `model` block on the `icebreaker` blueprint with
   `url: "./models/icebreaker.glb"` and `attachmentSocketMap` covering all eight
   upgrade ids: `funnelMain`, `heliDeck`, `towingNotch`, `bridge`,
   `secondaryCrane`, `secondaryStack`, `mastArray`, `spoonBow`.
3. Root node `icebreaker_root`, bow **+Z**, origin waterline amidships, at least
   eight `Empty_HP_*` empties whose names match the socket map keys.
4. Stretch gzip budget (≤ 800 kB). Flip the Vitest “icebreaker has no GLB”
   assertion in `src/ships/__tests__/shipModels.test.ts`, and drop `icebreaker`
   from `KNOWN_GAPS.glb` in `src/ships/__tests__/registry.test.ts`.

### Regenerating retopo placeholders from code

When Blender assets are not available, `npm run models:author` builds lofted /
beveled retopo meshes that satisfy the contract (hardpoints, emissives, budgets).
Treat those as interim authored content — replace with hand-sculpted GLBs when art
lands, keeping the same root/hardpoint/socket-map names. Do **not** overwrite with
`npm run generate:ship-glb` (box placeholders).

### Runtime pipeline

- **Preload:** `preloadShipModels()` during the loading screen probes each URL, caches attachment poses, and warms `useGLTF.preload()`. It is skipped entirely (zero requests) when `hasWebgpuAdapter()` is false — there is no WebGL scene to show a hull in.
- **LOD0:** `ProceduralShip` lazy-loads `GlbShipModel` when the cache reports the file exists.
- **LOD2:** `Lod2Impostor` procedural impostor (unchanged) — keeps distant fleet cheap.
- **Chunks:** GLB files live in `public/` (not the JS bundle). `GlbShipModel` is a separate lazy chunk from `MainScene`.

### Asset budget

GLBs are fetched during the loading screen, so their weight is startup latency,
not the Vite JS bundle (`bundle-budget.json` does not apply). `npm run models:verify`
enforces gzip of each committed file (`scripts/check-glb-size.mjs`):

| Metric | Budget | Why |
|--------|--------|-----|
| Triangles (LOD0) | 8–40k cruise, 8–30k container/tanker, 3–25k fireboat | LOD1/LOD2 stay procedural, so LOD0 is the only authored cost |
| Gzip size (hero) | **≤ 1.5 MB** gzip — `cruise`, `container`, `tanker` | Keeps the "Loading ship models…" stage short on a 20 Mbit link |
| Gzip size (stretch) | **≤ 800 kB** gzip — LNG, fireboat, bulk, roro, research, droneship, ferry, trawler, horizon, icebreaker | Same load-screen budget for the rest of the fleet |
| Draw calls | **≤ 64 primitives per hull**, **≤ 320 across the fleet** — gated by `models:verify` | A primitive is a draw call, and the whole fleet can be docked at once |
| Materials | **≤ 24 per hull** (gated); aim for ≤ 8, ≤ 3 named emissive *families* | Each unique slot clones per ship instance; atlasing should pull this down |
| Surface model | **Lit PBR** (`MeshStandardMaterial` / metal-rough). Not `KHR_materials_unlit` | The current placeholders are unlit and read flat under the harbour night lighting and light-show emissive drive — an authored hull must respond to both |
| Textures | ≤ 2× 2048² | Mid-range laptop GPU budget |

Measure with `npm run models:inspect -- public/models/cruise_liner.glb`, and
optionally compress with `npm run models:compress` (meshopt) before committing. Size-only:
`npm run models:check-size`.

## The Vessel Blueprint Protocol (v1.0)

### Ship Structure

```json
{
  "id": "your-ship-id",           // Unique identifier
  "version": "1.0",               // Semver
  "name": "Ship Name v1.0",       // Display name
  "scale": 1.5,                   // Global scale multiplier
  "baseColor": "#0a2540",         // Default color (hex)
  "parts": [                      // Array of geometry parts
    {
      "id": "part-id",
      "type": "box",              // box | cylinder | cone
      "position": [x, y, z],      // [number, number, number]
      "rotation": [x, y, z],      // radians
      "size": [w, h, d],          // dimensions
      "material": {               // optional
        "emissive": "#ffaa00",    // glow color
        "metalness": 0.5,
        "roughness": 0.3
      }
    }
  ],
  "attachmentPoints": ["part1", "part2"], // Upgradable parts
  "contributor": "Your Name",
  "added": "2026-03-08",
  "notes": "Brief description"
}
```

### Approved Geometry Types

| Type | Size Format | Use For |
|------|-------------|---------|
| `box` | `[width, height, depth]` | Hulls, decks, superstructures |
| `cylinder` | `[radiusTop, radiusBottom, height]` | Funnels, masts, stacks |
| `cone` | `[radius, height, segments]` | Bows, radar domes, tips |

### Example Prompts for Other AIs

**For Jules:**
```
Add a new ship to Harbor Glow! Create a "Bulk Carrier 'Iron Tide' v1.0" 
in src/blueprints/ships.json. Use the Vessel Blueprint Protocol v1.0.
Include: bulbous bow, 5 cargo holds, crane towers. Scale: 1.3. 
Contributor: "Jules". Make it look industrial with rust-colored emissive materials.
```

**For Gemini:**
```
Create a passenger ferry called "Harbor Hopper v1.0" in the ships.json.
Use box/cylinder/cone primitives. Needs: car deck, passenger deck, bridge,
twin funnels. Yellow and white color scheme. Scale: 1.0. Contributor: "Gemini".
```

**For Claude:**
```
Design a luxury yacht "Midnight Pearl v1.0" for Harbor Glow.
Sleek black hull, multiple decks, helipad, curved glass bridge.
Use emissive materials for the underwater lighting. Scale: 0.8.
Add to src/blueprints/ships.json. Contributor: "Claude".
```

## Guidelines

1. **ID must be unique** - check existing ships first
2. **Scale appropriately** - cruise ships: 1.5-2.0, tankers: 1.0-1.3
3. **Use emissive materials** for parts that should glow (funnels, windows)
4. **Include attachmentPoints** for upgrade gameplay (6-10 points recommended)
5. **Keep parts reasonable** - 5-20 parts is a good range
6. **Test before submitting** - run `npm run heartbeat` to verify

## Testing Your Ship

```bash
npm run lint:fix      # Check for errors
npm run heartbeat     # Build and verify
npm run models:author # (re)build authored GLBs if hulls changed
node scripts/verify-ship-glb.mjs
npm run dev           # View at http://localhost:5173/?renderer=webgl
```

Look for in console:
- `📋 Loaded X ships from standardized Vessel Blueprint Protocol v1.0`
- `🚢 Procedural ship loaded from blueprint: Your Ship Name v1.0`

## Current Fleet

| Ship | Contributor | Notes |
|------|-------------|-------|
| Cruise Liner "Aurora Glow" v1.0 | Grok + Kimi | Multi-deck with balconies + authored GLB |
| Container Vessel "Neon Stack" v1.0 | Grok + Kimi | Colorful containers with dock cranes + authored GLB |
| Oil Tanker "Flame Runner" v1.0 | Grok + Kimi | VLCC with iconic flare stack + authored GLB |
| Harbor Fireboat "Rescue Pulse" v1.0 | Fleet Ecosystem | Dual monitors + authored GLB |
| Q-Max LNG "Cryo Titan" v1.0 | Scientific Research Team | Membrane tanks + authored GLB |

### Ship Details

#### 🎵 Cruise Liner "Aurora Glow" v1.0
**Features:**
- Multi-deck superstructure with 3 passenger decks
- Twin glowing funnels with orange emissive lighting
- Bulbous bow cone geometry
- 6 attachment points (balconies, funnels)
- Scale: 1.8x
- Music: Orchestral Pop Symphony at 120 BPM

**Key Parts:**
- `hull` - Main ship body (18×6×80)
- `deck1-3` - Tiered passenger decks
- `bridge` - Navigation bridge
- `funnel1-2` - Glowing orange funnels
- `bow` - Pointed bow cone

#### 📦 Container Vessel "Neon Stack" v1.0
**Features:**
- Large cargo hold deck (21×0.5×98)
- 4 colorful container stacks with neon emissive materials:
  - Green stack (`#00ff88`)
  - Red stack (`#ff6b6b`)
  - Cyan stack (`#4ecdc4`)
  - Yellow stack (`#ffe66d`)
- Twin dock cranes with articulated arms
- 6 attachment points (container stacks, cranes)
- Scale: 1.5x
- Music: Future Bass / Techno at 128 BPM

**Key Parts:**
- `hull` - Wide cargo hull (22×4×100)
- `deck` - Flat container deck
- `bridge` - Offset navigation bridge
- `crane1-2` + `crane1-2arm` - Articulated dock cranes
- `containerStack1-4` - Colorful container piles

#### 🛢️ Oil Tanker "Flame Runner" v1.0
**Features:**
- Massive VLCC hull (20×8×120) - largest vessel in fleet
- Iconic flare stack with glowing orange tip (`#ff4400`)
- Bulbous bow for ocean efficiency
- 3 cargo hatches for oil loading
- Superstructure with bridge
- 6 attachment points (flare stack, hatches, superstructure)
- Scale: 1.2x
- Music: Dubstep / Industrial at 140 BPM

**Key Parts:**
- `hull` - Massive tanker body
- `bow` - Pointed bow cone
- `superstructure` - Crew quarters
- `bridge` - Navigation bridge
- `flareStack` + `flareTip` - Burning flare with cone tip
- `hatch1-3` - Cargo loading hatches

---

## Example Prompts for Creating Similar Ships

### Container Vessel Prompts

**For Jules:**
```
Add a new container ship to Harbor Glow! Create "Container Vessel 'StackMaster 4000' v1.0" 
in src/blueprints/ships.json using Vessel Blueprint Protocol v1.0.

Design specs:
- Ultra-wide hull for mega-container capacity
- 6 container stacks in alternating colors (cyan, magenta, orange)
- Heavy-lift gantry cranes with extended reach arms
- Bridge positioned mid-ship for visibility
- Scale: 1.6x
- Emissive containers with pulsing potential
- 8 attachment points (cranes + all container stacks)
- Contributor: "Jules"

Reference the existing "Neon Stack" for geometry patterns.
```

**For Gemini:**
```
Create "Container Vessel 'Cargo Titan' v1.0" in src/blueprints/ships.json.
Use Vessel Blueprint Protocol v1.0.

Include:
- Double-wide cargo deck for intermodal containers
- Automated rail-mounted cranes (3x)
- Bridge superstructure at stern
- Distinctive blue hull with orange crane accents
- 5 container stacks in varying heights (realistic loading pattern)
- Scale: 1.4x
- 7 attachment points
- Contributor: "Gemini"
```

### Oil Tanker Prompts

**For Claude:**
```
Design an Oil Tanker "Black Pearl v1.0" for Harbor Glow.
Add to src/blueprints/ships.json using Vessel Blueprint Protocol v1.0.

Features:
- Sleek black/dark grey hull (supertanker class)
- Prominent flare stack with animated flame effect potential
- Multiple cargo compartments (use hatch geometry)
- Helipad on superstructure roof
- Anti-collision lighting rig
- Scale: 1.3x
- Purple emissive accents for modern feel
- 8 attachment points (flare, hatches, helipad, lights)
- Contributor: "Claude"
```

**For Cursor:**
```
Add "Oil Tanker 'Midnight Voyager' v1.0" to the ships registry.
Follow Vessel Blueprint Protocol v1.0 in src/blueprints/ships.json.

Design elements:
- Deep blue hull with rust-streak details (emissive hints)
- Twin flare stacks for a modern tanker
- Accommodations block with multiple deck levels
- Pipeline loading manifold on deck
- Scale: 1.25x
- Red safety lighting for night operations
- 6 attachment points
- Contributor: "Cursor"
```

### Feature-Specific Prompts

**For Copilot:**
```
Enhance the container ship "Neon Stack" with additional crane detail.
Modify src/blueprints/ships.json - add articulated crane arms that extend 
over the container stacks. Use box primitives with precise positioning.
Make cranes glow amber (`#ffaa00`) when upgrades are installed.
```

**For any AI:**
```
Create a new ship type: LNG Carrier "Cryo Queen v1.0"

This specialized tanker carries liquefied natural gas with:
- Spherical LNG tanks (use cylinders with creative sizing)
- Cryogenic pipeline systems
- Specialized loading arms
- Red hazard lighting
- White/silver color scheme with blue accents
- Scale: 1.35x
- 6 attachment points on the spherical tanks
- Add to src/blueprints/ships.json per Vessel Blueprint Protocol v1.0
```

## Questions?

Check the schema at the top of `src/blueprints/ships.json` or look at existing ships for examples.

Happy shipbuilding! 🚢✨
