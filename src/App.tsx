import { useState, useEffect, useCallback, useMemo, useRef, type ComponentType } from 'react'
import { useGameStore } from './store/useGameStore'
import { SHIPS } from './ships/registry'
import { loadShipContent } from './ships/content'
import { ShipSpawner } from './systems/shipSpawner'
import { loadGameState } from './utils/storage_manager'
import type { TrainingModuleId } from './systems/trainingSystem'
import MainMenu from './components/MainMenu'
import SharedShowSplash, { type SharedLinkState } from './components/SharedShowSplash'
import type { ShowDocument } from './schemas/showDocument'
import LoadingScreen from './components/LoadingScreen'
import TrainingMode from './components/TrainingMode'
import { introMusicSystem } from './systems/introMusicSystem'
import { wasmDSP } from './systems/wasmDSP'
import { audioRuntime } from './systems/audio/AudioRuntime'
import './App.css'

import type { GameShellProps } from './GameShell'

// =============================================================================
// APP COMPONENT
// Bootstrap, menu, and game container with proper loading & error handling
// =============================================================================

function parseMultiplayerConfig(): { enabled: boolean; joinRoomId: string | null } {
    const params = new URLSearchParams(window.location.search)
    return {
        enabled: params.get('multiplayer') === '1',
        joinRoomId: params.get('join'),
    }
}

/** Decode a .hgshow payload into a link state; share modules load on demand. */
async function openShowBytes(read: () => Promise<Uint8Array> | Uint8Array): Promise<SharedLinkState> {
    try {
        const { decodeShow } = await import('./systems/share/showCodec')
        return { status: 'ready', doc: await decodeShow(await read()) }
    } catch (err) {
        return { status: 'error', message: err instanceof Error ? err.message : 'Unreadable show' }
    }
}

