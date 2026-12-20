/**
 * Resolves Three's GPU timestamp queries once per frame into `gpuTiming`.
 * Mounted whenever the renderer was created with `gpuTiming: true`; it must
 * be, or Three's timestamp query pool fills up and warns.
 */

import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { createGpuTimestampResolver, rendererTracksTimestamps, resetGpuTiming } from './gpuTiming'

export default function GpuTimingMonitor() {
  const gl = useThree((s) => s.gl)
  const resolve = useMemo(
    () => (rendererTracksTimestamps(gl) ? createGpuTimestampResolver(gl) : null),
    [gl],
  )

  useEffect(() => () => resetGpuTiming(), [gl])

  useFrame(() => {
    resolve?.()
  })

  return null
}
