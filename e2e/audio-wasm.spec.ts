import { expect, test } from './helpers'

test('shared WASM AudioWorklet initializes and publishes analysis', async ({ page }) => {
  await page.goto('/?wireframe=0')
  await expect.poll(() => page.evaluate(() => globalThis.crossOriginIsolated))
    .toBe(true)

  const wasmResponse = await page.request.get('/wasm/harborglow_audio_shared.wasm')
  expect(wasmResponse.ok()).toBe(true)
  expect(wasmResponse.headers()['content-type']).toContain('application/wasm')
  expect(await page.evaluate(async () => {
    const response = await fetch('./wasm/harborglow_audio_shared.wasm')
    return WebAssembly.validate(await response.arrayBuffer())
  })).toBe(true)

  await page.getByRole('button', { name: 'New Game' }).click()
  await expect.poll(
    () => page.evaluate(() => {
      const runtime = (window as unknown as {
        harborglowAudioRuntime?: { status: string }
      }).harborglowAudioRuntime
      return runtime?.status
    }),
    { timeout: 20_000 },
  ).toMatch(/shared-(simd|scalar)/)

  await page.evaluate(() => {
    const runtime = (window as unknown as {
      harborglowAudioRuntime: {
        trigger(note: string, duration: number, options: object): number[]
      }
    }).harborglowAudioRuntime
    runtime.trigger('A4', 0.5, { waveform: 2, velocity: 1 })
  })

  await expect.poll(
    () => page.evaluate(() => {
      const runtime = (window as unknown as {
        harborglowAudioRuntime: {
          getAnalysis(): { rms: number; waveform: Float32Array }
        }
      }).harborglowAudioRuntime
      const analysis = runtime.getAnalysis()
      return {
        rms: analysis.rms,
        nonzero: [...analysis.waveform].some((sample) => Math.abs(sample) > 1e-5),
      }
    }),
    { timeout: 10_000 },
  ).toMatchObject({ nonzero: true })
})

test('scheduled notes land on their frame in an OfflineAudioContext', async ({ page }) => {
  await page.goto('/?wireframe=0')
  await expect.poll(() => page.evaluate(() => globalThis.crossOriginIsolated))
    .toBe(true)
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect.poll(
    () => page.evaluate(() => 'harborglowAudioRuntime' in window),
    { timeout: 20_000 },
  ).toBe(true)

  // 1,000 sixteenth notes at 140 BPM, all queued before rendering starts, then
  // rendered offline through the real worklet + WASM engine.
  const result = await page.evaluate(async () => {
    const SAMPLE_RATE = 48000
    const NOTES = 1000
    const framesPerStep = SAMPLE_RATE * 60 / 140 / 4
    const firstFrame = 1000.3
    const length = Math.ceil(firstFrame + NOTES * framesPerStep) + 4096
    const offline = new OfflineAudioContext(2, length, SAMPLE_RATE)
    type Runtime = {
      status: string
      init(): Promise<void>
      noteOn(note: number, options: object): number
    }
    const singleton = (window as unknown as { harborglowAudioRuntime: Runtime })
      .harborglowAudioRuntime
    const RuntimeClass = singleton.constructor as new (options: object) => Runtime
    const runtime = new RuntimeClass({ context: offline })
    await runtime.init()

    const targets: number[] = []
    for (let i = 0; i < NOTES; i++) {
      const at = (firstFrame + i * framesPerStep) / SAMPLE_RATE
      targets.push(Math.round(at * SAMPLE_RATE))
      runtime.noteOn(440, {
        at,
        waveform: 1, // square: non-zero from its first sample
        velocity: 1,
        envelope: { attack: 0.0001, decay: 0.002, sustain: 0, release: 0.001 },
      })
    }
    const rendered = (await offline.startRendering()).getChannelData(0)

    const onsets: number[] = []
    let quiet = 1000
    for (let i = 0; i < rendered.length; i++) {
      const level = Math.abs(rendered[i])
      if (level > 1e-3 && quiet >= 1000) onsets.push(i)
      quiet = level < 1e-4 ? quiet + 1 : 0
    }
    let worst = 0
    for (let i = 0; i < Math.min(onsets.length, targets.length); i++) {
      worst = Math.max(worst, Math.abs(onsets[i] - targets[i]))
    }
    return { status: runtime.status, onsets: onsets.length, worst }
  })

  expect(result.status).toMatch(/shared-(simd|scalar)/)
  expect(result.onsets).toBe(1000)
  expect(result.worst).toBeLessThanOrEqual(1)
})

test('delay off gives a dry signal', async ({ page }) => {
  await page.goto('/?wireframe=0')
  await expect.poll(() => page.evaluate(() => globalThis.crossOriginIsolated))
    .toBe(true)
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect.poll(
    () => page.evaluate(() => 'harborglowAudioRuntime' in window),
    { timeout: 20_000 },
  ).toBe(true)

  // One 440 Hz sine from 0.1 s to 0.3 s, rendered twice: delay and chorus off
  // with the tap level at maximum, then with a 250 ms echo.
  const { dry, echo } = await page.evaluate(async () => {
    const SAMPLE_RATE = 48000
    type Runtime = {
      status: string
      init(): Promise<void>
      setEffects(options: object): void
      noteOn(note: number, options: object): number
    }
    const singleton = (window as unknown as { harborglowAudioRuntime: Runtime })
      .harborglowAudioRuntime
    const RuntimeClass = singleton.constructor as new (options: object) => Runtime

    const render = async (delaySeconds: number) => {
      const offline = new OfflineAudioContext(2, SAMPLE_RATE, SAMPLE_RATE)
      const runtime = new RuntimeClass({ context: offline })
      await runtime.init()
      runtime.setEffects({ delaySeconds, delayFeedback: 0, chorusDepth: 0, delayMix: 1 })
      runtime.noteOn(440, {
        at: 0.1,
        duration: 0.2,
        waveform: 0,
        velocity: 1,
        envelope: { attack: 0.001, decay: 0.001, sustain: 1, release: 0.005 },
      })
      const buffer = await offline.startRendering()
      const peak = (from: number, to: number) => buffer.getChannelData(0)
        .subarray(from * SAMPLE_RATE, to * SAMPLE_RATE)
        .reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
      // "tail" starts after the dry note's release has ended.
      return { status: runtime.status, note: peak(0.15, 0.28), tail: peak(0.32, 0.6) }
    }

    return { dry: await render(0), echo: await render(0.25) }
  })

  expect(dry.status).toMatch(/shared-(simd|scalar)/)
  // VOICE_GAIN alone. A tap leaking into the dry path would raise this.
  expect(dry.note).toBeCloseTo(0.32, 2)
  expect(dry.tail).toBe(0)
  // Positive control: the same window does hear an echo when delay is on.
  expect(echo.tail).toBeGreaterThan(0.25)
})
