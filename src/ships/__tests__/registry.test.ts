// =============================================================================
// SHIP REGISTRY CROSS-CHECKS + CONTENT-COMPLETENESS REPORT
//
// `satisfies Record<ShipType, …>` catches a missing ship, not a placeholder one.
// This suite checks each definition against ships.json and its own show data,
// and prints what every ship still lacks (lyrics, GLB, native V2 show, song).
//
// KNOWN_GAPS is the allowlist. The suite fails when a gap appears that is not
// listed (a new ship must declare what it ships without) and when a listed gap
// is closed (delete the entry so the list stays true).
// =============================================================================

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SHIPS, SHIP_TYPES, SHIP_TYPE_ALIASES, type ShipType } from '../registry'
import { getShipContent } from '../content'
import { SHIP_BLUEPRINTS, getBlueprint } from '../../types/ShipBlueprint'
import { getShipModelUrl } from '../shipModelRegistry'
import { PRESET_LOOP_BEATS } from '../../systems/lightShows'

const ROOT = join(__dirname, '..', '..', '..')

type Gap = 'lyrics' | 'glb' | 'nativeShow' | 'song' | 'upgradesNotOnBlueprint' | 'upgradeTargetMismatch' | 'statusPartsNotOnBlueprint' | 'emittersNotUpgradable'

/** Gaps that exist today, per ship. Shrink this list; never grow it to make a test pass. */
const KNOWN_GAPS: Record<Gap, Partial<Record<ShipType, string>>> = {
    lyrics: {
        bulk: 'no lyrics written yet',
        lng: 'no lyrics written yet',
        roro: 'no lyrics written yet',
        research: 'no lyrics written yet',
        droneship: 'no lyrics written yet',
    },
    glb: {
        icebreaker: 'Yamal GLB not authored (#203); procedural hull',
    },
    nativeShow: {
        container: 'classic V1 cues only',
        tanker: 'classic V1 cues only',
        bulk: 'classic V1 cues only',
        lng: 'classic V1 cues only',
        roro: 'classic V1 cues only',
        research: 'classic V1 cues only',
        droneship: 'classic V1 cues only',
        ferry: 'classic V1 cues only',
        trawler: 'classic V1 cues only',
        horizon: 'classic V1 cues only',
    },
    song: {
        container: 'plays the harbor theme (#295)',
        tanker: 'plays the harbor theme (#295)',
        bulk: 'plays the harbor theme (#295)',
        lng: 'plays the harbor theme (#295)',
        roro: 'plays the harbor theme (#295)',
        research: 'plays the harbor theme (#295)',
        droneship: 'plays the harbor theme (#295)',
        ferry: 'plays the harbor theme (#295)',
        trawler: 'plays the harbor theme (#295)',
        horizon: 'plays the harbor theme (#295)',
        fireboat: 'plays the harbor theme (#295)',
        icebreaker: 'plays the harbor theme (#295)',
    },
    // The hero trio's upgrade menu predates their ships.json attachment points.
    upgradesNotOnBlueprint: {
        cruise: 'menu lists balcony1-6/funnel/stern; blueprint has balcony0,1,5,6 + funnel1,2',
        container: 'menu lists top1-3/side1-2; blueprint has stack6, crane1-2, mast',
        tanker: 'menu lists flare/rail1-4/hull1-3; blueprint has flareStack, hatch1-4, railings',
    },
    upgradeTargetMismatch: {
        cruise: 'target 8, blueprint has 6 attachment points',
        container: 'target 10, blueprint has 9 attachment points',
        tanker: 'target 8, blueprint has 9 attachment points',
        droneship: 'target 6, blueprint has 8 attachment points',
    },
    statusPartsNotOnBlueprint: {
        cruise: 'HUD categories use pre-blueprint part names',
        container: 'HUD categories use pre-blueprint part names',
        tanker: 'HUD categories use pre-blueprint part names',
        bulk: 'HUD categories use pre-blueprint part names',
        lng: 'HUD categories use pre-blueprint part names',
        roro: 'HUD categories use pre-blueprint part names',
        research: 'HUD categories use pre-blueprint part names',
        droneship: 'HUD categories use pre-blueprint part names',
    },
    emittersNotUpgradable: {
        cruise: 'fireworks bind funnel1/funnel2, which the upgrade menu does not list',
    },
}

