import { bootToFatalOverlay, expect, test } from './helpers'

/**
 * Network behaviour on a machine with no WebGPU adapter (CI SwiftShader is one):
 * the "WebGPU required" overlay is the intended outcome, so the page must not
 * spend bandwidth on assets only the harbor scene could use, and must not
 * request its menu audio more than once.
 */
test.describe('No-WebGPU network hygiene', () => {
  test('menu audio is fetched once per file, with no HEAD pre-flight and no aborts', async ({ page }) => {
    const audio: { method: string; path: string }[] = []
    const failed: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/audio/')) audio.push({ method: r.method(), path: new URL(r.url()).pathname })
    })
    page.on('requestfailed', (r) => {
      if (/\/(audio|models)\//.test(r.url())) failed.push(`${r.url()} ${r.failure()?.errorText}`)
    })

    await bootToFatalOverlay(page)
    // Let any straggling load (e.g. the loading-screen loop) start before counting.
    await page.waitForTimeout(1_500)

    expect(audio.filter((r) => r.method !== 'GET'), 'no HEAD/other pre-flights').toEqual([])
    const perFile = new Map<string, number>()
    for (const r of audio) perFile.set(r.path, (perFile.get(r.path) ?? 0) + 1)
    for (const [path, count] of perFile) {
      expect(count, `${path} requested ${count}×`).toBe(1)
    }
    expect(failed, 'no cancelled/aborted audio or model requests').toEqual([])
  })

  test('no ship GLBs are fetched when WebGPU is unavailable', async ({ page }) => {
    const models: string[] = []
    page.on('request', (r) => {
      if (/\/models\/.*\.glb/.test(r.url())) models.push(`${r.method()} ${r.url()}`)
    })

    await bootToFatalOverlay(page)
    await page.waitForTimeout(1_500)

    const probe = await page.evaluate(
      () => (window as unknown as { webgpuProbe?: { ok: boolean } }).webgpuProbe,
    )
    expect(probe?.ok, 'precondition: this runner has no WebGPU').toBe(false)
    expect(models, 'preloads must be skipped when the probe fails').toEqual([])
  })
})
