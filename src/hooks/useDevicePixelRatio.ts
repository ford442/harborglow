import { useEffect, useState } from 'react'

function currentDpr(): number {
  return typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
}

/**
 * `window.devicePixelRatio`, re-read when it changes (window dragged to another
 * monitor, browser zoom). A `resolution` media query only matches the current
 * ratio, so it is re-registered after every change.
 */
export function useDevicePixelRatio(): number {
  const [dpr, setDpr] = useState(currentDpr)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    let query: MediaQueryList | null = null
    const onChange = () => {
      setDpr(currentDpr())
      listen()
    }
    const listen = () => {
      query?.removeEventListener('change', onChange)
      query = window.matchMedia(`(resolution: ${currentDpr()}dppx)`)
      query.addEventListener('change', onChange)
    }
    listen()
    return () => query?.removeEventListener('change', onChange)
  }, [])

  return dpr
}
