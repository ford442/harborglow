// src/utils/storage_manager.ts - HarborGlow edition (inspired by ford442/storage_manager v2)
import { checkSaveShape } from '../schemas/saveGame';

export type GameState = {
  ships: any[];
  craneUpgrades: any[];
  musicEnabled: boolean;
  currentSong?: string;
  bpm?: number;
  lyricsSize?: number;
  lightIntensity?: number;
  timeOfDay?: number;
  cameraMode?: 'orbit' | 'crane-cockpit' | 'crane-shoulder' | 'crane-top' | 'ship-low' | 'ship-aerial' | 'ship-water' | 'ship-rig' | 'spectator' | 'transition' | 'crane' | 'booth' | 'onFoot';
  // Ship tracking data
  shipVersions?: Record<string, string>;
  shipSailTimes?: Record<string, number>;
  shipDockedStatus?: Record<string, boolean>;
  // Weather system
  weather?: 'clear' | 'rain' | 'fog' | 'storm';
  weatherIntensity?: number;
  // Rendering quality
  qualityPreset?: 'low' | 'medium' | 'high';
  /** Player graphics choice ('auto' or a preset); optional since save v4. */
  qualityMode?: 'auto' | 'low' | 'medium' | 'high';
  // Crane state
  twistlockEngaged?: boolean;
  craneHeight?: number;
  craneRotation?: number;
  // Booth tier (1=standard, 3=arctic)
  boothTier?: 1 | 2 | 3;
  // Per-viewport monitor camera presets
  dashboardPresets?: {
    crane?: string;
    hook?: string;
    drone?: string;
    underwater?: string;
  };
  // Operator-cabin dashboard layout + per-feed follow (optional; validated on load)
  dashboardLayout?: { mode?: string; order?: string[] };
  dashboardFollow?: Record<string, boolean>;
  // Tugboat mode state
  operationMode?: 'crane' | 'tugboat' | 'walking';
  tugboatState?: {
    position: [number, number, number];
    velocity: [number, number, number];
    throttle: number;
    steering: number;
    heading: number;
  };
  tugboatDockedCount?: number;
  tugboatWinTriggered?: boolean;
  tugboatFirstTimeViewed?: boolean;
  salvageContracts?: any[];
  salvageSuccessfulTows?: number;
  tugboatCareerStats?: {
    totalTonsAssisted?: number;
    cleanTows?: number;
    nightRescues?: number;
    iceEscorts?: number;
  };
  tugboatUpgrades?: {
    heavy_tow_winch?: boolean;
    cavitation_suppression_jets?: boolean;
    searchlight_rig?: boolean;
    dynamic_positioning_assist?: boolean;
  };
  waveParams?: { amplitude: number; speed: number; chaos: number };
  isStormActive?: boolean;
  windDirection?: number;
  windStrength?: number;
  /** Single wallet (Harbor Credits) — v4+. */
  harborCredits?: number;
  unlockedShopItems?: string[];
  /** @deprecated v3 wallet field; read only by the v3→v4 migration. */
  money?: number;
  economyData?: string;
  season?: 'spring' | 'summer' | 'fall' | 'winter';
  wildlifeDensity?: number;
  enableMarineLife?: boolean;
  /** Forked light shows keyed by ship type. Absent on saves written before the cue editor. */
  authoredShows?: Record<string, unknown>;
  // add more as needed
};