const attachmentPoints = (type: ShipType) => getBlueprint(type)?.attachmentPoints ?? []
const upgradeIds = (type: ShipType) => SHIPS[type].upgrades.map((u) => u.partName)

/** Every gap a ship has today, with the evidence. */
function findGaps(type: ShipType): Partial<Record<Gap, string>> {
    const ship = SHIPS[type]
    const content = getShipContent(type)!
    const points = new Set(attachmentPoints(type))
    const upgrades = new Set(upgradeIds(type))
    const gaps: Partial<Record<Gap, string>> = {}
    const missing = (ids: Iterable<string>, from: Set<string>) => [...new Set(ids)].filter((id) => !from.has(id))

    if (ship.audio.lyrics.length === 0) gaps.lyrics = 'no lyrics'
    const glbUrl = getShipModelUrl(type)
    if (!glbUrl || !existsSync(join(ROOT, 'public', glbUrl))) gaps.glb = glbUrl ? `${glbUrl} missing` : 'no GLB'
    if (!content.show.native) gaps.nativeShow = 'V1 cues only'
    if (!content.song) gaps.song = 'no song'

    const offBlueprint = missing(upgradeIds(type), points)
    if (offBlueprint.length) gaps.upgradesNotOnBlueprint = offBlueprint.join(', ')
    if (ship.upgradeTarget !== points.size) gaps.upgradeTargetMismatch = `target ${ship.upgradeTarget} vs ${points.size} points`
    const statusOff = missing(ship.display.statusCategories.flatMap((c) => c.parts), points)
    if (statusOff.length) gaps.statusPartsNotOnBlueprint = statusOff.join(', ')
    const emitterOff = missing(ship.show.emitters.map((e) => e.attachmentPoint), upgrades)
    if (emitterOff.length) gaps.emittersNotUpgradable = emitterOff.join(', ')
    return gaps
}

describe('ship registry', () => {
    it('keys each definition by its own type, in SHIP_TYPES order', () => {
        expect(SHIP_TYPES).toEqual(Object.keys(SHIPS))
        for (const type of SHIP_TYPES) expect(SHIPS[type].type).toBe(type)
    })

    it('has one blueprint per ship type and no blueprint without a definition', () => {
        for (const type of SHIP_TYPES) expect(getBlueprint(type)?.id, type).toBe(type)
        for (const blueprint of SHIP_BLUEPRINTS) expect(SHIP_TYPES, blueprint.id).toContain(blueprint.id)
    })

    it('resolves aliases to live types and never shadows one', () => {
        for (const [alias, type] of Object.entries(SHIP_TYPE_ALIASES)) {
            expect(SHIP_TYPES).toContain(type)
            expect(SHIP_TYPES).not.toContain(alias)
            expect(getBlueprint(alias)?.id).toBe(type)
        }
    })

    it.each([...SHIP_TYPES])('%s: definition is self-consistent', (type) => {
        const ship = SHIPS[type]
        const content = getShipContent(type)!
        const upgrades = upgradeIds(type)
        expect(new Set(upgrades).size, 'duplicate upgrade ids').toBe(upgrades.length)
        expect(ship.upgradeTarget).toBeGreaterThan(0)
        expect(ship.spawn.names.length).toBeGreaterThan(0)
        expect(ship.spawn.traffic.ports.length, 'origin and destination need two ports').toBeGreaterThan(1)
        expect(ship.audio.instruments.length).toBeGreaterThan(0)
        expect(content.show.classic.length).toBeGreaterThan(0)
        expect(content.cutaway.length).toBeGreaterThan(0)
        // A festival title names a native show; emitters only run under one.
        expect(ship.show.title !== undefined, 'show.title iff a native V2 show').toBe(content.show.native !== undefined)
        if (ship.show.emitters.length) expect(content.show.native, 'emitters need a native V2 show').toBeDefined()
        if (content.show.native) expect(content.show.native.id).toBe(type)
    })

    it.each([...SHIP_TYPES])('%s: emitters bind blueprint attachment points inside the loop', (type) => {
        const points = attachmentPoints(type)
        for (const emitter of SHIPS[type].show.emitters) {
            expect(points, `${emitter.kind} @ ${emitter.attachmentPoint}`).toContain(emitter.attachmentPoint)
            expect(emitter.beat + emitter.lengthBeats).toBeLessThanOrEqual(PRESET_LOOP_BEATS)
        }
    })
})

