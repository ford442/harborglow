import { test, expect, attachConsoleCollector } from './helpers'
import type { Page } from '@playwright/test'

/**
 * Operator-cabin dashboard layouts (docs/systems/DASHBOARD.md): switching
 * single / 2up / quad / main+side shows the right number of feeds without
 * remounting the 3D <canvas> or any feed, per-feed follow and target persist
 * across a reload, and a narrow viewport falls back to one feed.
 *
 * The cabin only mounts in-game, which needs a WebGPU adapter:
 *   PLAYWRIGHT_WEBGPU=1 npx playwright test e2e/multiview-layout.spec.ts
 * Skips in CI (SwiftShader there has no WebGPU).
 */
/**
 * SwiftShader's WebGPU adapter logs "Instance dropped in popErrorScope" once
 * the harbor renders, on main as well (no dashboard interaction needed). It is
 * an adapter artefact, so that exact message is ignored; any other console or
 * page error still fails the spec.
 */
const KNOWN_ADAPTER_ERROR = /^Instance dropped in popErrorScope$/
const realErrors = (errors: string[]) => errors.filter((e) => e !== '' && !KNOWN_ADAPTER_ERROR.test(e))

if (process.env.PLAYWRIGHT_WEBGPU) {
  test.use({
    // Page errors are asserted below through realErrors().
    allowPageErrors: true,
    launchOptions: {
      // Optional: point at a preinstalled Chromium when the pinned build is absent.
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
      args: [
        '--enable-unsafe-webgpu',
        '--enable-features=Vulkan',
        '--use-vulkan=swiftshader',
        '--use-webgpu-adapter=swiftshader',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--disable-dev-shm-usage',
      ],
    },
  })
}

async function bootCabin(page: Page, button: 'New Game' | 'Continue') {
  test.skip(!process.env.PLAYWRIGHT_WEBGPU, 'needs a WebGPU adapter: set PLAYWRIGHT_WEBGPU=1 (skips in CI)')
  await page.goto('/?wireframe=0&screenshot=1')
  const hasGpu = await page.evaluate(() => !!navigator.gpu)
  test.skip(!hasGpu, 'navigator.gpu is absent')
  await page.getByRole('button', { name: button }).click()
  const outcome = await Promise.race([
    page.getByTestId('webgpu-fatal-overlay').waitFor({ timeout: 120_000 }).then(() => 'fatal' as const, () => 'pending' as const),
    page.getByTestId('camera-multiview-controls').waitFor({ timeout: 120_000 }).then(() => 'ready' as const, () => 'pending' as const),
  ])
  test.skip(outcome === 'fatal', 'app probe rejected this adapter (WebGPU fatal overlay)')
  expect(outcome, 'dashboard controls did not appear within 120 s').toBe('ready')
}

/** Ids of the dashboard feeds currently displayed. */
const visibleFeeds = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-dashboard-panel]'))
      .filter((el) => el.style.display !== 'none')
      .map((el) => el.dataset.dashboardPanel!),
  )

async function pickLayout(page: Page, id: string) {
  await page.locator(`[data-layout="${id}"]`).click()
}

test('layouts switch without remounting, and layout/follow/target survive a reload', async ({ page }) => {
  test.setTimeout(300_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const consoleErrors = attachConsoleCollector(page)
  await bootCabin(page, 'New Game')

  await page.getByRole('button', { name: 'Show dashboard controls' }).click()

  // Tag the scene canvas and every feed canvas; a remount would drop the tag.
  await page.evaluate(() => {
    document.querySelectorAll('canvas').forEach((c) => { (c as unknown as { __hgTag: boolean }).__hgTag = true })
  })
  const canvasCount = await page.locator('canvas').count()

  for (const [layout, count] of [['single', 1], ['2up', 2], ['quad', 4], ['focus', 4]] as const) {
    await pickLayout(page, layout)
    await expect(page.locator(`[data-layout="${layout}"]`)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => visibleFeeds(page).then((v) => v.length)).toBe(count)
  }
  expect(await page.locator('canvas').count()).toBe(canvasCount)
  expect(await page.evaluate(() => Array.from(document.querySelectorAll('canvas')).every((c) => (c as unknown as { __hgTag?: boolean }).__hgTag === true))).toBe(true)

  // Per-feed follow + target.
  await pickLayout(page, '2up')
  await page.locator('[data-feed-follow="hook"]').click()
  await expect(page.locator('[data-feed-follow="hook"]')).toHaveText('HOLD')
  await page.locator('[data-feed-target="crane"]').selectOption('orbit-overview')

  // Let the debounced autosave write, then open the saved game in a second tab
  // of the same context (same localStorage). A page.reload() here tears down
  // the first page's WebGPU device mid-frame, which SwiftShader reports as
  // "Instance dropped in popErrorScope".
  await page.waitForTimeout(1_500)
  consoleErrors.detach()
  expect(realErrors(consoleErrors.errors), consoleErrors.errors.join('\n')).toHaveLength(0)
  const page2 = await page.context().newPage()
  const errors2 = attachConsoleCollector(page2)
  await page.close()
  await page2.setViewportSize({ width: 1440, height: 900 })
  await bootCabin(page2, 'Continue')
  // The save is loaded before the cabin mounts: the first frame already shows 2up.
  await expect.poll(() => visibleFeeds(page2).then((v) => v.length)).toBe(2)
  await expect(page2.locator('[data-layout="2up"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page2.locator('[data-feed-follow="hook"]')).toHaveText('HOLD')
  await expect(page2.locator('[data-feed-target="crane"]')).toHaveValue('orbit-overview')

  // Narrow screen: one feed, stored layout kept for wider screens.
  await page2.setViewportSize({ width: 600, height: 900 })
  await expect.poll(() => visibleFeeds(page2).then((v) => v.length)).toBe(1)
  await expect(page2.getByTestId('dashboard-narrow-note')).toBeVisible()
  await page2.setViewportSize({ width: 1440, height: 900 })
  await expect.poll(() => visibleFeeds(page2).then((v) => v.length)).toBe(2)

  errors2.detach()
  expect(realErrors(errors2.errors), errors2.errors.join('\n')).toHaveLength(0)
})