// =============================================================================
// SAVE LAYOUT
//
// What lands here is decided by `getSerializableState()` in
// `src/store/gameStoreTypes.ts` — that projection is the authoritative list of
// persisted fields. Everything it omits (crane kinematics, camera transforms,
// live wildlife/events, in-flight missions and install queues) is ephemeral by
// design. See docs/STORE.md.
//
// Writes are always driven by the single save subscription in `useGameStore.ts`;
// nothing else should call `saveGameState` during normal play.
//
// VERSIONING (docs/STORE.md "Save versions"):
//   - The storage key is fixed from v4 on. A schema change bumps SAVE_VERSION
//     and adds `migrations[SAVE_VERSION - 1]`; it never renames the key.
//   - Older builds wrote under their own key; LEGACY_KEYS lists them, newest
//     first, so a player who skipped versions is still found.
//   - Loading runs the ladder `from → from+1 → … → SAVE_VERSION`, then checks
//     the result against the valibot schema in src/schemas/saveGame.ts.
//   - A save that cannot be read (bad JSON, unknown or newer version, a failing
//     migration, wrong shape) is copied verbatim to `harborglow-save-backup-<ts>`
//     and reported to the player. It is never overwritten or removed until that
//     copy exists. A save that is migrated is backed up the same way first.
// =============================================================================

const STORAGE_KEY = 'harborglow-save-v4';
/** Current save schema version. Bump it together with a new `migrations` entry. */
export const SAVE_VERSION = 4;
const VERSION = `${SAVE_VERSION}.0`;

/** Keys written by older builds, newest first. Read only, never written. */
const LEGACY_KEYS = ['harborglow-save-v3'] as const;

export const SAVE_BACKUP_PREFIX = 'harborglow-save-backup-';

export const saveGameState = (state: GameState): void => {
  if (!isSafeToReplace(STORAGE_KEY)) {
    console.error(`💾 Save skipped: the stored save could not be read and could not be backed up, so it is left untouched`);
    return;
  }
  const payload = {
    ...state,
    _meta: { version: VERSION, savedAt: new Date().toISOString(), type: 'game' }
  };
  const raw = JSON.stringify(payload);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch (e) {
    console.error('💾 Save failed', e);
    return;
  }
  lastTrustedRaw = raw;
  console.log('💾 Saved to storage_manager (v2)');
};

// =============================================================================
// MIGRATION LADDER
// =============================================================================

/** One step: a save at version `n` in, the same save at version `n + 1` out. */
export type SaveMigration = (save: GameState) => GameState;

/**
 * v3 → v4: the two ledgers became one. `money` was the persisted wallet and
 * `economyData.state.harborCredits` was a second, in-memory one; the migrated
 * balance is their sum so no player loses credits they had earned.
 */
export const migrateV3 = (parsed: GameState & { economyData?: string }): GameState => {
  let legacyEconomyCredits = 0;
  if (parsed.economyData) {
    try {
      const economy = JSON.parse(parsed.economyData);
      const credits = economy?.state?.harborCredits;
      if (typeof credits === 'number' && Number.isFinite(credits)) {
        legacyEconomyCredits = credits;
      }
    } catch {
      // Unreadable economy blob — fall back to the money field alone.
    }
  }

  const migrated: GameState = {
    ...parsed,
    harborCredits: (parsed.money ?? 0) + legacyEconomyCredits,
    unlockedShopItems: parsed.unlockedShopItems ?? [],
  };
  delete migrated.money;
  console.log(`🔀 Migrated v3 save → v4 (${migrated.harborCredits} HC)`);
  return migrated;
};

/**
 * `migrations[n]` turns a version-n save into a version-(n+1) save. Keys are
 * the version migrated FROM. Every version from the oldest supported one up to
 * SAVE_VERSION - 1 needs an entry, with a fixture in
 * src/utils/__tests__/fixtures/save-v<n>.json.
 */
export const migrations: Readonly<Record<number, SaveMigration>> = {
  3: migrateV3,
};

/** Oldest version the ladder can start from. */
export const OLDEST_SAVE_VERSION = Math.min(...Object.keys(migrations).map(Number), SAVE_VERSION);

/** `'4.0'` / `'4'` / `4` → 4; anything else → null. */
export function parseSaveVersion(version: unknown): number | null {
  if (typeof version === 'number') return Number.isInteger(version) && version > 0 ? version : null;
  if (typeof version !== 'string') return null;
  const match = /^(\d+)(?:\.\d+)*$/.exec(version.trim());
  if (!match) return null;
  const major = Number(match[1]);
  return major > 0 ? major : null;
}

