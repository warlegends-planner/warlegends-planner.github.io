import { simulateBuildOrder } from "./buildSimulation"
import { buildOrderWithDependencies, factions } from "./gameData"
import { economyFromProfile, initialGameProfile } from "./gameProfile"
import { parseShareableLink } from "./shareableLink"

const lightBuild = "#build=3.eJzFVktv20YQ_i9z5gokZRktb7WDJAYcpHCM-hD0MCJH0kKzu8LsUoxg6L8Xu6QiUrbrFijQG_eb9zcP6RlWTgwGqKBjtWw1N8pJQwIZ7Em8dhaqeQZrNPTQMvk_TiCUeXmtikKV5ayADFZYh17Aer0J0Nv8Lm6lmaB6hiV6XcePtePmE4YNyaM2BNUvsyKDzrkJWJQR1VYHjfzJcfMouCd-oKYd4hQZBG3ohkJHZL_V4pg9VEV-zMDg7hSpt-udXs3KRR9qjM5niww8dkYzP13I8tkLgztbC6GnG_RJYR7D_bg0XBwz2DEeSGIiPqAEbdexEKiKRZ79hKIhVBFZoqePzjX32ugAVTlS-oIWoZoveqX4GpSiXeI7en5o_eae9sSJnATft2ZJ0hOr7fosbVC2Txu9myL3tNbO-ltkPgsMWvytrlvTMg7U5z36UZyJyTxRov46Zpz6cOscN66zo3YlE-9vnfVBevDW-TDViA37oq2268jiVBa78JYsuM5-niQ99PMMrFDM-bVEEay3_oxo27Q-iEa-iVswIQulRksv8c7JlmTK1KPrxpDf6N0BpRk544DydfWZxNHP-McMGmI8-Dgt9Yijb3ECPkRR2sO0m8OzOB4zSCv7NW1s9f0ZwmFHUAEyuxoDqT5DDz21T8Orujpmz6ADmbsmbn6C4T_DTuRO0diAN22HvFtPqp8gOI1S0ozJK2n9BjKonTFom37Nfi0mHn3npPEG7TRQjT4wKd6zKuGfGLwBE-_JqiBEKY9zl2LXdkI7lLQhH1oZNqWM98O1oUNpzmiRgVBoZaR4lcXi7xqmvklQrZA9HSfx0-got1KbNDz_TxIv-_jvSDRaNPEUQ6k3l1M0wt6ZDk5HTq1PV-5ySMqrcppYfxum4ULc28htXOJ3M7E6KO3VVjNTA1kCLoq-TGKRv1vyaE7n43BC3rVSk1e1Y6Y6pJgT9_N8OJ_DZ5d-VuZ5flG5rUOLchh7jwWrjphjRTXuQiuv-L_O_24UX92tU7DXhJvWoFXG2daQDe9diq1N_ykm2FrzkuTS1P1QouM1PP55_AvTrA6Y"

function previewFixture(link: string) {
    const { buildOrder, gameProfile, opening } = parseShareableLink(link)
    const economy = economyFromProfile(gameProfile, opening)
    return { buildOrder, gameProfile, economy }
}

