import { initialPlayerLevels } from "./playerLevels"
import { GAME_RULES_VERSION, parseBuildOrder, parseBuildOrderImport, convertLegacyBuildOrder, serializeBuildOrder, type GameProfile } from "./buildOrderFile"
import legacyBuildV2 from "./__fixtures__/legacyBuildV2.json"
import { simulateBuildOrder } from "./buildSimulation"
import { factions, type FactionId } from "./gameData"
import { economyFromProfile, initialGameProfile } from "./gameProfile"

const profile: GameProfile = {
    basic: { goldGatherTime: 3.1, woodGatherTime: 12.1, initialGoldTravelReduction: 1, timeBetweenScrolls: 10 },
    map: { ...initialGameProfile.map, goldTravelTime: 4, woodTravelTime: 4, sawmillWoodTravelTime: 0.5 },
    player: { startingGold: 2000, startingWood: 2000, baseFoodLimit: 24, startingMana: 35, baseManaLimit: 50, lightGoldRushLevel: 1, lightLumberGatheringLevel: 1, darkWhipLevel: 1, darkLegionsCallLevel: 1,
        manaAccumulation: 10, manaFromManaWells: 60, scrollCooldownReduction: 0, massConstructionCostReduction: 12.5,
        goldMiningTimeReduction: 0, woodMiningTimeReduction: 0, ...initialPlayerLevels },
    delays: { constructionStartDelay: 2.5, orderDelay: 1 },
}

test("a valid v2 file waits for conversion and uses historical missing resource defaults", () => {
    const doc = { ...legacyBuildV2.document, gameProfile: undefined }
    const result = parseBuildOrderImport(JSON.stringify(doc))
    if (!("legacy" in result)) throw new Error("Expected a legacy import")
    expect(JSON.parse(result.original)).toEqual(JSON.parse(JSON.stringify(doc)))
    const converted = convertLegacyBuildOrder(result)
    expect(converted.gameProfile.player.startingGold).toBe(400)
    expect(converted.gameProfile.player.startingWood).toBe(300)
    expect(converted.gameProfile.basic.goldGatherTime).toBe(7.7)
    expect(converted.opening.goldWorkers).toBe(4)
    expect(converted.buildOrder).toEqual([])
})

test.each(["light", "dark"] as const)("v2 %s conversion removes only the first worker even after T2 and preserves commands and profile settings", faction => {
    const worker = faction === "light" ? "worker" : "slave"
    const upgrade = faction === "light" ? "castle-lvl-2" : "citadel-lvl-2"
    const doc = { ...legacyBuildV2.document, faction, gameProfile: profile, buildOrder: [
        { type: "allocate-workers", goldWorkers: 2 }, { itemId: upgrade },
        { type: "resources-collected", commandTime: 90.5, gold: 1, wood: 2, timings: "ignored" },
        { itemId: worker }, { itemId: "barracks", construction: { timeModifier: 50 } }, { itemId: worker },
    ] }
    const imported = parseBuildOrderImport(JSON.stringify(doc))
    if (!("legacy" in imported)) throw new Error("Expected legacy")
    const result = convertLegacyBuildOrder(imported)
    expect(result.buildOrder.map(item => item.id)).toEqual([upgrade, expect.any(String), "barracks", worker])
    expect(result.buildOrder[1]).toMatchObject({ commandTime: 90.5 })
    expect(result.buildOrder[2]).toMatchObject({ construction: { timeModifier: 50 } })
    expect(result.opening.goldWorkers).toBe(3)
    expect(result.gameProfile).toEqual({ ...profile,
        basic: { ...profile.basic, goldGatherTime: 7.7 },
        player: { ...profile.player, startingGold: 2250, startingWood: 2250 },
    })
    const economy = economyFromProfile(result.gameProfile, result.opening)
    const plan = simulateBuildOrder(result.buildOrder, economy, 10, result.gameProfile.player.baseFoodLimit,
        economy.foodPerFarm, factions[faction].startingTownHall).plan
    const exported = serializeBuildOrder(faction, result.gameProfile, plan, false, result.opening)
    expect(JSON.parse(exported).version).toBe(3)
    expect(parseBuildOrderImport(exported)).toEqual(parseBuildOrder(exported))
    expect(parseBuildOrder(exported).buildOrder.filter(item => item.id === worker)).toHaveLength(1)
})

