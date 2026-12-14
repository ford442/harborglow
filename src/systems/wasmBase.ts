// Where the browser fetches WASM binaries from.
//
// Production always reads `${BASE_URL}wasm/` (the committed release builds).
// In the dev server only, `?wasm=debug` redirects to `${BASE_URL}wasm-debug/`,
// which vite.config.ts serves from `cpp/.build/debug/` (`make -C cpp debug-wasm`).
// `import.meta.env.DEV` is a build-time constant, so the override branch is
// removed from production bundles.

export function wasmAssetBase(): string {
  const env = (import.meta as { env?: { BASE_URL?: string; DEV?: boolean } }).env
  const base = env?.BASE_URL ?? './'
  if (env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('wasm') === 'debug') {
    return `${base}wasm-debug/`
  }
  return `${base}wasm/`
}
