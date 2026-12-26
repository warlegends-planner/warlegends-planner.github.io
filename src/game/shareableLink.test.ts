import { deflate } from "pako"
import { createShareableLink, MAX_SHARE_LINK_LENGTH, parseShareableLink, parseShareableLinkImport } from "./shareableLink"
import { buildOrderCommand, FILE_VERSION, GAME_RULES_VERSION, MAX_FILE_BYTES, parseBuildOrder, serializeBuildOrder } from "./buildOrderFile"
import { economyFromProfile, initialGameProfile } from "./gameProfile"
import { factions, type FactionId } from "./gameData"
import { simulateBuildOrder } from "./buildSimulation"
import legacyBuildV2 from "./__fixtures__/legacyBuildV2.json"
import economyPreviewPartOneV3 from "./__fixtures__/economyPreviewPartOneV3.json"

function encodeDocument(value: unknown, version = 3) {
    let binary = ""
    for (const byte of deflate(JSON.stringify(value))) binary += String.fromCharCode(byte)
    return `#build=${version}.${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`
}

test.each<FactionId>(["light", "dark"])("%s links preserve duplicate actions and the complete customized profile", faction => {
    const profile = {
        ...initialGameProfile,
        basic: { ...initialGameProfile.basic, initialGoldTravelReduction: 2.5 },
        map: { ...initialGameProfile.map, sawmillWoodTravelTime: 1.25, woodTravelTimeIncreaseBase: 0.75, maxWoodTravelTime: 6.5 },
        player: { ...initialGameProfile.player, startingGold: 2000, startingWood: 2000 },
        delays: { ...initialGameProfile.delays, orderDelay: 2.5 },
    }
    const worker = factions[faction].items.find(item => item.id === (faction === "light" ? "worker" : "slave"))!
    const plan = simulateBuildOrder([worker, worker], economyFromProfile(profile), 10, 20, 20, factions[faction].startingTownHall).plan
    const link = createShareableLink("https://example.com/planner/?mode=test#old", faction, profile, plan)
    const url = new URL(link)
    expect(url.pathname).toBe("/planner/")
    expect(url.search).toBe("?mode=test")
    expect(url.hash).toMatch(/^#build=3\.[A-Za-z0-9_-]+$/)
    const result = parseShareableLink(url.hash)!
    expect(result.faction).toBe(faction)
    expect(result.gameProfile).toEqual(profile)
    expect(result.buildOrder).toEqual([worker, worker])
    expect(result.warning).toBeNull()
    expect(simulateBuildOrder(result.buildOrder, economyFromProfile(result.gameProfile), 10, 20, 20, factions[faction].startingTownHall).plan).toEqual(plan)
})

test.each([0, 1, 2, 3, 4, 5, 6])("empty order links share a profile and an opening of %i gold miners", goldWorkers => {
    const opening = { type: "allocate-workers" as const, goldWorkers }
    const url = new URL(createShareableLink("https://example.com", "light", initialGameProfile, [], opening))
    expect(parseShareableLink(url.hash)).toMatchObject({ buildOrder: [], opening, gameProfile: initialGameProfile })
})


test("unrelated fragments do not import", () => {
    expect(parseShareableLink("")).toBeNull()
    expect(parseShareableLink("#section")).toBeNull()
})

test.each(["#build=3.", "#build=3.invalid!", "#build=3.abcd", "#build=3.eJyrVkr"]) ("rejects corrupt link %s", hash => {
    expect(() => parseShareableLink(hash)).toThrow()
})

test("a v2 share link and a v2 document under a v3 prefix produce version errors", () => {
    expect(() => parseShareableLink(legacyBuildV2.hash)).toThrow("Unsupported shareable link version")
    expect(() => parseShareableLink(encodeDocument(legacyBuildV2.document))).toThrow("Unsupported JSON format version: 2")
})

test("the v2 fixture link validates as the same original document as a JSON import", () => {
    const result = parseShareableLinkImport(legacyBuildV2.hash)
    if (!result || !("legacy" in result)) throw new Error("Expected legacy choice")
    expect(JSON.parse(result.original)).toEqual(legacyBuildV2.document)
    expect(result.parsed.opening.goldWorkers).toBe(4)
    expect(result.parsed.buildOrder.map(item => item.id)).toEqual(["slave"])
    expect(() => parseShareableLinkImport(encodeDocument(legacyBuildV2.document))).toThrow(/version/)
    expect(() => parseShareableLinkImport(economyPreviewPartOneV3.hash.replace("build=3.", "build=2."))).toThrow(/version/)
})

test("v2 imports retain transport limits, framing checks and original-document validation", () => {
    for (const hash of ["#build=1.abcd", "#build=4.abcd", "#build=2.", "#build=2.invalid!", "#build=2.abcd",
        encodeDocument({ ...legacyBuildV2.document, version: 1 }, 2),
        encodeDocument({ ...legacyBuildV2.document, buildOrder: [{ type: "allocate-workers", goldWorkers: 6 }] }, 2),
        encodeDocument({ ...legacyBuildV2.document, gameProfile: { basic: { goldGatherTime: 0 } } }, 2),
    ]) expect(() => parseShareableLinkImport(hash)).toThrow()
    expect(() => parseShareableLinkImport(`#build=2.${"A".repeat(MAX_SHARE_LINK_LENGTH)}`)).toThrow("too large")
    expect(() => parseShareableLinkImport(encodeDocument({ ...legacyBuildV2.document, padding: "A".repeat(MAX_FILE_BYTES) }, 2))).toThrow("too large")
    expect(parseShareableLinkImport(economyPreviewPartOneV3.hash)).toEqual(parseShareableLink(economyPreviewPartOneV3.hash))
})

test("fixed part-one v3 JSON and share link load and re-export with their original profile and commands", () => {
    const { document, hash } = economyPreviewPartOneV3
    const parsed = parseBuildOrder(JSON.stringify(document))
    expect(parseShareableLink(hash)).toEqual(parsed)
    expect(parsed.warning).toContain("current rules")
    const { faction, gameProfile, opening, buildOrder } = parsed
    expect(gameProfile).toEqual(document.gameProfile)
    expect([opening, ...buildOrder.map(buildOrderCommand)]).toEqual(document.buildOrder)
    const economy = economyFromProfile(gameProfile, opening)
    const plan = simulateBuildOrder(buildOrder, economy, 12, gameProfile.player.baseFoodLimit, economy.foodPerFarm,
        factions[faction].startingTownHall).plan
    const exported = serializeBuildOrder(faction, gameProfile, plan, false, opening)
    expect(JSON.parse(exported)).toEqual({ ...document, gameRulesVersion: GAME_RULES_VERSION })
    const shared = createShareableLink("https://example.com", faction, gameProfile, plan, opening)
    expect(parseShareableLink(new URL(shared).hash)).toEqual({ ...parsed, warning: null })
})

test("link documents reuse JSON validation, ignore timings, and warn on different rules", () => {
    const doc = {
        format: "wl-build-order", version: FILE_VERSION, gameRulesVersion: "old-rules", faction: "light",
        gameProfile: initialGameProfile, buildOrder: [{ type: "allocate-workers", goldWorkers: 4 }, { itemId: "worker", timings: "ignored" }],
    }
    expect(parseShareableLink(encodeDocument(doc))!.warning).toContain("current rules")
    doc.buildOrder[1].itemId = "unknown"
    expect(() => parseShareableLink(encodeDocument(doc))).toThrow("unknown item ID")
    doc.gameRulesVersion = GAME_RULES_VERSION
})

test("a shared link rejects an unsupported construction modifier", () => {
    const doc = {
        format: "wl-build-order", version: FILE_VERSION, gameRulesVersion: GAME_RULES_VERSION, faction: "light",
        gameProfile: initialGameProfile,
        buildOrder: [{ type: "allocate-workers", goldWorkers: 3 }, { itemId: "barracks", construction: { timeModifier: 25 } }],
    }
    expect(() => parseShareableLink(encodeDocument(doc))).toThrow("Construction time modifier must be 0, 50, or 100 percent")
})

test("oversized links and compressed documents are rejected", () => {
    expect(() => parseShareableLink(`#build=3.${"A".repeat(MAX_SHARE_LINK_LENGTH)}`)).toThrow("too large")
    expect(() => parseShareableLink(encodeDocument({ padding: "A".repeat(MAX_FILE_BYTES + 1) }))).toThrow("too large")
    expect(() => createShareableLink(`https://example.com/${"a".repeat(MAX_SHARE_LINK_LENGTH)}`, "light", initialGameProfile, [])).toThrow("Export JSON")
})
