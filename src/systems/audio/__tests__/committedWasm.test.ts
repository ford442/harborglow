// @vitest-environment node
// Guards the committed engine binaries against a protocol change in cpp/ that
// was not followed by the "WASM rebuild" workflow. A stale binary does not fail
// loudly in the game: AudioRuntime falls back to native Web Audio.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AUDIO_MEMORY_PAGES, COMMAND_BYTES, PROTOCOL_VERSION } from '../audioProtocol'

interface EngineExports {
  _initialize?(): void
  dsp_audio_engine_protocol_version?(): number
  dsp_audio_engine_command_bytes?(): number
}

async function instantiateEngine(fileName: string): Promise<EngineExports> {
  const path = fileURLToPath(
    new URL(`../../../../public/wasm/${fileName}`, import.meta.url))
  const module = await WebAssembly.compile(await readFile(path))
  const memory = new WebAssembly.Memory({
    initial: AUDIO_MEMORY_PAGES,
    maximum: AUDIO_MEMORY_PAGES,
    shared: true,
  })

  const imports: Record<string, Record<string, WebAssembly.ImportValue>> = {}
  for (const { module: namespace, name, kind } of WebAssembly.Module.imports(module)) {
    if (kind !== 'memory' && kind !== 'function') {
      throw new Error(`${fileName}: unexpected ${kind} import ${namespace}.${name}`)
    }
    imports[namespace] ??= {}
    imports[namespace][name] = kind === 'memory' ? memory : () => 0
  }

  const instance = await WebAssembly.instantiate(module, imports)
  const exports = instance.exports as unknown as EngineExports
  exports._initialize?.()
  return exports
}

describe.each([
  'harborglow_audio_shared.wasm',
  'harborglow_audio_shared_simd.wasm',
])('committed %s', (fileName) => {
  it('speaks the command protocol in audioProtocol.ts', async () => {
    const engine = await instantiateEngine(fileName)

    expect({
      protocolVersion: engine.dsp_audio_engine_protocol_version?.(),
      commandBytes: engine.dsp_audio_engine_command_bytes?.(),
    }, 'stale binary: run the "WASM rebuild" workflow against this branch')
      .toEqual({ protocolVersion: PROTOCOL_VERSION, commandBytes: COMMAND_BYTES })
  })
})
