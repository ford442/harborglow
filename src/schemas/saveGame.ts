import * as v from 'valibot'

// =============================================================================
// SAVE GAME SCHEMA — the final (current-version) shape of a game save, checked
// after the migration ladder in src/utils/storage_manager.ts has run.
//
// The one schema that is imported statically: the save is read synchronously at
// boot (App's "Continue" button, loadSavedState), so it cannot wait on a dynamic
// import(). It only pulls in the handful of valibot primitives below.
//
// It rejects saves that are structurally broken (ships is not a list, a number
// field holds a string, ...). It is deliberately lenient about everything
// sessionSlice.loadSavedState already defaults or clamps field by field:
// unknown keys pass through (looseObject), every field is optional, and enum-ish
// strings (cameraMode, weather, season, ...) are only checked to be strings.
// A save that fails here is backed up, never discarded (see storage_manager).
// =============================================================================

const num = v.nullish(v.number())
const bool = v.nullish(v.boolean())
const str = v.nullish(v.string())
const obj = v.nullish(v.looseObject({}))
const vec3 = v.tuple([v.number(), v.number(), v.number()])

const ShipSchema = v.looseObject({
  id: v.string(),
  type: v.string(),
})

const UpgradeSchema = v.looseObject({
  shipId: v.string(),
  partName: v.string(),
})

const TugboatStateSchema = v.looseObject({
  position: vec3,
  velocity: vec3,
  throttle: v.number(),
  steering: v.number(),
  heading: v.number(),
})

const SaveGameSchema = v.looseObject({
  ships: v.optional(v.array(ShipSchema)),
  craneUpgrades: v.optional(v.array(UpgradeSchema)),
  musicEnabled: bool,
  currentSong: str,
  bpm: num,
  lyricsSize: num,
  lightIntensity: num,
  timeOfDay: num,
  cameraMode: str,
  shipVersions: obj,
  shipSailTimes: obj,
  shipDockedStatus: obj,
  weather: str,
  weatherIntensity: num,
  qualityPreset: str,
  qualityMode: str,
  twistlockEngaged: bool,
  craneHeight: num,
  craneRotation: num,
  boothTier: num,
  dashboardPresets: obj,
  dashboardLayout: obj,
  dashboardFollow: obj,
  operationMode: str,
  tugboatState: v.nullish(TugboatStateSchema),
  tugboatDockedCount: num,
  tugboatWinTriggered: bool,
  tugboatFirstTimeViewed: bool,
  salvageContracts: v.nullish(v.array(v.unknown())),
  salvageSuccessfulTows: num,
  tugboatCareerStats: obj,
  tugboatUpgrades: obj,
  waveParams: obj,
  isStormActive: bool,
  windDirection: num,
  windStrength: num,
  harborCredits: num,
  unlockedShopItems: v.nullish(v.array(v.string())),
  economyData: str,
  season: str,
  wildlifeDensity: num,
  enableMarineLife: bool,
  authoredShows: obj,
})

/** `null` when the save has the current shape, otherwise a one-line reason. */
export function checkSaveShape(save: unknown): string | null {
  const result = v.safeParse(SaveGameSchema, save)
  if (result.success) return null
  const issue = result.issues[0]
  const path = v.getDotPath(issue) ?? '(root)'
  return `${path}: ${issue.message}`
}
