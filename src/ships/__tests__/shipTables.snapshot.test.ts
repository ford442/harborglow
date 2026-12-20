// =============================================================================
// PER-SHIP DATA SNAPSHOT
//
// Every value a ship type contributes to the game, projected into the shape of
// the tables it used to live in (one key per legacy table). The snapshot was
// recorded against the pre-registry code (35 `Record<ShipType, …>` tables in 21
// files) and must stay byte-identical as tables move into src/ships/: a diff
// here means a migration changed behaviour, not just where data lives.
// =============================================================================

import { describe, expect, it } from 'vitest'
import { SHIP_TYPES, TUG_TONS_BY_SHIP, normalizeSavedShipType, type ShipType } from '../../store/gameStoreTypes'
import { UPGRADE_TARGETS } from '../../store/useGameStore'
import { getBlueprint } from '../../types/ShipBlueprint'
import { BPM_BY_SHIP, ROOM_BY_SHIP, THEME_BASS, THEME_CHORDS } from '../../systems/music/MusicSystem'
import { createSynthChain } from '../../systems/music/musicSynthChains'
import { getLyrics } from '../../systems/music/lyrics'
import { getBandInfo } from '../../systems/music/musicTracks'
import { SHIP_BPM, authoredShowsV2, lightShowRegistry, lightShowRegistryV2 } from '../../systems/lightShows'
import { FACTORY_SHOW_EMITTERS } from '../../systems/lightShows/showEmitters'
import { cutawayRegistry } from '../../systems/cutaways'
import { SHIP_LENGTHS, SHIP_NAMES } from '../../systems/shipSpawner'
import {
  TRAFFIC_CARGOS,
  TRAFFIC_CONFIG,
  TRAFFIC_NAME_PREFIXES,
  TRAFFIC_PORTS,
  TRAFFIC_REPUTATION_VALUE,
} from '../../systems/trafficSystem'
import { TECH_UPGRADE_COUNTS } from '../../systems/techSystem'
import { SHIP_TYPE_LIGHT_COLORS } from '../../systems/attachmentSystem'
import { UPGRADE_CONFIGS, shipTypeColors, shipTypeLabels } from '../../components/upgrade/upgradeConfigs'
import { SHIP_COLORS } from '../../components/DesignSystem'
import { TOPBAR_SHIP_COLORS } from '../../components/hud/TopBar'
import { UPGRADE_CATEGORIES } from '../../components/hud/ShipStatusPanel'
import { SHOW_TITLES } from '../../components/hud/FestivalHUD'
import { SPAWNER_MENU } from '../../components/ShipSpawner'
import { SPECTATOR_COLORS, SPECTATOR_LABELS } from '../../scenes/mainScene/spectatorCamera'
import { distantShipColor, distantShipDimensions } from '../../scenes/DistantShipQueue'
import { BOB_OFFSETS, IMPOSTOR_COLORS, impostorSize } from '../../scenes/Ship'
import { getShipBeamEstimate } from '../../scenes/NightShipLights'
import { SHIP_LIGHT_COLORS } from '../../scenes/Water'
import { SHIP_MODEL_FILENAMES } from '../shipModelRegistry'
import type { Ship } from '../../store/gameStoreTypes'

function legacyView(type: ShipType) {
  const chain = createSynthChain(type)
  const menu = SPAWNER_MENU.find((entry) => entry.type === type)
  return {
    'music.BPM_BY_SHIP': BPM_BY_SHIP[type],
    'music.ROOM_BY_SHIP': ROOM_BY_SHIP[type],
    'music.createSynthChain': {
      bus: chain.bus,
      instruments: chain.instruments.map(({ waveform, envelope, volumeDb }) => ({ waveform, envelope, volumeDb })),
    },
    'music.lyrics': getLyrics(type),
    'music.bandTracks': getBandInfo(type),
    'lightShows.SHIP_BPM': SHIP_BPM[type],
    'lightShows.lightShowRegistry': lightShowRegistry[type],
    'lightShows.authoredShowsV2': authoredShowsV2[type] ?? null,
    'lightShows.lightShowRegistryV2': lightShowRegistryV2[type],
    'lightShows.FACTORY_SHOW_EMITTERS': FACTORY_SHOW_EMITTERS[type] ?? null,
    'cutaways.cutawayRegistry': cutawayRegistry[type],
    'shipSpawner.names': SHIP_NAMES[type],
    'shipSpawner.lengths': SHIP_LENGTHS[type],
    'traffic.turnaroundTimes': TRAFFIC_CONFIG.turnaroundTimes[type],
    'traffic.prefixes': TRAFFIC_NAME_PREFIXES[type],
    'traffic.ports': TRAFFIC_PORTS[type],
    'traffic.cargos': TRAFFIC_CARGOS[type],
    'traffic.baseValue': TRAFFIC_REPUTATION_VALUE[type],
    'upgradeConfigs.UPGRADE_CONFIGS': UPGRADE_CONFIGS[type],
    'upgradeConfigs.shipTypeLabels': shipTypeLabels[type],
    'upgradeConfigs.shipTypeColors': shipTypeColors[type],
    'store.UPGRADE_TARGETS': UPGRADE_TARGETS[type],
    'store.TUG_TONS_BY_SHIP': TUG_TONS_BY_SHIP[type],
    'techSystem.upgradeCounts': TECH_UPGRADE_COUNTS[type],
    'attachmentSystem.SHIP_TYPE_LIGHT_COLORS': SHIP_TYPE_LIGHT_COLORS[type],
    'DesignSystem.SHIP_COLORS': SHIP_COLORS[type],
    'TopBar.shipColors': TOPBAR_SHIP_COLORS[type],
    'ShipStatusPanel.UPGRADE_CATEGORIES': UPGRADE_CATEGORIES[type],
    'FestivalHUD.SHOW_TITLES': SHOW_TITLES[type] ?? null,
    'ShipSpawner.menu': menu ? { ...menu, type: undefined } : null,
    'spectatorCamera.labels': SPECTATOR_LABELS[type],
    'spectatorCamera.colors': SPECTATOR_COLORS[type],
    'DistantShipQueue.colors': { day: distantShipColor(type, false), night: distantShipColor(type, true) },
    'DistantShipQueue.dimensions': distantShipDimensions(type),
    'Ship.impostorColors': IMPOSTOR_COLORS[type],
    'Ship.impostorSize': impostorSize(type),
    'Ship.bobOffsets': BOB_OFFSETS[type],
    'NightShipLights.beam': getShipBeamEstimate({ type } as Ship),
    'Water.SHIP_LIGHT_COLORS': SHIP_LIGHT_COLORS[type] ? `#${SHIP_LIGHT_COLORS[type].getHexString()}` : null,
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
    expect({ chords: THEME_CHORDS, bass: THEME_BASS }).toMatchSnapshot()
  })

  it.each([...SHIP_TYPES])('%s', (type) => {
    expect(legacyView(type)).toMatchSnapshot()
  })
})