test.each([0, 3, 4, 5])("v2 opening %s receives the sixth worker without removing unrelated rows", goldWorkers => {
    const doc = { ...legacyBuildV2.document, gameProfile: { player: { baseFoodLimit: 37 } },
        buildOrder: [{ type: "allocate-workers", goldWorkers }, { itemId: "barracks" }] }
    const imported = parseBuildOrderImport(JSON.stringify(doc))
    if (!("legacy" in imported)) throw new Error("Expected legacy")
    const result = convertLegacyBuildOrder(imported)
    expect(result.opening.goldWorkers).toBe(({ 0: 1, 3: 4, 4: 4, 5: 5 } as Record<number, number>)[goldWorkers])
    expect(result.gameProfile.player).toMatchObject({ startingGold: 400, startingWood: 300, baseFoodLimit: 37 })
    expect(result.buildOrder.map(item => item.id)).toEqual(["barracks"])
})

test.each([
    { ...legacyBuildV2.document, buildOrder: [{ type: "allocate-workers", goldWorkers: 6 }] },
    { ...legacyBuildV2.document, gameProfile: { basic: { goldGatherTime: 0 } } },
    { ...legacyBuildV2.document, gameProfile: { player: { startingGold: -1 } } },
    { ...legacyBuildV2.document, gameProfile: null },
    { ...legacyBuildV2.document, buildOrder: [{ type: "allocate-workers", goldWorkers: 4 }, { itemId: "unknown" }] },
    { ...legacyBuildV2.document, version: 1 },
])("invalid historical input does not qualify for conversion (%#)", doc => {
    expect(() => parseBuildOrderImport(JSON.stringify(doc))).toThrow()
})
function sample(faction: FactionId = "light", timings = false) {
    const ids = faction === "light" ? ["barracks", "swordsman", "swordsman"] : ["barracks", "goon", "goon"]
    const order = ids.map(id => factions[faction].items.find(item => item.id === id)!)
    const plan = simulateBuildOrder(order, economyFromProfile(profile), 10, profile.player.baseFoodLimit,
        economyFromProfile(profile).foodPerFarm, factions[faction].startingTownHall).plan
    return serializeBuildOrder(faction, profile, plan, timings)
}

test.each<FactionId>(["light", "dark"])("%s round trip preserves profile, order and duplicates and reproduces the schedule", faction => {
    const text = sample(faction)
    const result = parseBuildOrder(text)
    expect(result.faction).toBe(faction)
    expect(result.gameProfile).toEqual(profile)
    expect(result.warning).toBeNull()
    expect(Object.keys(JSON.parse(text).gameProfile)).toEqual(["basic", "map", "player", "delays"])
    expect(JSON.parse(text).gameProfile.map.workerCount).toBeUndefined()
    expect(JSON.parse(text).buildOrder.every((action: object) => !("timings" in action))).toBe(true)
    const plan = simulateBuildOrder(result.buildOrder, economyFromProfile(result.gameProfile), 10, result.gameProfile.player.baseFoodLimit,
        economyFromProfile(result.gameProfile).foodPerFarm, factions[faction].startingTownHall).plan
    expect(serializeBuildOrder(faction, profile, plan, true)).toBe(sample(faction, true))
})

test("optional timings stay inside each action and even malformed timings are ignored on import", () => {
    const doc = JSON.parse(sample("light", true))
    expect(doc.buildOrder[1].timings).toEqual({ commandTime: 1, departureTime: 1, startTime: 3.5, finishTime: 33.5, workerReturnTime: 36, workerReturnEndTime: 36 })
    doc.buildOrder.forEach((action: { timings: unknown }) => { action.timings = "invalid cached data" })
    expect(parseBuildOrder(JSON.stringify(doc))).toEqual(parseBuildOrder(sample()))
})

test("different game rules warn but import uses current catalog", () => {
    const doc = JSON.parse(sample())
    for (const version of ["old-rules", "future-rules"]) {
        doc.gameRulesVersion = version
        const result = parseBuildOrder(JSON.stringify(doc))
        expect(result.warning).toContain("current rules")
        expect(result.buildOrder[0]).toBe(factions.light.items.find(item => item.id === "barracks"))
    }
    expect(GAME_RULES_VERSION).toBeTruthy()
})

