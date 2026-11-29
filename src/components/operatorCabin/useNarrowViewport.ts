import { useEffect, useState } from 'react'
import { DASHBOARD_NARROW_MAX_WIDTH } from '../../systems/dashboard/dashboardLayout'

const QUERY = `(max-width: ${DASHBOARD_NARROW_MAX_WIDTH}px)`

function matches(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(QUERY).matches
}

/** True while the viewport is at most DASHBOARD_NARROW_MAX_WIDTH wide. */
export function useNarrowViewport(): boolean {
  const [narrow, setNarrow] = useState(matches)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia(QUERY)
    const onChange = () => setNarrow(mql.matches)
    onChange()
    mql.addEventListener?.('change', onChange)
    return () => mql.removeEventListener?.('change', onChange)
  }, [])
  return narrow
}