function hasShareFragment(): boolean {
    return /[#&]hgshow=/.test(window.location.hash)
}

function App() {
    const [sharedLink, setSharedLink] = useState<SharedLinkState>(() =>
        hasShareFragment() ? { status: 'loading' } : { status: 'none' })
    const [screen, setScreen] = useState<'menu' | 'loading' | 'game' | 'training'>('menu')
    const [loadingProgress, setLoadingProgress] = useState(0)
    const [loadingStatus, setLoadingStatus] = useState('Initializing')
    const [GameShellComponent, setGameShellComponent] = useState<ComponentType<GameShellProps> | null>(null)
    const hasSave = !!loadGameState()
    const stopSharedPlaybackRef = useRef<(() => void) | null>(null)
    // startGame is re-entrant from the menu (New Game click, Space, Tugboat): a
    // second call while one is running would start a second preload and spawn a
    // second starter ship, so it is ignored instead.
    const startingGameRef = useRef(false)
    // Cancels the in-flight ship-model preload when App unmounts.
    const preloadAbortRef = useRef<AbortController | null>(null)
    const multiplayerConfig = useMemo(() => parseMultiplayerConfig(), [])
    
    const loadSavedState = useGameStore(state => state.loadSavedState)
    const resetGame = useGameStore(state => state.resetGame)
    const startTrainingModule = useGameStore(state => state.startTrainingModule)
    const currentTrainingModule = useGameStore(state => state.currentTrainingModule)
    const exitTrainingModule = useGameStore(state => state.exitTrainingModule)
    
    const boothTier = useGameStore(state => state.boothTier)
    
    const harborTheme = useCallback(() => {
        switch (boothTier) {
            case 1: return 'industrial'
            case 2: return 'tropical'
            case 3: return 'arctic'
            default: return 'industrial'
        }
    }, [boothTier])

    // Opening a share link (#hgshow=...): decode, drop the fragment, show the splash.
    useEffect(() => {
        if (!hasShareFragment()) return
        let cancelled = false
        void (async () => {
            const { readShareFragment, clearShareFragment } = await import('./systems/share/shareLink')
            const value = readShareFragment()
            clearShareFragment()
            if (!value) return
            const { fromBase64Url } = await import('./systems/share/showCodec')
            const next = await openShowBytes(() => fromBase64Url(value))
            if (!cancelled) setSharedLink(next)
        })()
        return () => { cancelled = true }
    }, [])

    // Multiplayer feature flag (?multiplayer=1)
    useEffect(() => {
        if (multiplayerConfig.enabled) {
            useGameStore.getState().setMultiplayerEnabled(true)
        }
    }, [multiplayerConfig.enabled])

    // Wire WebRTC when entering game screen
    useEffect(() => {
        if (screen !== 'game' || !multiplayerConfig.enabled) return

        let disposed = false
        const initMultiplayer = async () => {
            const { multiplayerSystem } = await import('./systems/multiplayerSystem')
            if (disposed) return

            if (multiplayerConfig.joinRoomId) {
                await multiplayerSystem.startSpectator(multiplayerConfig.joinRoomId)
            }
        }
        void initMultiplayer()

        return () => {
            disposed = true
            void import('./systems/multiplayerSystem').then(({ multiplayerSystem }) => {
                multiplayerSystem.dispose()
            })
        }
    }, [screen, multiplayerConfig.enabled, multiplayerConfig.joinRoomId])

    // Initialize audio on user gesture
    useEffect(() => {
        const initAudio = async () => {
            await audioRuntime.resume()
        }

        const handleGesture = () => {
            void initAudio()
        }

        document.addEventListener('click', handleGesture, { once: true })
        document.addEventListener('keydown', handleGesture, { once: true })

        return () => {
            document.removeEventListener('click', handleGesture)
            document.removeEventListener('keydown', handleGesture)
        }
    }, [])

    useEffect(() => () => preloadAbortRef.current?.abort(), [])

    // Real loading sequence with progress tracking
    const runGameStart = useCallback(async (loadSave: boolean, sharedDoc?: ShowDocument) => {
        setScreen('loading')
        setLoadingStatus('Loading DSP modules...')
        setLoadingProgress(2)
        // Ship light shows, cutaways and songs are lazy (src/ships/content.ts); load
        // them with the DSP so nothing in the game reads an unloaded ship.
        await Promise.all([wasmDSP.init(), audioRuntime.resume(), loadShipContent()])

        const stages = [
            { weight: 10, label: 'Initializing harbor systems...', duration: 300 },
            { weight: 28, label: 'Loading ship models...', duration: 0, real: true as const },
            { weight: 18, label: 'Building 3D environment...', duration: 450 },
            { weight: 14, label: 'Calibrating crane physics...', duration: 350 },
            { weight: 14, label: 'Setting up audio systems...', duration: 280 },
            { weight: 14, label: 'Building control booth...', duration: 280 },
        ]

        let currentProgress = 0

        for (const stage of stages) {
            setLoadingStatus(stage.label)

            if ('real' in stage && stage.real) {
                const { preloadShipModels } = await import('./ships/preloadShipModels')
                const preloadAbort = new AbortController()
                preloadAbortRef.current = preloadAbort
                // preloadShipModels() checks for a WebGPU adapter before its first
                // request and skips every fetch when there is none.
                await preloadShipModels({
                    signal: preloadAbort.signal,
                    onProgress: ({ label, percent }) => {
                        setLoadingStatus(label)
                        const stageProgress = stage.weight * (percent / 100)
                        setLoadingProgress(Math.min(95, currentProgress + stageProgress))
                    },
                })
                preloadAbortRef.current = null
                // Cancelled on purpose (App unmounted / hot-reloaded): stop instead of
                // spawning ships, and drop back to the menu if this App survives.
                if (preloadAbort.signal.aborted) {
                    setScreen('menu')
                    return
                }
                currentProgress += stage.weight
                setLoadingProgress(Math.min(95, currentProgress))
                continue
            }

            const steps = 5
            const stepDuration = stage.duration / steps
            const stepIncrement = stage.weight / steps

            for (let i = 0; i < steps; i++) {
                await new Promise(r => setTimeout(r, stepDuration))
                currentProgress += stepIncrement
                setLoadingProgress(Math.min(95, currentProgress))
            }
        }

        setLoadingStatus('Finalizing...')
        
        if (sharedDoc) {
            // Spectator playback of a shared show. Deliberately no resetGame()
            // (it clears the viewer's save); sharedPlaybackState also blocks autosave.
            const { startSharedPlayback } = await import('./systems/share/playSharedShow')
            stopSharedPlaybackRef.current?.()
            stopSharedPlaybackRef.current = startSharedPlayback(sharedDoc)
        } else if (loadSave) {
            loadSavedState()
        } else if (multiplayerConfig.joinRoomId) {
            resetGame()
        } else {
            resetGame()
            const starterType = 'container' as const
            const ship = ShipSpawner.spawnShip(starterType)
            const targetRigs = SHIPS[starterType].upgradeTarget
            useGameStore.getState().setCraneContract({
                id: `contract-${ship.id}`,
                shipId: ship.id,
                shipType: starterType,
                shipName: ship.name ?? 'Container Vessel',
                targetRigs,
                reward: targetRigs * 150,
                status: 'active',
            })
        }
        
        await new Promise(r => setTimeout(r, 200))
        setLoadingProgress(100)
        await new Promise(r => setTimeout(r, 300))
        
        setScreen('game')
    }, [loadSavedState, resetGame, multiplayerConfig.joinRoomId])

    const startGame = useCallback(async (loadSave: boolean, sharedDoc?: ShowDocument) => {
        if (startingGameRef.current) return
        startingGameRef.current = true
        try {
            await runGameStart(loadSave, sharedDoc)
        } finally {
            startingGameRef.current = false
        }
    }, [runGameStart])

    const handleNewGame = useCallback(() => startGame(false), [startGame])
    const handleLoadGame = useCallback(() => startGame(true), [startGame])

    useEffect(() => {
        const handleKeyPress = (e: KeyboardEvent) => {
            if (e.code === 'Space' && screen === 'menu' && sharedLink.status === 'none') {
                e.preventDefault()
                startGame(hasSave)
            }
        }
        
        window.addEventListener('keydown', handleKeyPress)
        return () => window.removeEventListener('keydown', handleKeyPress)
    }, [screen, hasSave, startGame, sharedLink.status])

    const handleWatchShared = useCallback((doc: ShowDocument) => {
        setSharedLink({ status: 'none' })
        void startGame(false, doc)
    }, [startGame])

    const handleOpenShowFile = useCallback(async (file: File) => {
        setSharedLink({ status: 'loading' })
        setSharedLink(await openShowBytes(async () => new Uint8Array(await file.arrayBuffer())))
    }, [])

    const handleOpenTraining = useCallback(() => {
        setScreen('training')
    }, [])

    const handleExitTraining = useCallback(() => {
        setScreen('menu')
    }, [])

    const handleStartTrainingModule = useCallback((moduleId: TrainingModuleId) => {
        startTrainingModule(moduleId)
        setScreen('game')
    }, [startTrainingModule])

    const handleCompleteTrainingModule = useCallback(() => {
        exitTrainingModule()
        setScreen('training')
    }, [exitTrainingModule])

    const handleTugboatMode = useCallback(async () => {
        await startGame(false)
        setTimeout(() => {
            useGameStore.getState().setOperationMode('tugboat')
        }, 500)
    }, [startGame])

    useEffect(() => {
        if (screen === 'game') {
            introMusicSystem.fadeOut(1.5)
        } else if (screen === 'menu') {
            introMusicSystem.playTitle().catch(() => {})
        } else if (screen === 'training') {
            introMusicSystem.fadeOut(1.0)
        }
    }, [screen])

    useEffect(() => {
        if (screen !== 'game') {
            setGameShellComponent(null)
            return
        }

        let cancelled = false
        // loadShipContent() is normally settled by runGameStart already; awaiting it
        // here too keeps every path into the game behind it.
        void Promise.all([import('./GameShell'), loadShipContent()]).then(([mod]) => {
            if (!cancelled) setGameShellComponent(() => mod.default)
        })

        return () => {
            cancelled = true
        }
    }, [screen])

    if (screen === 'menu' && sharedLink.status !== 'none') {
        return (
            <SharedShowSplash
                link={sharedLink}
                onWatch={handleWatchShared}
                onBack={() => setSharedLink({ status: 'none' })}
            />
        )
    }

    if (screen === 'menu') {
        return <MainMenu hasSave={hasSave} onNewGame={handleNewGame} onLoadGame={handleLoadGame} onTraining={handleOpenTraining} onTugboatMode={handleTugboatMode} onOpenShowFile={handleOpenShowFile} />
    }
    
    if (screen === 'training') {
        return <TrainingMode onExit={handleExitTraining} onStartModule={handleStartTrainingModule} />
    }

    if (screen === 'loading') {
        return <LoadingScreen progress={loadingProgress} status={loadingStatus} />
    }

    if (!GameShellComponent) {
        return <LoadingScreen progress={99} status="Loading 3D engine..." />
    }

    return (
        <GameShellComponent
            harborTheme={harborTheme()}
            onOpenTraining={handleOpenTraining}
            currentTrainingModule={currentTrainingModule}
            onCompleteTrainingModule={handleCompleteTrainingModule}
        />
    )
}

export default App