test("adding and removing the second Tower of Mana preserves the Light build", () => {
    const { buildOrder, gameProfile, economy } = previewFixture(lightBuild)
    const faction = factions.light
    const tower = faction.items.find(item => item.id === "tower-of-mana")!
    const args = [economy, (economy.goldWorkers + economy.woodWorkers) * 2,
        gameProfile.player.baseFoodLimit, economy.foodPerFarm, faction.startingTownHall] as const
    const previous = simulateBuildOrder(buildOrder, ...args)
    const extended = buildOrderWithDependencies(faction, buildOrder, tower)
    const result = simulateBuildOrder(extended, ...args, { previous })
    const added = result.plan[37]

    expect(previous.plan).toHaveLength(37)
    expect(result.plan).toHaveLength(38)
    expect(added).toMatchObject({ item: tower, blocked: false })
    expect(added.commandTime).toBeCloseTo(447.44, 3)
    expect(added.finishTime).toBeCloseTo(490.44, 3)
    expect(previous.plan[36].finishTime).toBeGreaterThan(added.commandTime!)
    expect(added.finishTime).toBeGreaterThan(previous.plan[36].finishTime!)
    const altar = previous.plan[30]
    expect(altar).toMatchObject({ item: { id: "altar-of-heroes-lvl-2" }, workerId: added.workerId, workerReturnEndTime: 448.44 })
    expect(result.plan.slice(0, 37)).toEqual(previous.plan.map(action =>
        action === altar ? { ...action, workerReturnEndTime: added.commandTime } : action))
    const beforeCommand = ({ time }: { time: number }) => time < added.commandTime!
    const beforeTower = previous.deliveries.filter(beforeCommand)
    expect(beforeTower).toHaveLength(230)
    expect(result.deliveries.filter(beforeCommand)).toEqual(beforeTower)
    const withTower = simulateBuildOrder(extended, ...args)
    expect(result).toEqual(withTower)
    for (const source of [withTower, result]) {
        const removed = simulateBuildOrder(buildOrder, ...args, { previous: source })
        expect(removed).toEqual(previous)
        expect(removed.plan[30].workerReturnEndTime).toBe(448.44)
    }
}, 30000)

const faction = factions.light
const farm = faction.items.find(item => item.id === "farm")!
const barracks = faction.items.find(item => item.id === "barracks")!
const richEconomy = { ...economyFromProfile(initialGameProfile), startingGold: 10000, startingWood: 10000 }
const richArgs = [richEconomy, 10, 20, richEconomy.foodPerFarm, faction.startingTownHall] as const

test("changing the simulation inputs recalculates prior preparation on append", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10 } }
    const prefix = [prepared]
    const previous = simulateBuildOrder(prefix, ...richArgs)
    const extended = buildOrderWithDependencies(faction, prefix, farm)
    const changedArgs = [{ ...richEconomy, orderDelay: 20 }, 10, 20, richEconomy.foodPerFarm, faction.startingTownHall] as const
    const result = simulateBuildOrder(extended, ...changedArgs, { previous })

    expect(previous.plan[0].commandTime).toBe(10)
    expect(result.plan[0].commandTime).toBe(20)
    expect(result).toEqual(simulateBuildOrder(extended, ...changedArgs))
})

test("editing prior preparation recalculates the build even when the edit also appends one building", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10 } }
    const prefix = [prepared]
    const previous = simulateBuildOrder(prefix, ...richArgs)
    prepared.construction.preparationDuration = 15
    const extended = buildOrderWithDependencies(faction, prefix, farm)
    const result = simulateBuildOrder(extended, ...richArgs, { previous })

    expect(previous.plan[0].commandTime).toBe(10)
    expect(result.plan[0]).toMatchObject({ commandTime: 15, departureTime: 0 })
    expect(result).toEqual(simulateBuildOrder(extended, ...richArgs))
})

test("an append that interrupts a previous builder's return agrees with a fresh solve", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10, returnDuration: 15 } }
    const economy = { ...richEconomy, workerCount: 1, woodWorkers: 1, goldWorkers: 0 }
    const args = [economy, 2, 20, economy.foodPerFarm, faction.startingTownHall] as const
    const prefix = [prepared]
    const previous = simulateBuildOrder(prefix, ...args)
    const extended = buildOrderWithDependencies(faction, prefix, farm)
    const result = simulateBuildOrder(extended, ...args, { previous })

    expect(previous.plan[0].workerReturnEndTime).toBe(previous.plan[0].finishTime! + 15)
    expect(result.plan[1]).toMatchObject({ blocked: false, commandTime: previous.plan[0].finishTime, workerId: previous.plan[0].workerId })
    expect(result.plan[0].workerReturnEndTime).toBe(result.plan[1].commandTime)
    expect(result).toEqual(simulateBuildOrder(extended, ...args))
})

