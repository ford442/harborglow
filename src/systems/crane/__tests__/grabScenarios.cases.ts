import type { GrabScenario } from '../grabScenario'

const P: [number, number, number] = [10, 10, 0]
const lock = { twistlock: true }

/** Scripted grabs. Keep each one about a single behaviour; baselines live in __snapshots__. */
export const GRAB_SCENARIOS: GrabScenario[] = [
  {
    // #287 headline bug: the bind's own glide tripped the capture gate.
    name: 'still hook, 1.5 m off, twistlock held',
    points: [['funnel1', P]],
    start: { x: 10, y: 10, z: 1.5 },
    durationS: 1,
    input: () => lock,
  },
  {
    name: 'magnet pull from 4 m, then bind',
    points: [['funnel1', P]],
    start: { x: 6, y: 10, z: 0 },
    durationS: 3,
    input: () => lock,
  },
  {
    // Operator flies in at 2 m/s and lets go of the stick 1 m short.
    name: 'joystick approach at 2 m/s',
    points: [['funnel1', P]],
    start: { x: 10, y: 10, z: -6 },
    durationS: 4,
    input: (t) => (t < 2.5 ? { ...lock, leftActive: true, leftY: 0.2 } : lock),
  },
  {
    // KNIFE EDGE: 3 m/s stick + ~3 m/s magnet assist reads ≈ captureVelocity (6),
    // so WHEN the gate opens depends on sub-frame sampling (lock 1.03–1.30 s across
    // frame rates). Counts must still match: one lock cue, one install.
    name: 'joystick approach at 3 m/s (capture-gate edge)',
    points: [['funnel1', P]],
    start: { x: 10, y: 10, z: -6 },
    durationS: 3,
    input: (t) => (t < 5 / 3 ? { ...lock, leftActive: true, leftY: 0.3 } : lock),
    compareTiming: false,
  },
  {
    // Bind glides the hook UP 1.5 m; then the operator pays out cable.
    // Pre-#287 the stale cableDepth popped the hook back on the first winch tick.
    name: 'grab from below, then winch out',
    points: [['funnel1', P]],
    start: { x: 10, y: 8.5, z: 0 },
    durationS: 1.5,
    input: (t) => (t < 0.6 ? lock : { winchOut: true }),
  },
  {
    // Hull heaves ±0.4 m and surges ±0.6 m (4 s period) under a still hook.
    name: 'swaying hull, hook 3 m off',
    points: [['funnel1', P]],
    start: { x: 7, y: 10, z: 0 },
    durationS: 4,
    input: () => lock,
    hull: (t) => [0, 0.4 * Math.sin((Math.PI / 2) * t), 0.6 * Math.sin((Math.PI / 2) * t + 1)],
  },
  {
    name: 'fly-through at 12 m/s is never grabbed',
    points: [['funnel1', P]],
    start: { x: 10, y: 10, z: -6 },
    durationS: 1.5,
    input: (t) => (t < 1.2 ? { ...lock, leftActive: true, leftY: 1 } : lock),
  },
]
