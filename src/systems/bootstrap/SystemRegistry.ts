import type { FrameContext, SystemContract, SystemGroup, SystemTick } from './types'

// =============================================================================
// SYSTEM REGISTRY — single tick entry point for MainScene useFrame
// =============================================================================

export class SystemRegistry {
    /** Ticking systems, in order. */
    private systems: SystemTick[] = []
    /** Every entry (ticking or state-only), in order: what resetAll / snapshotAll walk. */
    private contracts: SystemContract[] = []
    private startedIds = new Set<string>()
    private pausedGroups = new Set<SystemGroup>()
    private globallyPaused = false

    /** Registers a system that ticks every sim step. */
    register(system: SystemTick): void {
        this.add(system)
        this.systems.push(system)
        this.systems.sort((a, b) => a.order - b.order)
    }

    /**
     * Registers sim state that does not tick on its own (the store's sim fields,
     * crane kinematics, the moon advanced by the time system, …) so resetAll /
     * snapshotAll still cover it.
     */
    registerState(contract: SystemContract): void {
        this.add(contract)
    }

    private add(contract: SystemContract): void {
        if (this.contracts.some((s) => s.id === contract.id)) {
            throw new Error(`SystemRegistry: duplicate id "${contract.id}"`)
        }
        if (contract.category === 'sim' && (!contract.reset || !contract.snapshot)) {
            throw new Error(`SystemRegistry: sim system "${contract.id}" must implement reset() and snapshot()`)
        }
        this.contracts.push(contract)
        this.contracts.sort((a, b) => a.order - b.order)
    }

    has(id: string): boolean {
        return this.contracts.some((s) => s.id === id)
    }

    unregister(id: string): void {
        const contractIndex = this.contracts.findIndex((s) => s.id === id)
        if (contractIndex === -1) return
        const index = this.systems.findIndex((s) => s.id === id)
        if (index !== -1) {
            if (this.startedIds.has(id)) {
                this.systems[index].stop?.()
                this.startedIds.delete(id)
            }
            this.systems.splice(index, 1)
        }
        const [removed] = this.contracts.splice(contractIndex, 1)
        removed.dispose?.()
    }

    clear(): void {
        this.stopAll()
        for (const contract of this.contracts) contract.dispose?.()
        this.systems = []
        this.contracts = []
        this.pausedGroups.clear()
        this.globallyPaused = false
    }

    /** Ids of every `sim` entry, in order. */
    getSimIds(): string[] {
        return this.contracts.filter(isSim).map((s) => s.id)
    }

    /** Every entry (ticking or state-only), in order. */
    getContracts(): readonly SystemContract[] {
        return this.contracts
    }

    /** Ids of every entry (ticking or state-only), in order. */
    getAllIds(): string[] {
        return this.contracts.map((s) => s.id)
    }

    /** Calls `reset(seed)` on every entry that has one (all `sim` entries do), in order. */
    resetAll(seed: number): void {
        for (const contract of this.contracts) contract.reset?.(seed)
    }

    /** `{ [id]: snapshot }` for every `sim` entry, in order. */
    snapshotAll(): Record<string, unknown> {
        const out: Record<string, unknown> = {}
        for (const contract of this.contracts) {
            if (isSim(contract)) out[contract.id] = contract.snapshot!()
        }
        return out
    }

    /** Feeds each `sim` entry that implements `restore` its part of `snapshots`. */
    restoreAll(snapshots: Record<string, unknown>): void {
        for (const contract of this.contracts) {
            if (isSim(contract) && contract.restore && contract.id in snapshots) {
                contract.restore(snapshots[contract.id])
            }
        }
    }

    getRegisteredIds(): string[] {
        return this.systems.map((s) => s.id)
    }

    getPausedGroups(): SystemGroup[] {
        return [...this.pausedGroups]
    }

    isStarted(id: string): boolean {
        return this.startedIds.has(id)
    }

    startAll(): void {
        for (const system of this.systems) {
            this.startSystem(system)
        }
    }

    stopAll(): void {
        for (const system of this.systems) {
            this.stopSystem(system)
        }
    }

    startSystemById(id: string): void {
        const system = this.systems.find((s) => s.id === id)
        if (system) this.startSystem(system)
    }

    stopSystemById(id: string): void {
        const system = this.systems.find((s) => s.id === id)
        if (system) this.stopSystem(system)
    }

    pauseAll(): void {
        this.globallyPaused = true
    }

    resumeAll(): void {
        this.globallyPaused = false
    }

    pauseGroup(group: SystemGroup): void {
        this.pausedGroups.add(group)
    }

    resumeGroup(group: SystemGroup): void {
        this.pausedGroups.delete(group)
    }

    isGroupPaused(group: SystemGroup): boolean {
        return this.pausedGroups.has(group)
    }

    tick(dt: number, ctx: FrameContext): void {
        if (this.globallyPaused) return

        for (const system of this.systems) {
            if (!this.isSystemActive(system, ctx)) continue
            system.update(dt, ctx)
        }
    }

    private startSystem(system: SystemTick): void {
        if (this.startedIds.has(system.id)) return
        system.start?.()
        this.startedIds.add(system.id)
    }

    private stopSystem(system: SystemTick): void {
        if (!this.startedIds.has(system.id)) return
        system.stop?.()
        this.startedIds.delete(system.id)
    }

    private isSystemActive(system: SystemTick, ctx: FrameContext): boolean {
        if (system.shouldTick && !system.shouldTick(ctx)) return false
        if (!system.groups || system.groups.length === 0) return true
        return !system.groups.some((group) => this.pausedGroups.has(group))
    }
}

function isSim(contract: SystemContract): boolean {
    return contract.category === 'sim'
}

/** Process-wide singleton used by MainScene. */
export const systemRegistry = new SystemRegistry()