test("the full solver can move preparation to fund an append within the search horizon", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 17 } }
    const sawmill = faction.items.find(item => item.id === "sawmill")!
    const economy = { ...economyFromProfile(initialGameProfile), startingGold: 245, startingWood: 75,
        goldWorkers: 3, woodWorkers: 2, goldPerTrip: 36, woodPerTrip: 18, goldGatherTime: 8, woodGatherTime: 2, goldTravelTime: 4.25, initialGoldTravelReduction: 1,
        constructionStartDelay: 4, orderDelay: 2 }
    const args = [economy, 10, 20, economy.foodPerFarm, faction.startingTownHall] as const
    const until = 74
    const prefix = [prepared]
    const previous = simulateBuildOrder(prefix, ...args, until)
    const extended = buildOrderWithDependencies(faction, prefix, sawmill)
    const result = simulateBuildOrder(extended, ...args, { previous, until })

    expect(previous.plan[0]).toMatchObject({ blocked: false, departureTime: 18, commandTime: 35 })
    expect(result.plan[0]).toMatchObject({ blocked: false, departureTime: 22.25, commandTime: 39.25 })
    expect(result.plan[1]).toMatchObject({ blocked: false, commandTime: 74 })
    expect(result).toEqual(simulateBuildOrder(extended, ...args, until))

    const removed = simulateBuildOrder(prefix, ...args, { previous: result, until })
    expect(removed).toEqual(previous)
})

const gilbertLink = "#build=3.eJzFVktv20YQ_i9zJgWSsoyWt9pBEgMOUjhGfSh6GJEjcqHZXWF2KVYw9N-LXVIRKdt1AwTojfvN-5uH9AwbKxo9lNBzuu4U16mVmgQS2JM4ZQ2UywQa1PTQMbk_TiAUWXGd5nlaFIscEthg5QcBq6b1MNj8LnajmKB8hjU6VYWPxnL9CX1L8qg0QfnLIk-gt3YG5kVAlVFeIX-yXD8K7okfqO7GOHkCXmm6Id8TmW-VWGYHZZ4dE9C4O0Ua7AanV4tiNYSaosvFKgGHvVbMTxeybPHC4M5UQujoBl1UWIZwf18aro4J7BgPJCER51G8Mk0oBMp8lSXfoWAIZUDW6OijtfW90spDWUyUvqBBKJerQSm8RqVgF_kOnh86197TnjiSE-H7Tq9JBmKVac7SGmX71KrdHLmnRlnjbpH5LNBo8Leq6nTHOFKfDehHsTok80SR-uuQcezDrbVc295M2hVNnLu1xnkZwFvr_FwjNOyLMso0gcW5LHThLZm3vfk8S3rs5xnYoOjza40iWG3dGVGm7pwXhXwTtmBGFkqFhl7ivZUtyZypR9tPIdeq3QGlnjhjj_J185nE0vf4xwRqYjy4MC3VhKNvYQI-BFHcw7ib4zM_HhOIK_s1bmz55zP4w46gBGS2FXpKhwwdDNQ-ja_y6pg8g_Kk7-qw-RGGn4adyJ2joQFv2o55d47SYYLgNEpRMySfSudaSKCyWqOphzX7NZ95dL2V2mk080AVOs-U8p7TAv6LwRsw8Z5M6oUo5nHuUujaTmiHEjfkQyfjphThftjO9yj1Gc0TEPKdTBSvklD8Xc00NAnKDbKj4yx-HJ3UbtI2Ds__k8TLPv4YiVqJIp5jKFV7OUUT7J3p4Hjk0uZ05S6HpLgq5okNt2Eezoe9DdyGJX43E6N8qly6VcxUQxKBi6Ivk1hl75Y8mdPlNJyQs51U5NLKMlPlY8yZ-2U2ns_xs48_K8ssu6jcVL5DOUy9h4LTnphDRRXufCev-L_O_m0UX92tU7DXhG2n0aTamk6T8e9diq2J_ylmWKN4TeLh-NfxH-DxBsY"

function gilbertFixture(woodGatherTime?: number) {
    const { buildOrder, gameProfile, economy: previewEconomy } = previewFixture(gilbertLink)
    // The interruption fixture depends on the original crew being occupied at the command time.
    const economy = { ...previewEconomy, workerCount: 5, woodWorkers: 5 - previewEconomy.goldWorkers,
        woodGatherTime: woodGatherTime ?? previewEconomy.woodGatherTime }
    const args = [economy, (economy.goldWorkers + economy.woodWorkers) * 2,
        gameProfile.player.baseFoodLimit, economy.foodPerFarm, faction.startingTownHall] as const
    return { buildOrder, args }
}