describe('content completeness', () => {
    const found = Object.fromEntries(SHIP_TYPES.map((type) => [type, findGaps(type)])) as Record<ShipType, Partial<Record<Gap, string>>>

    it('report', () => {
        const mark = (type: ShipType, gap: Gap) => (found[type][gap] ? '·' : '✓')
        const rows = SHIP_TYPES.map((type) => {
            const ship = SHIPS[type]
            return `${type.padEnd(11)} ${mark(type, 'lyrics')} lyrics(${String(ship.audio.lyrics.length).padStart(2)})  ${mark(type, 'glb')} glb  ${mark(type, 'nativeShow')} v2-show  ${mark(type, 'song')} song`
        })
        const complete = SHIP_TYPES.filter((type) => !found[type].lyrics && !found[type].glb && !found[type].nativeShow && !found[type].song)
        console.log(
            [
                '',
                'Ship content completeness (✓ present, · known gap — see KNOWN_GAPS in registry.test.ts)',
                ...rows,
                `${complete.length}/${SHIP_TYPES.length} ships complete${complete.length ? `: ${complete.join(', ')}` : ''}`,
                '',
            ].join('\n'),
        )
        expect(rows).toHaveLength(SHIP_TYPES.length)
    })

    for (const gap of Object.keys(KNOWN_GAPS) as Gap[]) {
        it(`${gap}: every gap is allowlisted and every allowlisted gap still exists`, () => {
            const actual = SHIP_TYPES.filter((type) => found[type][gap])
            const unlisted = actual.filter((type) => !KNOWN_GAPS[gap][type]).map((type) => `${type}: ${found[type][gap]}`)
            const closed = (Object.keys(KNOWN_GAPS[gap]) as ShipType[]).filter((type) => !found[type]?.[gap])
            expect(unlisted, `new ${gap} gap — fix it or add it to KNOWN_GAPS.${gap}`).toEqual([])
            expect(closed, `closed ${gap} gap — remove it from KNOWN_GAPS.${gap}`).toEqual([])
        })
    }
})

describe('no per-ship tables outside src/ships/', () => {
    // A table keyed by ship type (object keys or `case` labels) belongs on the
    // ship definitions. Three or fewer names in one file is ordinary branching.
    const SHIP_KEY = new RegExp(`^\\s*(?:(${SHIP_TYPES.join('|')})\\s*:|case\\s+['"](${SHIP_TYPES.join('|')})['"])`, 'gm')
    const MAX_SHIP_KEYS_PER_FILE = 3

    function sourceFiles(dir: string): string[] {
        return readdirSync(dir).flatMap((name) => {
            const path = join(dir, name)
            if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path)
            return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
        })
    }

    it('finds no file outside src/ships/ keyed by more than three ship types', () => {
        const src = join(ROOT, 'src')
        const offenders = sourceFiles(src)
            .filter((path) => !relative(src, path).startsWith('ships'))
            .map((path) => {
                const keys = new Set([...readFileSync(path, 'utf8').matchAll(SHIP_KEY)].map((m) => m[1] ?? m[2]))
                return { file: relative(ROOT, path), keys: [...keys] }
            })
            .filter(({ keys }) => keys.length > MAX_SHIP_KEYS_PER_FILE)
        expect(offenders, 'move these per-ship values onto src/ships/definitions/<type>.ts').toEqual([])
    })
})