/** Runs `ladder[from]`, `ladder[from + 1]`, … until the save is at `target`. Throws on a gap. */
export function migrateSave(
  save: GameState,
  fromVersion: number,
  ladder: Readonly<Record<number, SaveMigration>> = migrations,
  target: number = SAVE_VERSION,
): GameState {
  let current = save;
  for (let version = fromVersion; version < target; version++) {
    const step = ladder[version];
    if (!step) throw new Error(`no migration from save v${version} to v${version + 1}`);
    current = step(current);
  }
  return current;
}

// =============================================================================
// LOADING
// =============================================================================

type SaveLoadFailure =
  | 'corrupt'           // not JSON, or not an object
  | 'unknown-version'   // no readable _meta.version
  | 'future-version'    // written by a newer build than this one
  | 'migration-failed'  // no ladder path, or a step threw
  | 'invalid-shape';    // migrated, but fails src/schemas/saveGame.ts

export type SaveLoadResult =
  | { status: 'empty' }
  | { status: 'loaded'; state: GameState; key: string; fromVersion: number }
  | {
      status: 'failed';
      key: string;
      reason: SaveLoadFailure;
      detail: string;
      version: number | null;
      /** Where the untouched raw save was copied; null if the copy failed (the save is then left in place and never written over). */
      backupKey: string | null;
    };

type Decoded =
  | { ok: true; state: GameState; fromVersion: number }
  | { ok: false; reason: SaveLoadFailure; detail: string; version: number | null };

/** Pure: raw localStorage string → migrated, validated save (or why not). Never throws. */
function decodeSave(raw: string): Decoded {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return { ok: false, reason: 'corrupt', detail: `not JSON (${(e as Error).message})`, version: null };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'corrupt', detail: 'not an object', version: null };
  }
  const meta = (parsed as { _meta?: { version?: unknown } })._meta;
  const version = parseSaveVersion(meta?.version);
  if (version === null) {
    return { ok: false, reason: 'unknown-version', detail: `version ${JSON.stringify(meta?.version ?? null)}`, version: null };
  }
  if (version > SAVE_VERSION) {
    return { ok: false, reason: 'future-version', detail: `save v${version} is newer than this build (v${SAVE_VERSION})`, version };
  }
  let state: GameState;
  try {
    state = migrateSave(parsed as GameState, version);
  } catch (e) {
    return { ok: false, reason: 'migration-failed', detail: (e as Error).message, version };
  }
  const shapeError = checkSaveShape(state);
  if (shapeError) {
    return { ok: false, reason: 'invalid-shape', detail: shapeError, version };
  }
  return { ok: true, state, fromVersion: version };
}

/** The raw string most recently written or loaded cleanly at STORAGE_KEY: safe to overwrite. */
let lastTrustedRaw: string | null = null;
/** Raw strings already copied to a backup key this session → that key. */
const backedUp = new Map<string, string>();
/** Failures already reported, so a re-render does not log the same warning again. */
const reported = new Set<string>();

function listBackupKeys(): string[] {
  const keys: string[] = [];
  const storage = localStorage as Storage & { key?: (i: number) => string | null };
  if (typeof storage.key !== 'function' || typeof storage.length !== 'number') return keys;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(SAVE_BACKUP_PREFIX)) keys.push(key);
  }
  return keys.sort();
}

/** Every `harborglow-save-backup-*` key, oldest first. */
export const listSaveBackups = (): string[] => listBackupKeys();

/**
 * Copies `raw` verbatim to a fresh backup key and reads it back. Returns the
 * key, or null if storage refused (quota) — callers must then leave the
 * original in place. Idempotent per raw string, also across sessions.
 */