test("an earlier v3 plan retains explicit gathering settings and recalculates corrected gold loads", () => {
    const savedProfile = { ...initialGameProfile, basic: { ...initialGameProfile.basic, goldGatherTime: 8.1, initialGoldTravelReduction: 1 } }
    savedProfile.map = { ...savedProfile.map, goldTravelTime: 4.25 }
    const doc = JSON.parse(serializeBuildOrder("light", savedProfile, []))
    doc.gameRulesVersion = "2026-11-23.1"
    const imported = parseBuildOrder(JSON.stringify(doc))
    expect(imported.warning).toContain("current rules")
    expect(imported.gameProfile).toEqual(savedProfile)
    const economy = economyFromProfile(imported.gameProfile, imported.opening)
    const result = simulateBuildOrder(imported.buildOrder, economy, 12, 20, economy.foodPerFarm, "Castle", 20)
    const gold = result.deliveries.filter(delivery => delivery.gold > 0)
    expect(gold.slice(0, 2).map(({ gold }) => gold)).toEqual([70, 70])
    expect(gold[0].time).toBeCloseTo(15.6)
    expect(gold[1].time).toBeCloseTo(16.6)
})

test("blocked actions are preserved without adding prerequisites and export null timings", () => {
    const doc = JSON.parse(sample())
    doc.buildOrder = [doc.buildOrder[0], { itemId: "swordsman" }]
    const result = parseBuildOrder(JSON.stringify(doc))
    expect(result.buildOrder.map(item => item.id)).toEqual(["swordsman"])
    const plan = simulateBuildOrder(result.buildOrder, economyFromProfile(result.gameProfile), 10, 24, 18, "Castle").plan
    expect(plan[0].blocked).toBe(true)
    expect(JSON.parse(serializeBuildOrder("light", profile, plan, true)).buildOrder[1].timings).toEqual({
        commandTime: null, startTime: null, finishTime: null, workerReturnTime: null,
    })
})

test("empty orders import", () => {
    const doc = JSON.parse(sample())
    doc.buildOrder = [doc.buildOrder[0]]
    expect(parseBuildOrder(JSON.stringify(doc)).buildOrder).toEqual([])
})

test("manual worker moves round-trip with same-time row order and recalculate progress", () => {
    const doc = JSON.parse(sample())
    const first = { type: "move-gold-miner-to-wood", commandTime: 1.5, count: 2 }
    const idle = { type: "make-idle", commandTime: 1.5, count: 1 }
    const second = { type: "move-wood-gatherer-to-gold", commandTime: 1.5, count: 1 }
    doc.buildOrder.splice(1, Infinity, first, idle, second)
    const parsed = parseBuildOrder(JSON.stringify(doc))
    const settings = economyFromProfile(parsed.gameProfile, parsed.opening)
    const plan = simulateBuildOrder(parsed.buildOrder, settings, 10, 24, settings.foodPerFarm, "Castle").plan
    const saved = JSON.parse(serializeBuildOrder("light", parsed.gameProfile, plan))
    expect(saved.buildOrder.slice(1)).toEqual([first, idle, second])
    expect(parseBuildOrder(JSON.stringify(saved)).buildOrder).toEqual(parsed.buildOrder)
    doc.buildOrder[3].count = 1.25
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow(/count/)
})

test("gold limits round-trip and reject duplicate limit times including when another event shares the time", () => {
    const doc = JSON.parse(sample("dark"))
    const limit = { type: "limit-gold-miners", commandTime: 75.5, limit: 5, reassign: false }
    doc.buildOrder.push(limit, { type: "resources-collected", commandTime: 75.5, gold: 10, wood: 0 })
    const parsed = parseBuildOrder(JSON.stringify(doc))
    const economy = economyFromProfile(parsed.gameProfile, parsed.opening)
    const plan = simulateBuildOrder(parsed.buildOrder, economy, 10, 24, economy.foodPerFarm, "Citadel").plan
    const saved = JSON.parse(serializeBuildOrder("dark", parsed.gameProfile, plan))
    expect(saved.buildOrder[4]).toEqual(limit)
    expect(parseBuildOrder(JSON.stringify(saved)).buildOrder).toEqual(parsed.buildOrder)
    doc.buildOrder.push({ ...limit, limit: 0 })
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow("already has an event at 01:15.5")
})

test.each([-1, 6, 1.25, "4"])("rejects a gold miner limit of %p", limit => {
    const doc = JSON.parse(sample())
    doc.buildOrder.push({ type: "limit-gold-miners", commandTime: 0, limit })
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow(/limit.+(?:whole number|finite number)/)
})

test("gold limit conflicts recognize alternate floating-point representations of the same millisecond", () => {
    const doc = JSON.parse(sample())
    doc.buildOrder.push({ type: "limit-gold-miners", commandTime: 61.029, limit: 4 },
        { type: "limit-gold-miners", commandTime: 61.028999999999996, limit: 5 })
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow("already has an event at 01:01.029")
    doc.buildOrder[5].commandTime = 61.03
    expect(parseBuildOrder(JSON.stringify(doc)).buildOrder).toHaveLength(5)
})

