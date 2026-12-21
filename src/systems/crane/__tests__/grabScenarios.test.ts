// Headless grab scenarios: the real stepCrane + GrabController, scripted, at
// 20/30/60/144 fps. Baselines are the committed snapshot next to this file
// (__snapshots__/grabScenarios.test.ts.snap); update with `vitest -u` only when a
// change to the grab feel is intended, and say why in the commit.
import { describe, expect, it } from 'vitest'
import { GRAB_SCENARIO_FPS, runGrabScenario, type GrabScenarioResult } from '../grabScenario'
import { GRAB_SCENARIOS } from './grabScenarios.cases'

/** Lock/install time may differ by one 20 fps frame plus one sim tick. */
const TIME_EPS_S = 0.1
const SNAP_EPS_M = 1e-6

const r3 = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000)

function baseline(r: GrabScenarioResult) {
  return {
    timeToLockS: r3(r.timeToLockS),
    timeToInstallS: r3(r.timeToInstallS),
    lockCues: r.lockCues,
    binds: r.binds,
    bindCancels: r.bindCancels,
    installs: r.installs,
    maxHookSnapM: r3(r.maxHookSnapM),
  }
}

describe.each(GRAB_SCENARIOS.map((s) => [s.name, s] as const))('%s', (_name, scenario) => {
  const results = GRAB_SCENARIO_FPS.map((fps) => runGrabScenario(scenario, fps))
  const ref = results[GRAB_SCENARIO_FPS.indexOf(60)]

  it('is deterministic (same run twice ⇒ identical metrics)', () => {
    expect(runGrabScenario(scenario, 60)).toEqual(ref)
  })

  it.each(results.map((r) => [r.fps, r] as const))('counts at %i fps match 60 fps', (_fps, r) => {
    expect({
      lockCues: r.lockCues,
      binds: r.binds,
      bindCancels: r.bindCancels,
      installs: r.installs,
      locked: r.timeToLockS !== null,
    }).toEqual({
      lockCues: ref.lockCues,
      binds: ref.binds,
      bindCancels: ref.bindCancels,
      installs: ref.installs,
      locked: ref.timeToLockS !== null,
    })
    expect(Math.abs(r.maxHookSnapM - ref.maxHookSnapM)).toBeLessThanOrEqual(SNAP_EPS_M)
  })

  it.runIf(scenario.compareTiming !== false).each(results.map((r) => [r.fps, r] as const))(
    'timing at %i fps is within ε of 60 fps',
    (_fps, r) => {
      for (const key of ['timeToLockS', 'timeToInstallS'] as const) {
        const a = r[key]
        const b = ref[key]
        if (a === null || b === null) expect(a).toBe(b)
        else expect(Math.abs(a - b)).toBeLessThanOrEqual(TIME_EPS_S)
      }
    },
  )

  it('matches the committed baseline', () => {
    expect(Object.fromEntries(results.map((r) => [`${r.fps}fps`, baseline(r)]))).toMatchSnapshot()
  })
})

describe('grab invariants (any frame rate)', () => {
  const all = GRAB_SCENARIOS.flatMap((s) => GRAB_SCENARIO_FPS.map((fps) => ({ s, r: runGrabScenario(s, fps) })))

  it('never cancels a bind or fires more than one lock cue per install', () => {
    for (const { s, r } of all) {
      expect({ name: s.name, fps: r.fps, cancels: r.bindCancels }).toEqual({ name: s.name, fps: r.fps, cancels: 0 })
      expect(r.lockCues).toBeLessThanOrEqual(Math.max(1, r.installs))
    }
  })

  it('never pops the hook', () => {
    for (const { r } of all) expect(r.maxHookSnapM).toBeLessThanOrEqual(SNAP_EPS_M)
  })

  it('never grabs a hook flying past faster than captureVelocity', () => {
    const fly = all.filter(({ s }) => s.name.startsWith('fly-through'))
    expect(fly).toHaveLength(GRAB_SCENARIO_FPS.length)
    for (const { r } of fly) expect(r.lockCues).toBe(0)
  })
})
