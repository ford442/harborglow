#!/usr/bin/env node
// Light-budget bench: GPU frame time with 1 and 3 fully rigged ships.
//
// Needs a real GPU (software adapters give meaningless numbers) and a built,
// served app. Run on the reference machine:
//
//   npm run build && npm run preview -- --port 4173 &
//   npm run bench:lights -- --url http://localhost:4173/ --quality high
//
// Options:
//   --url <base>        app URL (default http://localhost:4173/)
//   --quality <q>       low | medium | high (fixed tier; adaptive is off in screenshot mode)
//   --ships <list>      comma-separated ship counts (default 1,3)
//   --warmup <s>        seconds before sampling each scenario (default 6)
//   --sample <s>        seconds of sampling per scenario (default 10)
//   --lighting tiled    evaluate three's TiledLighting instead of the forward light loop
//   --headless          run headless (only meaningful if the browser still gets a hardware adapter)
//
// Prints one JSON object: per scenario, mean/p95 GPU ms from timestamp queries
// (null without `timestamp-query`) and mean/p95 wall frame ms. Paste it into
// docs/RENDERER.md "Rig lights" as the baseline.

import { chromium } from 'playwright'

function parseArgs(argv) {
  const out = { url: 'http://localhost:4173/', quality: 'high', ships: [1, 3], warmup: 6, sample: 10, lighting: null, headless: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => argv[++i]
    if (a === '--url') out.url = next()
    else if (a === '--quality') out.quality = next()
    else if (a === '--ships') out.ships = next().split(',').map(Number).filter((n) => n > 0)
    else if (a === '--warmup') out.warmup = Number(next())
    else if (a === '--sample') out.sample = Number(next())
    else if (a === '--lighting') out.lighting = next()
    else if (a === '--headless') out.headless = true
  }
  return out
}

function stats(values) {
  if (values.length === 0) return { mean: null, p95: null, n: 0 }
  const sorted = [...values].sort((a, b) => a - b)
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(0.95 * sorted.length))]
  return { mean: Number(mean.toFixed(3)), p95: Number(p95.toFixed(3)), n: values.length }
}

const opts = parseArgs(process.argv.slice(2))
const url = new URL(opts.url)
url.searchParams.set('screenshot', '1')
url.searchParams.set('frameBudget', '1')
if (opts.lighting) url.searchParams.set('lighting', opts.lighting)

const browser = await chromium.launch({
  headless: opts.headless,
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
await page.goto(url.toString())

// Main menu → game. The bench drives the store directly once the debug hooks exist.
await page.getByRole('button', { name: 'New Game' }).click()
await page.waitForFunction(() => window.webgpuProbe !== undefined && !!window.harborglowDebug?.frameStats, null, { timeout: 120_000 })
const probeOk = await page.evaluate(() => window.webgpuProbe?.ok === true)
if (!probeOk) {
  console.error('No WebGPU adapter: run headed on the reference GPU (software adapters are not a baseline).')
  await browser.close()
  process.exit(1)
}

const probe = await page.evaluate(() => window.webgpuProbe)
const results = { url: url.toString(), quality: opts.quality, lighting: opts.lighting ?? 'forward', adapter: probe?.adapterInfo ?? null, scenarios: [] }

await page.evaluate((q) => window.harborglowDebug.setQualityMode(q), opts.quality)

for (const count of opts.ships) {
  await page.evaluate((n) => {
    const d = window.harborglowDebug
    // Clear the harbor, then spawn and fully rig `n` ships of different types.
    const types = d.shipTypes()
    d.clearShips()
    for (let i = 0; i < n; i++) d.spawnShip(types[i % types.length])
    d.rigAllShips()
    if (n >= 3) d.startFestival()
  }, count)

  await page.waitForTimeout(opts.warmup * 1000)

  const samples = await page.evaluate(async (ms) => {
    const gpu = []
    const frame = []
    let last = performance.now()
    const end = last + ms
    await new Promise((resolve) => {
      const tick = (now) => {
        frame.push(now - last)
        last = now
        const stats = window.harborglowDebug.frameStats()
        if (stats.gpu.available) gpu.push(stats.gpu.renderMs + stats.gpu.computeMs)
        if (now < end) requestAnimationFrame(tick)
        else resolve()
      }
      requestAnimationFrame(tick)
    })
    const s = window.harborglowDebug.frameStats()
    return { gpu, frame, rigLights: s.rigLights, dpr: s.dpr, drawCalls: s.frame.drawCalls, triangles: s.frame.triangles }
  }, opts.sample * 1000)

  results.scenarios.push({
    ships: count,
    rigLightsSubmitted: samples.rigLights,
    dpr: samples.dpr,
    drawCalls: samples.drawCalls,
    triangles: samples.triangles,
    gpuMs: stats(samples.gpu),
    frameMs: stats(samples.frame),
  })
}

console.log(JSON.stringify(results, null, 2))
await browser.close()
