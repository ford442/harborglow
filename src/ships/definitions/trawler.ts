import { defineShip } from '../defineShip'

export const trawler = defineShip({
    type: 'trawler',
    display: {
        name: 'North Star Trawler',
        colors: {
            primary: '#cc8833',
            secondary: '#ddaa55',
            glow: '#cc883380',
            gradient: 'linear-gradient(135deg, #cc8833, #ddaa55)',
        },
        rigColor: '#ffcc44',
        menu: null,
        statusCategories: [
            { name: 'Deck', icon: '⚓', parts: ['deck', 'masthead'] },
            { name: 'Gear', icon: '🎣', parts: ['netGantry', 'fishHold'] },
        ],
    },
    spawn: {
        names: [
            'North Star', 'Silver Catch', 'Ocean Harvest', 'Deep Net', 'Saltwater King',
            'Tide Runner', 'Iron Hook', 'Net Master', 'Cold Water', 'Herring Dawn', 'Fisher King',
            'Gale Force',
        ],
        traffic: {
            turnaroundMinutes: 60,
            namePrefixes: ['North', 'Silver', 'Iron', 'Cold', 'Deep'],
            numberedNames: false,
            ports: ['Juneau', 'Kodiak', 'Dutch Harbor', 'Sitka', 'Ketchikan'],
            cargos: ['Salmon', 'Halibut', 'Crab', 'Pollock'],
            reputationValue: 6,
        },
    },
    audio: {
        bpm: 95,
        room: 'cargo-hold',
        bus: { roomMix: 0.35 },
        instruments: [
            { waveform: 'sawtooth', envelope: { attack: 0.1, decay: 0.1, sustain: 0.8, release: 0.5 }, volumeDb: -10 }, // accordion
            { waveform: 'square', envelope: { attack: 0.001, decay: 0.3, sustain: 0.4, release: 0.5 }, volumeDb: -12 }, // bass
        ],
        song: null,
        // North Star Trawler - "Saltwater" - Sea Shanty
        lyrics: [
            { time: '0:0', text: 'Haul the nets, light the way…' },
            { time: '0:2', text: 'North Star guides our day…' },
            { time: '1:0', text: 'HarborGlow!' },
            { time: '2:0', text: 'Salt and steel and light!' },
            { time: '3:0', text: 'We sail through the night!' },
        ],
        band: { name: 'The Saltwater Crew', genre: 'Sea Shanty / Folk' },
    },
    show: {
        cues: () => import('../content/trawler').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/trawler').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'masthead', label: 'Masthead Light', description: 'Navigation masthead beacon' },
        { partName: 'deck', label: 'Work Deck Floods', description: 'Deck floodlighting for night ops' },
        { partName: 'netGantry', label: 'Net Gantry Array', description: 'Trawl gantry work lights' },
        { partName: 'fishHold', label: 'Fish Hold Lights', description: 'Cold-storage hold illumination' },
    ],
    upgradeTarget: 4,
    camera: {
        spectator: { label: 'Saltwater', color: '#cc8833' },
    },
    model: {
        glb: 'trawler.glb',
        length: 8, // Fishing trawler ~40m
        beam: 3.6,
        bob: 0.09,
        impostorSize: [4, 1.5, 1.2],
        silhouette: { day: '#454035', night: '#151008', length: 14, width: 4, height: 4 },
        waterLightColor: '#d8b07a',
    },
    ops: {
        tugTons: 45,
        rescueReward: 1000,
    },
})