test("the tower after Gilbert interrupts the returning Altar builder", () => {
    // The other wood gatherers have started their next loads when construction is ordered.
    const { buildOrder, args } = gilbertFixture(11.2)
    const previous = simulateBuildOrder(buildOrder, ...args)
    const tower = faction.items.find(item => item.id === "tower-of-mana")!
    const towerRow = { ...tower, orderId: "tower-after-gilbert" }
    const extended = buildOrderWithDependencies(faction, buildOrder, towerRow)
    const result = simulateBuildOrder(extended, ...args, { previous })

    const altar = previous.plan[30]
    const added = result.plan[36]
    expect(altar).toMatchObject({ item: { id: "altar-of-heroes-lvl-2" }, workerId: 6 })
    expect(altar.workerReturnEndTime).toBeCloseTo(435.62, 3)
    expect(added).toMatchObject({ blocked: false, workerId: 6 })
    expect(added.commandTime).toBeCloseTo(434.62, 3)
    expect(result.plan[30].workerReturnEndTime).toBe(added.commandTime)
    expect(result).toEqual(simulateBuildOrder(extended, ...args))
    expect(altar.workerReturnEndTime).toBeCloseTo(435.62, 3)
}, 30000)

test("a previous result without verified simulator state does not change the solve", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10 } }
    const previous = { ...simulateBuildOrder([prepared], ...richArgs) }
    expect(simulateBuildOrder([prepared, farm], ...richArgs, { previous }))
        .toEqual(simulateBuildOrder([prepared, farm], ...richArgs))
})

test("recruiting Fox Rider after Gilbert preserves all earlier actions", () => {
    const { buildOrder, args } = gilbertFixture()
    const previous = simulateBuildOrder(buildOrder, ...args)
    const foxRider = faction.items.find(item => item.id === "fox-rider")!
    const foxRiderRow = { ...foxRider, orderId: "fox-rider-after-gilbert" }
    const extended = buildOrderWithDependencies(faction, buildOrder, foxRiderRow)
    const result = simulateBuildOrder(extended, ...args, { previous })

    expect(result.plan.slice(0, 36)).toEqual(previous.plan)
    expect(result.plan[36].commandTime).toBeCloseTo(433.78, 3)
    expect(result.plan[36].finishTime).toBeCloseTo(472.39, 3)
    expect(result).toEqual(simulateBuildOrder(extended, ...args))
}, 30000)

test("a unit append reports the fresh result when the prior preparation cannot supply it", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10 } }
    const worker = faction.items.find(item => item.id === "worker")!
    const args = [richEconomy, 20, 20, richEconomy.foodPerFarm, faction.startingTownHall] as const
    const previous = simulateBuildOrder([prepared], ...args)
    const extended = [prepared, worker]
    const result = simulateBuildOrder(extended, ...args, { previous })

    expect(result.plan[1]).toMatchObject({ blocked: true, blockedReason: expect.stringContaining("Insufficient supply") })
    expect(result).toEqual(simulateBuildOrder(extended, ...args))
})

test("an appended worker starts gathering after recruitment completes", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10 } }
    const worker = faction.items.find(item => item.id === "worker")!
    const previous = simulateBuildOrder([prepared], ...richArgs)
    const extended = [prepared, worker]
    const result = simulateBuildOrder(extended, ...richArgs, { previous })
    const delivery = result.deliveries.find(entry => entry.worker === richEconomy.workerCount)

    expect(delivery?.time).toBeGreaterThan(result.plan[1].finishTime!)
    expect(result).toEqual(simulateBuildOrder(extended, ...richArgs))
})

test("removing a prepared final action restores gathering from before its departure", () => {
    const prepared = { ...barracks, construction: { preparationDuration: 10 } }
    const preparedFarm = { ...farm, construction: { preparationDuration: 60 } }
    const previous = simulateBuildOrder([prepared, preparedFarm], ...richArgs)
    const result = simulateBuildOrder([prepared], ...richArgs, { previous })

    expect(previous.plan[1].departureTime).toBeLessThan(previous.plan[1].commandTime!)
    expect(result.deliveries).not.toEqual(previous.deliveries)
    expect(result).toEqual(simulateBuildOrder([prepared], ...richArgs))
})
