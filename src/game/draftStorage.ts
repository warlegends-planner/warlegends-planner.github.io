import { validateActionCount, validateCommandTime } from "./plannerLimits"
import { buildOrderCommand, FILE_VERSION, GAME_RULES_VERSION, parseBuildOrder } from "./buildOrderFile"
import { initialGameProfile, initialOpeningAction, type GameProfile, type OpeningAction } from "./gameProfile"
import type { FactionId, PlannerItem } from "./gameData"
import { hasLegacySavedProfile, type FactionProfiles } from "./profileStorage"

export type BuildDraft = { opening: OpeningAction; items: PlannerItem[] }
export type FactionDrafts = Record<FactionId, BuildDraft>
export const draftStorageKey = (faction: FactionId) => `wl-build-draft-v${FILE_VERSION}-${faction}`

type LoadedDraft = BuildDraft & { gameProfile: GameProfile; reset?: true; legacyDraft?: true; legacyProfile?: true }

function loadDraft(faction: FactionId, profile: GameProfile | null): LoadedDraft {
    const fallback: LoadedDraft = { opening: { ...initialOpeningAction }, items: [], gameProfile: profile ?? initialGameProfile }
    try {
        const text = window.localStorage.getItem(draftStorageKey(faction))
        if (text !== null) {
            try {
                const result = parseBuildOrder(text)
                if (result.faction !== faction) throw new Error("Draft faction mismatch")
                return { opening: result.opening, items: result.buildOrder, gameProfile: result.gameProfile }
            } catch {
                fallback.reset = true
            }
        }
        if (window.localStorage.getItem(`wl-build-draft-v2-${faction}`) !== null) fallback.legacyDraft = true
        if (profile === null && hasLegacySavedProfile(faction)) fallback.legacyProfile = true
    } catch {
        // Storage access can fail independently of the stored contents.
    }
    return fallback
}

export function loadFactionDrafts(profiles: Record<FactionId, GameProfile | null>): Record<FactionId, LoadedDraft> {
    return { light: loadDraft("light", profiles.light), dark: loadDraft("dark", profiles.dark) }
}

export function discardFactionDraft(faction: FactionId): void {
    try { window.localStorage.removeItem(draftStorageKey(faction)) } catch { /* Keep editing in memory. */ }
}

export function saveFactionDrafts(drafts: FactionDrafts, profiles: FactionProfiles, factions: FactionId[] = ["light", "dark"]): void {
    for (const faction of factions) {
        try {
            const draft = drafts[faction]
            validateActionCount(draft.items.length)
            for (const item of draft.items) {
                if ("commandTime" in item) validateCommandTime(item.commandTime)
            }
            const buildOrder = [draft.opening, ...draft.items.map(buildOrderCommand)]
            const document = {
                format: "wl-build-order", version: FILE_VERSION, gameRulesVersion: GAME_RULES_VERSION,
                faction, gameProfile: profiles[faction], buildOrder,
            }
            const parsed = parseBuildOrder(JSON.stringify(document))
            window.localStorage.setItem(draftStorageKey(faction), JSON.stringify({ ...document, gameProfile: parsed.gameProfile }))
        } catch {
            // Keep editing in memory when browser storage is unavailable or full.
        }
    }
}

const activeFactionKey = "wl-active-faction"
export function loadActiveFaction(): FactionId {
    try { return window.localStorage.getItem(activeFactionKey) === "dark" ? "dark" : "light" } catch { return "light" }
}
export function saveActiveFaction(faction: FactionId): void {
    try { window.localStorage.setItem(activeFactionKey, faction) } catch { /* Keep switching in memory. */ }
}
