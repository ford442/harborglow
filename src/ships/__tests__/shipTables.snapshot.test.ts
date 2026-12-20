// =============================================================================
// PER-SHIP DATA SNAPSHOT
//
// Every value a ship type contributes to the game, projected into the shape of
// the tables it used to live in (one key per legacy table). The snapshot was
// recorded against the pre-registry code (35 `Record<ShipType, …>` tables in 21
// files, commit "test(ships): snapshot every per-ship table…") and now reads the
// registry: a diff here means a definition changed what the game does.
// =============================================================================

import { describe, expect, it } from 'vitest'
import { SHIPS, SHIP_TYPES, type ShipType } from '../registry'
import { getShipContent } from '../content'
import { normalizeSavedShipType } from '../../store/gameStoreTypes'
import { getBlueprint } from '../../types/ShipBlueprint'
import { createSynthChain } from '../../systems/music/musicSynthChains'
import { SHIP_BPM, getAuthoredShowsV2, lightShowRegistry, lightShowRegistryV2 } from '../../systems/lightShows'
import { FACTORY_SHOW_EMITTERS } from '../../systems/lightShows/showEmitters'
import { getCutawayPlan } from '../../systems/cutaways'
import { SHIP_COLORS } from '../../components/DesignSystem'
import { SHIP_MODEL_FILENAMES } from '../shipModelRegistry'

const THEME = getShipContent('cruise')!.song!

function legacyView(type: ShipType) {
  const ship = SHIPS[type]
  const chain = createSynthChain(type)
  const { silhouette } = ship.model
  return {
    'music.BPM_BY_SHIP': ship.audio.bpm,
    'music.ROOM_BY_SHIP': ship.audio.room,
    'music.createSynthChain': {
      bus: chain.bus,
      instruments: chain.instruments.map(({ waveform, envelope, volumeDb }) => ({ waveform, envelope, volumeDb })),
    },
    'music.lyrics': ship.audio.lyrics,
    'music.bandTracks': ship.audio.band,
    'lightShows.SHIP_BPM': SHIP_BPM[type],
    'lightShows.lightShowRegistry': lightShowRegistry[type],
    'lightShows.authoredShowsV2': getAuthoredShowsV2()[type] ?? null,
    'lightShows.lightShowRegistryV2': lightShowRegistryV2[type],
    'lightShows.FACTORY_SHOW_EMITTERS': FACTORY_SHOW_EMITTERS[type] ?? null,
    'cutaways.cutawayRegistry': getCutawayPlan(type),
    'shipSpawner.names': ship.spawn.names,
    'shipSpawner.lengths': ship.model.length,
    'traffic.turnaroundTimes': ship.spawn.traffic.turnaroundMinutes,
    'traffic.prefixes': ship.spawn.traffic.namePrefixes,
    'traffic.ports': ship.spawn.traffic.ports,
    'traffic.cargos': ship.spawn.traffic.cargos,
    'traffic.baseValue': ship.spawn.traffic.reputationValue,
    'upgradeConfigs.UPGRADE_CONFIGS': ship.upgrades,
    'upgradeConfigs.shipTypeLabels': ship.display.name,
    'upgradeConfigs.shipTypeColors': ship.display.colors.primary,
    'store.UPGRADE_TARGETS': ship.upgradeTarget,
    'store.TUG_TONS_BY_SHIP': ship.ops.tugTons,
    'techSystem.upgradeCounts': ship.upgradeTarget,
    'attachmentSystem.SHIP_TYPE_LIGHT_COLORS': ship.display.rigColor,
    'DesignSystem.SHIP_COLORS': SHIP_COLORS[type],
    'TopBar.shipColors': ship.display.colors.primary,
    'ShipStatusPanel.UPGRADE_CATEGORIES': ship.display.statusCategories,
    'FestivalHUD.SHOW_TITLES': ship.show.title ?? null,
    'ShipSpawner.menu': ship.display.menu ? { label: ship.display.name, ...ship.display.menu, type: undefined } : null,
    'spectatorCamera.labels': ship.camera.spectator.label,
    'spectatorCamera.colors': ship.camera.spectator.color,
    'DistantShipQueue.colors': { day: silhouette.day, night: silhouette.night },
    'DistantShipQueue.dimensions': { length: silhouette.length, width: silhouette.width, height: silhouette.height },
    'Ship.impostorColors': ship.display.colors.primary,
    'Ship.impostorSize': ship.model.impostorSize,
    'Ship.bobOffsets': ship.model.bob,
    'NightShipLights.beam': ship.model.beam,
    'Water.SHIP_LIGHT_COLORS': ship.model.waterLightColor,
    'shipModelRegistry.SHIP_MODEL_FILENAMES': SHIP_MODEL_FILENAMES[type] ?? null,
  }
}

describe('per-ship data snapshot', () => {
  it('ship types, in order', () => {
    expect([...SHIP_TYPES]).toMatchSnapshot()
  })

  it('legacy ids resolve', () => {
    expect({
      save: normalizeSavedShipType('icebreaker-yamal'),
      blueprint: getBlueprint('icebreaker-yamal')?.id ?? null,
    }).toMatchSnapshot()
  })

  it('harbor theme (every ship plays it, #295)', () => {
    expect({ chords: THEME.chords, bass: THEME.bass }).toMatchSnapshot()
  })

  it.each([...SHIP_TYPES])('%s', (type) => {
    expect(legacyView(type)).toMatchSnapshot()
  })
})