function backupRaw(raw: string): string | null {
  const known = backedUp.get(raw);
  if (known && localStorage.getItem(known) === raw) return known;
  for (const key of listBackupKeys()) {
    if (localStorage.getItem(key) === raw) {
      backedUp.set(raw, key);
      return key;
    }
  }
  // Date.now() is fine here: storage is outside the deterministic sim.
  let key = `${SAVE_BACKUP_PREFIX}${Date.now()}`;
  for (let n = 1; localStorage.getItem(key) !== null; n++) key = `${SAVE_BACKUP_PREFIX}${Date.now()}-${n}`;
  try {
    localStorage.setItem(key, raw);
  } catch (e) {
    console.error('💾 Could not back up the save', e);
    return null;
  }
  if (localStorage.getItem(key) !== raw) return null;
  backedUp.set(raw, key);
  return key;
}

/**
 * True when whatever is stored at `key` may be overwritten or removed: nothing
 * there, a save this session wrote or loaded, a current-version save that
 * loads, or anything else once a verified backup of it exists.
 */
function isSafeToReplace(key: string): boolean {
  const raw = localStorage.getItem(key);
  if (raw === null || raw === lastTrustedRaw) return true;
  const decoded = decodeSave(raw);
  if (decoded.ok && decoded.fromVersion === SAVE_VERSION) return true;
  return backupRaw(raw) !== null;
}

/**
 * Reads the newest save present (current key, then legacy keys), migrating and
 * validating it. Never writes over or deletes anything: a save that fails to
 * load is copied to a backup key and reported in the result; a save that is
 * migrated is backed up before the first write can replace it.
 */
export function readSave(): SaveLoadResult {
  for (const key of [STORAGE_KEY, ...LEGACY_KEYS]) {
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    const decoded = decodeSave(raw);
    if (decoded.ok) {
      if (decoded.fromVersion < SAVE_VERSION) {
        backupRaw(raw);
      } else if (key === STORAGE_KEY) {
        lastTrustedRaw = raw;
      }
      return { status: 'loaded', state: decoded.state, key, fromVersion: decoded.fromVersion };
    }
    const backupKey = backupRaw(raw);
    const failure: SaveLoadResult = {
      status: 'failed',
      key,
      reason: decoded.reason,
      detail: decoded.detail,
      version: decoded.version,
      backupKey,
    };
    if (!reported.has(raw)) {
      reported.add(raw);
      console.warn(`⚠️ Save at "${key}" could not be loaded (${decoded.reason}: ${decoded.detail}); ${backupKey ? `kept as "${backupKey}"` : 'left in place'}`);
    }
    return failure;
  }
  return { status: 'empty' };
}

/** The loadable save, or null when there is none or it failed (see readSave for why). */
export const loadGameState = (): GameState | null => {
  const result = readSave();
  return result.status === 'loaded' ? result.state : null;
};

/** Player-facing explanation of a failed load, for the main menu. */
export function describeSaveProblem(result: SaveLoadResult): string | null {
  if (result.status !== 'failed') return null;
  const why = result.reason === 'future-version'
    ? `it was made by a newer version of HarborGlow (save v${result.version})`
    : result.reason === 'corrupt'
      ? 'the save data is damaged'
      : 'it could not be converted to this version';
  const where = result.backupKey
    ? `A copy has been kept safe under "${result.backupKey}".`
    : 'It has been left untouched; free some browser storage so a backup copy can be made.';
  return `Your saved harbor could not be loaded because ${why}. ${where}`;
}

export const clearSave = () => {
  // New Game drops the save on purpose, but never one that failed to load and
  // has no backup yet.
  for (const key of [STORAGE_KEY, ...LEGACY_KEYS]) {
    if (isSafeToReplace(key)) localStorage.removeItem(key);
  }
  lastTrustedRaw = null;
};

/** Test helper: forget per-session caches (trusted raw, backups made, warnings logged). */
export function resetSaveSessionForTests(): void {
  lastTrustedRaw = null;
  backedUp.clear();
  reported.clear();
}
