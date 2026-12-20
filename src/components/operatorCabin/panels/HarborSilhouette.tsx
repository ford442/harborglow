import { useRef, useEffect } from 'react';
import { fxRandom } from '../../../utils/fx';

// =============================================================================
// HARBOR SILHOUETTE - Empty state artwork
// =============================================================================

export function HarborSilhouette() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId: number
    const stars = Array.from({ length: 30 }, () => ({
      x: fxRandom(),
      y: fxRandom() * 0.6,
      size: fxRandom() * 1.5 + 0.5,
      phase: fxRandom() * Math.PI * 2,
      speed: 0.5 + fxRandom() * 1.5
    }))

    const render = (time: number) => {
      const w = canvas.width
      const h = canvas.height
      const t = time * 0.001

      // Background gradient (deep navy to black)
      const bg = ctx.createLinearGradient(0, 0, 0, h)
      bg.addColorStop(0, '#02040a')
      bg.addColorStop(0.5, '#0a1224')
      bg.addColorStop(1, '#0d1a2e')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)

      // Stars
      stars.forEach(star => {
        const twinkle = 0.4 + 0.6 * Math.sin(t * star.speed + star.phase)
        ctx.fillStyle = `rgba(200, 220, 255, ${twinkle})`
        ctx.beginPath()
        ctx.arc(star.x * w, star.y * h, star.size, 0, Math.PI * 2)
        ctx.fill()
      })

      // Water area
      const waterY = h * 0.65
      const waterGrad = ctx.createLinearGradient(0, waterY, 0, h)
      waterGrad.addColorStop(0, '#0a1a2e')
      waterGrad.addColorStop(1, '#020510')
      ctx.fillStyle = waterGrad
      ctx.fillRect(0, waterY, w, h - waterY)

      // Shimmering reflections
      for (let i = 0; i < 8; i++) {
        const y = waterY + (i + 1) * (h - waterY) / 9
        const shimmer = 0.15 + 0.1 * Math.sin(t * 2 + i * 1.3)
        const width = w * (0.3 + 0.4 * Math.sin(i * 0.7))
        const x = w * 0.5 + Math.sin(t * 0.5 + i) * w * 0.15 - width / 2
        ctx.fillStyle = `rgba(0, 180, 255, ${shimmer})`
        ctx.fillRect(x, y, width, 1)
      }

      // Dock silhouette
      ctx.fillStyle = '#050a12'
      ctx.fillRect(0, h - 20, w, 20)

      // Crane silhouette
      ctx.fillStyle = '#070f1a'
      // Crane base
      ctx.fillRect(w * 0.15, h - 45, 8, 25)
      // Crane arm
      ctx.beginPath()
      ctx.moveTo(w * 0.19, h - 45)
      ctx.lineTo(w * 0.19, h - 65)
      ctx.lineTo(w * 0.55, h - 58)
      ctx.lineTo(w * 0.55, h - 52)
      ctx.closePath()
      ctx.fill()
      // Crane cabin
      ctx.fillRect(w * 0.16, h - 50, 10, 8)

      // Small ship silhouette in distance
      ctx.fillStyle = '#080e18'
      ctx.beginPath()
      ctx.moveTo(w * 0.65, h - 22)
      ctx.lineTo(w * 0.75, h - 22)
      ctx.lineTo(w * 0.78, h - 18)
      ctx.lineTo(w * 0.63, h - 18)
      ctx.closePath()
      ctx.fill()

      // Lighthouse / dock light glow
      const lightX = w * 0.08
      const lightY = h - 35
      const glowPulse = 0.6 + 0.4 * Math.sin(t * 1.5)

      // Glow
      const glow = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, 25)
      glow.addColorStop(0, `rgba(0, 212, 170, ${0.4 * glowPulse})`)
      glow.addColorStop(1, 'transparent')
      ctx.fillStyle = glow
      ctx.fillRect(lightX - 25, lightY - 25, 50, 50)

      // Light point
      ctx.fillStyle = `rgba(0, 255, 200, ${glowPulse})`
      ctx.beginPath()
      ctx.arc(lightX, lightY, 2.5, 0, Math.PI * 2)
      ctx.fill()

      // Rotating lighthouse beam
      const beamAngle = t * 0.8
      ctx.save()
      ctx.translate(lightX, lightY)
      ctx.rotate(beamAngle)
      const beamGrad = ctx.createLinearGradient(0, 0, 60, 0)
      beamGrad.addColorStop(0, `rgba(0, 212, 170, ${0.25 * glowPulse})`)
      beamGrad.addColorStop(1, 'transparent')
      ctx.fillStyle = beamGrad
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(60, -6)
      ctx.lineTo(60, 6)
      ctx.closePath()
      ctx.fill()
      ctx.restore()

      animId = requestAnimationFrame(render)
    }

    animId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(animId)
  }, [])

  return (
    <canvas
      ref={canvasRef}
      width={228}
      height={140}
      style={{
        width: '100%',
        height: '140px',
        borderRadius: '8px',
        display: 'block',
        marginBottom: '12px',
      }}
    />
  )
}