test.each([-50, 25, 150, "50", null, false])("rejects unsupported construction time modifier %p", timeModifier => {
    const doc = JSON.parse(sample())
    doc.buildOrder[1].construction = { timeModifier }
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow("must be 0, 50, or 100 percent")
})

test.each([
    ["light", "castle"], ["dark", "citadel"], ["light", "castle-lvl-2"], ["dark", "citadel-lvl-2"],
] as const)("%s %s allows normal construction time only", (faction, itemId) => {
    const doc = JSON.parse(sample(faction))
    doc.buildOrder[1] = { itemId, construction: { timeModifier: 0, outwardDuration: 4 } }
    expect(parseBuildOrder(JSON.stringify(doc)).buildOrder[0].construction).toEqual({ timeModifier: 0, outwardDuration: 4 })
    doc.buildOrder[1].construction.timeModifier = 50
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow("Construction time modifier is only available")
})

test.each([
    { itemId: "swordsman" },
    { type: "make-idle", commandTime: 20, count: 1 },
    { type: "allocate-workers", goldWorkers: 3 },
])("rejects a construction time modifier on %p", action => {
    const doc = JSON.parse(sample())
    doc.buildOrder[action.type === "allocate-workers" ? 0 : 1] = { ...action, construction: { timeModifier: 100 } }
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow(/Construction (time modifier|settings)/)
})

test("every missing profile field or block uses its default and unknown fields are discarded", () => {
    const original = JSON.parse(sample())
    for (const [block, defaults] of Object.entries(initialGameProfile)) {
        for (const [key, value] of Object.entries(defaults)) {
            const doc = JSON.parse(sample())
            delete doc.gameProfile[block][key]
            expect((parseBuildOrder(JSON.stringify(doc)).gameProfile[block as keyof GameProfile] as any)[key]).toBe(value)
        }
        const doc = JSON.parse(sample())
        delete doc.gameProfile[block]
        expect(parseBuildOrder(JSON.stringify(doc)).gameProfile[block as keyof GameProfile]).toEqual(defaults)
    }
    delete original.gameProfile
    expect(parseBuildOrder(JSON.stringify(original)).gameProfile).toEqual(initialGameProfile)
    original.gameProfile = { player: { startingGold: 777, unknownSetting: 123 }, unknownBlock: { value: 5 } }
    const expected = { ...initialGameProfile, player: { ...initialGameProfile.player, startingGold: 777 } }
    expect(parseBuildOrder(JSON.stringify(original)).gameProfile).toEqual(expected)
    expect(JSON.parse(serializeBuildOrder("light", original.gameProfile, [])).gameProfile).toEqual(expected)
})

test("custom values in every block round trip with unchanged format and rules versions", () => {
    const doc = JSON.parse(sample())
    doc.gameProfile.basic.initialGoldTravelReduction = 2.5
    doc.gameProfile.map.sawmillWoodTravelTime = 1.25
    doc.gameProfile.map.woodTravelTimeIncreaseBase = 0.75
    doc.gameProfile.map.maxWoodTravelTime = 6.5
    doc.gameProfile.map.goldTravelTime = 2.5
    doc.gameProfile.map.woodTravelTime = 1.5
    doc.gameProfile.delays.orderDelay = 3.5
    const result = parseBuildOrder(JSON.stringify(doc))
    const economy = economyFromProfile(result.gameProfile)
    const plan = simulateBuildOrder(result.buildOrder, economy, 10, 24, 18, "Castle").plan
    expect(plan[0].commandTime).toBe(3.5)
    const exported = JSON.parse(serializeBuildOrder("light", result.gameProfile, plan))
    expect(exported.gameProfile).toEqual(doc.gameProfile)
    expect(exported.version).toBe(3)
    expect(exported.gameRulesVersion).toBe(GAME_RULES_VERSION)
    expect(economy.initialGoldTravelReduction).toBe(2.5)
    expect(economy.sawmillWoodTravelTime).toBe(1.25)
    expect(economy.woodTravelTimeIncreaseBase).toBe(0.75)
    expect(economy.maxWoodTravelTime).toBe(6.5)
    expect(economy.goldTravelTime).toBe(2.5)
    expect(economy.woodTravelTime).toBe(1.5)
})

