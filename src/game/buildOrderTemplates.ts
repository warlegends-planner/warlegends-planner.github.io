import type { BuildDraft } from "./draftStorage"
import { type FactionId, factions } from "./gameData"
import { initialOpeningAction } from "./gameProfile"

type BuildOrderTemplate = {
    name: string
    itemIds: string[]
}

export const buildOrderTemplates: Record<FactionId, BuildOrderTemplate[]> = {
    light: [
        {
            name: "9 workers T2 with swordsman",
            itemIds: ["worker", "barracks", "worker", "farm", "worker", "swordsman", "castle-lvl-2"],
        },
        {
            name: "9 workers T2 on basic account",
            itemIds: ["worker", "barracks", "worker", "farm", "worker", "castle-lvl-2"],
        },
        {
            name: "10 workers T2 with sawmill on basic account",
            itemIds: ["worker", "worker", "barracks", "worker", "farm", "worker", "sawmill", "castle-lvl-2"],
        },
    ],
    dark: [
        {
            name: "9 slaves T2 with goon",
            itemIds: ["slave", "barracks", "slave", "pigsty", "slave", "goon", "citadel-lvl-2"],
        },
        {
            name: "9 slaves T2 on basic account",
            itemIds: ["slave", "barracks", "slave", "pigsty", "slave", "citadel-lvl-2"],
        },
        {
            name: "10 slaves T2 with sawmill on basic account",
            itemIds: ["slave", "slave", "barracks", "slave", "pigsty", "slave", "sawmill", "citadel-lvl-2"],
        },
    ],
}

export function createBuildOrderFromTemplate(faction: FactionId, template: BuildOrderTemplate): BuildDraft {
    return {
        opening: { ...initialOpeningAction },
        items: template.itemIds.map((id) => {
            const item = factions[faction].items.find((candidate) => candidate.id === id)
            if (!item) {
                throw new Error(`Unknown build order template item: ${id}`)
            }
            return { ...item }
        }),
    }
}
