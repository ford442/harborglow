#!/usr/bin/env bash
# =============================================================================
# build.sh — Convenience wrapper for the Emscripten build
#
# Usage:
#   ./build.sh                         # optimised release build (requires em++)
#   ./build.sh debug                   # debug WASM (DWARF + ASSERTIONS, no ASan)
#   ./build.sh debug-wasm              # same as debug
#   ./build.sh debug-native            # host ASan/UBSan tests
#   ./build.sh clean                   # clean artifacts
#   ./build.sh --allow-missing-emsdk   # skip when em++ is absent (exit 0)
#   ALLOW_MISSING_EMSDK=1 ./build.sh   # same skip via env
#   ALLOW_WASM_TOOLCHAIN_DRIFT=1 ./build.sh  # build with a non-pinned emsdk (manifest not rewritten)
#
# Prerequisites:
#   • Emscripten SDK ≥ 3.1:  https://emscripten.org/docs/getting_started/
#   • Run: source /path/to/emsdk/emsdk_env.sh   (sets up emcc / em++ in PATH)
# =============================================================================

set -euo pipefail
cd "$(dirname "$0")"

ALLOW_MISSING=0
TARGET="all"
for arg in "$@"; do
  case "$arg" in
    --allow-missing-emsdk)
      ALLOW_MISSING=1
      ;;
    all|debug|debug-wasm|debug-native|clean)
      TARGET="$arg"
      ;;
    "")
      ;;
    *)
      echo "Unknown argument: $arg  (use: all | debug | debug-wasm | debug-native | clean | --allow-missing-emsdk)"
      exit 1
      ;;
  esac
done

if [[ "${ALLOW_MISSING_EMSDK:-0}" == "1" ]]; then
  ALLOW_MISSING=1
fi

EMSDK_ENV=""
for candidate in "${EMSDK_ENV:-}" "$HOME"/emsdk/emsdk_env.sh; do
  if [[ -n "$candidate" && -f "$candidate" ]]; then
    EMSDK_ENV="$candidate"
    break
  fi
done

if [[ -n "$EMSDK_ENV" ]]; then
  # shellcheck source=/dev/null
  source "$EMSDK_ENV"
fi

if [[ "$TARGET" != "debug-native" && "$TARGET" != "clean" ]] && ! command -v em++ &>/dev/null; then
  if [[ "$ALLOW_MISSING" == "1" ]]; then
    echo "⚠️  Emscripten SDK not found; skipping wasm build (--allow-missing-emsdk)."
    exit 0
  fi
  echo "error: Emscripten SDK not found (em++ is not on PATH)." >&2
  echo "Install emsdk and source emsdk_env.sh, or pass --allow-missing-emsdk / ALLOW_MISSING_EMSDK=1 to skip." >&2
  exit 1
fi

SKIP_MANIFEST=0
if command -v em++ &>/dev/null; then
  EM_VERSION_LINE="$(em++ --version | head -1)"
  echo "🔧  em++ ${EM_VERSION_LINE}"

  # The committed binaries and manifest are produced by the emsdk pinned in
  # ci.yml; anything else writes provenance gate-wasm rejects. Only the
  # release build is affected — debug builds go to .build/debug/.
  if [[ "$TARGET" == "all" ]]; then
    PINNED="$(node ../scripts/emsdk-pin.mjs 2>/dev/null || true)"
    if [[ -n "$PINNED" ]] && ! grep -qE "(^|[^0-9.])${PINNED//./\\.}([^0-9.]|$)" <<<"$EM_VERSION_LINE"; then
      if [[ "${ALLOW_WASM_TOOLCHAIN_DRIFT:-0}" == "1" ]]; then
        echo "⚠️  em++ is not the pinned emsdk ${PINNED}; building anyway and leaving public/wasm/manifest.json untouched (ALLOW_WASM_TOOLCHAIN_DRIFT=1)." >&2
        SKIP_MANIFEST=1
      else
        echo "error: ci.yml pins emsdk ${PINNED} but this machine has: ${EM_VERSION_LINE}" >&2
        echo "  Install the pinned release:  emsdk install ${PINNED} && emsdk activate ${PINNED}" >&2
        echo "  Or set ALLOW_WASM_TOOLCHAIN_DRIFT=1 to build anyway (manifest is not rewritten; do not commit the binaries)." >&2
        exit 1
      fi
    fi
  fi
fi

case "$TARGET" in
  all)
    make all \
      CORE_EXPORTED_FUNCTIONS="$(node ../scripts/wasm-exports.mjs --emcc core)" \
      AUDIO_EXPORTED_FUNCTIONS="$(node ../scripts/wasm-exports.mjs --emcc audio)"
    ;;
  debug|debug-wasm)
    make debug-wasm \
      CORE_EXPORTED_FUNCTIONS="$(node ../scripts/wasm-exports.mjs --emcc core)" \
      AUDIO_EXPORTED_FUNCTIONS="$(node ../scripts/wasm-exports.mjs --emcc audio)"
    ;;
  debug-native)
    make debug-native
    ;;
  clean)
    make clean
    ;;
esac

if [[ "$TARGET" == "all" && "$SKIP_MANIFEST" == "0" ]]; then
  node ../scripts/write-wasm-manifest.mjs
fi