test.each([
    ["unsupported format", (doc: any) => { doc.format = "other" }],
    ["unsupported version", (doc: any) => { doc.version = 1 }],
    ["pre-preview version", (doc: any) => { doc.version = 2 }],
    ["invalid faction", (doc: any) => { doc.faction = "other" }],
    ["unknown item", (doc: any) => { doc.buildOrder[1].itemId = "unknown" }],
    ["wrong faction item", (doc: any) => { doc.buildOrder[1].itemId = "goon" }],
    ...[-1, 100.1, null, "5"].map(value => ["invalid mass construction reduction " + value, (doc: any) => { doc.gameProfile.player.massConstructionCostReduction = value } ] as const),
    ["negative resources", (doc: any) => { doc.gameProfile.player.startingGold = -1 }],
    ["null profile", (doc: any) => { doc.gameProfile = null }],
    ["null player block", (doc: any) => { doc.gameProfile.player = null }],
    ["null gold setting", (doc: any) => { doc.gameProfile.player.startingGold = null }],
    ["fractional workers", (doc: any) => { doc.buildOrder[0].goldWorkers = 1.5 }],
    ["zero gathering duration", (doc: any) => { doc.gameProfile.basic.goldGatherTime = 0 }],
    ["missing rules version", (doc: any) => { delete doc.gameRulesVersion }],
    ["oversized allocation", (doc: any) => { doc.buildOrder[0].goldWorkers = 1001 }],
    ["negative initial delay", (doc: any) => { doc.gameProfile.delays.orderDelay = -1 }],
    ["negative sawmill travel", (doc: any) => { doc.gameProfile.map.sawmillWoodTravelTime = -1 }],
    ...["woodTravelTimeIncreaseBase", "maxWoodTravelTime"].flatMap(key =>
        [-1, null, "5", 1801].map(value => [`invalid ${key}: ${value}`, (doc: any) => { doc.gameProfile.map[key] = value }] as const)),
    ["negative gold travel", (doc: any) => { doc.gameProfile.map.goldTravelTime = -1 }],
    ["negative wood travel", (doc: any) => { doc.gameProfile.map.woodTravelTime = -1 }],
    ["negative initial gold reduction", (doc: any) => { doc.gameProfile.basic.initialGoldTravelReduction = -1 }],
])("rejects %s", (_name, mutate) => {
    const doc = JSON.parse(sample())
    mutate(doc)
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow()
})

test("invalid JSON has a readable error", () => {
    expect(() => parseBuildOrder("{")).toThrow("not valid JSON")
})

test.each([0, 1, 2, 3, 4, 5, 6])("opening allocation %s round trips and reproduces resource deliveries", goldWorkers => {
    const opening = { type: "allocate-workers" as const, goldWorkers }
    const worker = factions.light.items.find(item => item.id === "worker")!
    const economy = economyFromProfile(profile, opening)
    const simulated = simulateBuildOrder([worker], economy, 10, 24, 20, "Castle")
    const text = serializeBuildOrder("light", profile, simulated.plan, true, opening)
    const doc = JSON.parse(text)
    expect(doc.buildOrder[0]).toEqual(opening)
    expect(doc.gameProfile.map.goldWorkers).toBeUndefined()
    expect(doc.gameProfile.map.woodWorkers).toBeUndefined()
    const imported = parseBuildOrder(text)
    expect(imported.opening).toEqual(opening)
    const recalculated = simulateBuildOrder(imported.buildOrder, economyFromProfile(imported.gameProfile, imported.opening), 10, 24, 20, "Castle")
    expect(recalculated).toEqual(simulated)
})

test.each([
    ["missing opening", (doc: any) => { doc.buildOrder.shift() }],
    ["empty actions", (doc: any) => { doc.buildOrder = [] }],
    ["negative allocation", (doc: any) => { doc.buildOrder[0].goldWorkers = -1 }],
    ["missing allocation", (doc: any) => { delete doc.buildOrder[0].goldWorkers }],
    ["allocation exceeds count", (doc: any) => { doc.buildOrder[0].goldWorkers = 7 }],
    ["duplicate opening", (doc: any) => { doc.buildOrder.push(doc.buildOrder[0]) }],
    ["misplaced opening", (doc: any) => { doc.buildOrder.reverse() }],
])("rejects %s without accepting an ambiguous opening", (_name, mutate) => {
    const doc = JSON.parse(sample())
    mutate(doc)
    expect(() => parseBuildOrder(JSON.stringify(doc))).toThrow()
})
