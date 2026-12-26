const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { parseShareableLink } = require('../src/game/shareableLink.ts')
const { simulateBuildOrder } = require('../src/game/buildSimulation.ts')
const { economyFromProfile } = require('../src/game/gameProfile.ts')
const { factions } = require('../src/game/gameData.ts')
const link = "#build=3.eJzFVltv2jAU_i9-xiiEyzTeVqpeJKpOXTUepj0Y5xAsnBgdO6QI8d937ISSpO3YpEl7qBR_5-rvfMf0wFYGM-HYlJWaLwulE24wAWQ9tgO0yuRsOuyxVGTwVGiw308gi6N4wgcxH4z7A_JeCekqg1bp2rEq5iualdLApge2FFZJ_5EandwKtwZ8VhmZPvUnPVYa0wIHcX_QYypXTgl9SxHPKHagnyAp6jpkduR6Ba4EyL9JNFpbgqNjj2Vie6pUxVVJR_14XJVqosM-gVaUmdJ60bFF_TcB97lEEBau6M87DH25l27gmLrYarEnJqkR6wQ6laf-ItTiOOq9Qj6Q3AkhguCGTnOVKRpI3HB6ELmgRseVkz_VTj4u8O0zPxV2PQdqIZAT4HmRLQErYinP2ZoI3CzWattG5pASt3YmtD4bMir3RcoiK7SoqY8q9AZN5ptZQKB-4jsOc5gZaseUeWNcIcTaGaV3WIEzY13bww_sgYaep57Fts1P4SObo1p3rabreZ6BlcDsfFoKRCE39oyoPCmoM1Lbld-CFlkCpcjhLV4a3AC2mXo2ZROyxPFeYNJIpmmoj6s7QAOv9UktCZBcrFeLbHD0zSvg2pvCHobdrI-DI0WFlX0MGzv9cWBuvyXxUQ1tpHDAqw4tq6hd1Kfp6Ng7MOUgu0_85geY_TPsRG4b9QP4MLbuu7DAKwWxk5SCp2-eI8mbYGky4jmp1uzzoJXRUsrEkrldSArrNHC90zxmfxLwAQx6Bzl3CBD6OE_JT22LsBUYNuS6wHpTYv9-mMKVJIEzSipAcAU2HEc9f_n7REM1JDZdCW3h2KofpMPNiq-DeP5PE2_n-HckZgoVab59MZTrrooa2AV16PDI8fT0ynVFEo_idmPV29Au5_zeem79El_shH6XuLJ8Q2kgoXoe6Fy628Q4unjlhk6HzXII1hQowXJJdwbpQs1W-mFUP5_1Zxl-Vuizc_NcukLgvpndX5iX9IT7G0mxJU28k38S_U6K7-7Wqdh7xnVBuXlm8iKD3F16KTZ5-J-ihaVK09S7oeaFo0q6xHaG-_P4CxPIF94"
const { faction, buildOrder, opening, gameProfile } = parseShareableLink(link)
assert.equal(faction, "light")
assert.equal(buildOrder.length, 38)
assert.equal(buildOrder.at(-1).id, "tower-of-mana")

const factionData = factions[faction]
const worker = factionData.items.find(item => item.id === "worker")
assert(worker)
const economy = economyFromProfile(gameProfile, opening)
const initialFoodUsed = (economy.goldWorkers + economy.woodWorkers) * 2
const args = [economy, initialFoodUsed, gameProfile.player.baseFoodLimit, economy.foodPerFarm, factionData.startingTownHall]

function row(order, number, id) {
    const item = order[number - 1]
    assert.equal(item.id, id, `Original row ${number}`)
    return item
}

const scenarios = [
    {
        name: "Insert Worker before Knight (35)",
        change(order) {
            row(order, 35, "knight")
            order.splice(34, 0, worker)
        },
    },
    {
        name: "Delete Knight (35)",
        change(order) {
            row(order, 35, "knight")
            order.splice(34, 1)
        },
    },
    {
        name: "Swap Altar and Sanctuary upgrades (31–32)",
        change(order) {
            const altar = row(order, 31, "altar-of-heroes-lvl-2")
            const sanctuary = row(order, 32, "sanctuary-lvl-2")
            order.splice(30, 2, sanctuary, altar)
        },
    },
    {
        name: "Edit Elven Tree preparation (13): 2.5 s → 4 s",
        change(order) {
            const item = row(order, 13, "elven-tree")
            assert.equal(item.construction.preparationDuration, 2.5)
            order[12] = { ...item, construction: { ...item.construction, preparationDuration: 4 } }
        },
    },
    {
        name: "Move Resources collected (28): 05:00 → 04:50",
        change(order) {
            const item = row(order, 28, "resources-collected")
            assert.equal(item.commandTime, 300)
            order[27] = { ...item, commandTime: 290 }
        },
    },
]

module.exports = { fixtures: [link], names: scenarios.map(s => s.name), runSuite(warmups, rounds, selection) {
    const selected = selection ? scenarios.filter(scenario => scenario.name.startsWith(selection)) : scenarios
    assert(selected.length, 'No matching benchmark case')
    const previous = simulateBuildOrder(buildOrder, ...args)
    assert(previous.plan.every(action => !action.blocked))
    return selected.map(scenario => {
        const changedBuild = [...buildOrder]
        scenario.change(changedBuild)
        const expected = simulateBuildOrder(changedBuild, ...args)
        assert.equal(expected.plan.length, changedBuild.length, scenario.name)
        assert.notDeepEqual(expected, previous, scenario.name)
        const samples = []
        for (let index = 0; index < warmups + rounds; index++) {
            const start = performance.now()
            const result = simulateBuildOrder(changedBuild, ...args, { previous })
            const elapsed = performance.now() - start
            assert.deepEqual(result, expected, scenario.name)
            if (index >= warmups) samples.push(elapsed)
        }
        const sorted = [...samples].sort((a, b) => a - b)
        return { name: scenario.name, samples, summary: { medianMs: sorted[Math.floor(sorted.length / 2)], minMs: sorted[0], maxMs: sorted.at(-1), blocked: expected.plan.filter(action => action.blocked).length } }
    })
} }
