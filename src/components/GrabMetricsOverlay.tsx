// =============================================================================
// GRAB METRICS OVERLAY — live crane-grab counters, opt-in with ?grabMetrics=1
//
// Installs the live GrabMetricsRecorder that AttachmentSystemManager's
// GrabController reports to, and shows the same numbers the headless scenario
// suite snapshots (docs/systems/GRAB_METRICS.md). Off by default in every
// build: without the param no probe exists and the controller skips recording.
// =============================================================================

import { useEffect, useState } from 'react'
import {
  GrabMetricsRecorder,
  HOOK_SNAP_SPEED_LIMIT,
  setLiveGrabProbe,
  type GrabMetrics,
} from '../systems/crane/grabMetrics'

const REFRESH_MS = 250

function isGrabMetricsEnabled(): boolean {
  if (typeof window === 'undefined') return false
  const v = new URLSearchParams(window.location.search).get('grabMetrics')
  return v === '1' || v === 'true'
}

const fmtS = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)} s`)

export default function GrabMetricsOverlay() {
  const [enabled] = useState(isGrabMetricsEnabled)
  const [recorder] = useState(() => new GrabMetricsRecorder())
  const [m, setM] = useState<GrabMetrics>(recorder.metrics)

  useEffect(() => {
    if (!enabled) return
    setLiveGrabProbe(recorder)
    const id = window.setInterval(() => setM({ ...recorder.metrics }), REFRESH_MS)
    return () => {
      window.clearInterval(id)
      setLiveGrabProbe(null)
    }
  }, [enabled, recorder])

  if (!enabled) return null

  const bad = (cond: boolean) => (cond ? { color: '#ff6b6b' } : undefined)
  return (
    <div
      data-testid="grab-metrics-overlay"
      style={{
        position: 'fixed', top: 8, left: 8, zIndex: 99999,
        font: '11px/1.5 monospace', color: '#0ff', background: 'rgba(0,0,0,0.72)',
        padding: '6px 8px', border: '1px solid #0aa', borderRadius: 4, minWidth: 190,
      }}
    >
      <div style={{ fontWeight: 'bold' }}>GRAB METRICS</div>
      <div>time to lock&nbsp;&nbsp;&nbsp;{fmtS(m.timeToLockS)}</div>
      <div>time to install {fmtS(m.timeToInstallS)}</div>
      <div>binds / installs {m.binds} / {m.installs}</div>
      <div style={bad(m.bindCancels > 0)}>bind cancels&nbsp;&nbsp;&nbsp;{m.bindCancels}</div>
      <div style={bad(m.lockCues > Math.max(1, m.installs))}>lock cues&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{m.lockCues}</div>
      <div style={bad(m.maxHookSnapM > 0)} title={`per-frame hook motion beyond ${HOOK_SNAP_SPEED_LIMIT} m/s`}>
        max hook snap&nbsp;&nbsp;{m.maxHookSnapM.toFixed(3)} m
      </div>
      <button
        type="button"
        onClick={() => { recorder.reset(); setM({ ...recorder.metrics }) }}
        style={{ marginTop: 4, font: 'inherit', color: '#0ff', background: 'transparent', border: '1px solid #0aa', cursor: 'pointer' }}
      >
        reset
      </button>
    </div>
  )
}
