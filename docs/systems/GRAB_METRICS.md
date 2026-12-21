# Grab metrics & headless grab scenarios

The crane grab (magnet pull → 150 ms bind glide → install) has bugs you can't see
in play. #287 fixed three of them by reading code. This page covers the tooling
that makes the next one show up as a failing test.

## Pieces

| File | Role |
|---|---|
| `src/systems/crane/grabController.ts` | The per-frame grab flow. `AttachmentSystemManager` owns one and calls `step()`/`endFrame()` from `useFrame`; presentation (lock sound, shake, celebration) is injected via `GrabEffects`. |
| `src/systems/crane/grabMetrics.ts` | `GrabMetricsRecorder` (the counters) and the optional live probe. |
| `src/systems/crane/grabScenario.ts` | `runGrabScenario(scenario, fps)`: real `stepCrane` on fixed 1/60 s ticks + the real controller once per render frame. No React, no GPU, no wall clock. |
| `src/systems/crane/__tests__/grabScenarios.cases.ts` | The scripted grabs. |
| `src/systems/crane/__tests__/grabScenarios.test.ts` | Runs every case at 20/30/60/144 fps. |
| `src/components/GrabMetricsOverlay.tsx` | Live counters in the game, `?grabMetrics=1`. |

## Metrics

- **time to lock / install**: sim seconds from the start (overlay: from *reset*) to the first lock cue / install.
- **lock cues**: sound + shake + sway settle. One per clean grab.
- **binds / bind cancels**: a cancel is a bind that ended without installing.
- **max hook snap**: largest per-frame hook displacement beyond `HOOK_SNAP_SPEED_LIMIT` (25 m/s, above any continuous motion) × max(dt, 1/60). Continuous motion scores 0; a pose pop scores its size.

## What the suite asserts

1. Deterministic: the same run twice gives identical metrics.
2. Frame-rate invariant: counts and snap match 60 fps exactly; times match within 0.1 s (one 20 fps frame plus one sim tick). A case marked `compareTiming: false` sits on a threshold on purpose and checks counts only.
3. Invariants at every rate: no bind cancels, ≤ 1 lock cue per install, no hook pops, a 12 m/s fly-through is never grabbed.
4. Baselines: `__snapshots__/grabScenarios.test.ts.snap`. Update with `npx vitest run src/systems/crane -u` only for an intended feel change, and say why in the commit.

The suite fails when any of the #287 faults is re-introduced: velocity sampled before own writes, stale trolley/cable depth, or the unsubstepped magnet.

## Adding a scenario

Add an entry to `GRAB_SCENARIOS`: ship points, start pose, `input(t)` (`CraneAxes` per sim tick, `twistlock: true` to hold the lock), optional `hull(t)` for a moving hull and `config` overrides. Run with `-u` once and review the new snapshot.

## Production

`GrabMetricsRecorder` is a few hundred bytes. With no `?grabMetrics=1` no probe is installed, and the controller does one null check per event. The overlay works in production builds, so a player report can be checked against live counters.
