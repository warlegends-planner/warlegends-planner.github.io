const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { parseShareableLink } = require('../src/game/shareableLink.ts')
const { simulateBuildOrder } = require('../src/game/buildSimulation.ts')
const { economyFromProfile } = require('../src/game/gameProfile.ts')
const { factions } = require('../src/game/gameData.ts')
const link = "#build=3.eJzFVktv20YQ_i9zJgWSsoyWt9pBEgMOUjhGfQh6GJEjaqHZXWF2KUYw9N-LXVIRSdt1CxTojfvN-5uH9AwbKxo9lNBxum4V16mVmgQSOJA4ZQ2UywQa1PTQMrk_ziAUWXGd5nlaFIscEthg5XsBq2brobf5XexGMUH5DGt0qgofjeX6E_otyaPSBOUvizyBztoJmBcBVUZ5hfzJcv0oeCB-oLod4uQJeKXphnxHZL5VYpkdlHl2SkDj_hypt-udXi2KVR9qjC4XqwQcdloxP81k2eKFwZ2phNDRDbqosAzhfswNV6cE9oxHkpCI8yhemSYUAmW-ypKfUDCEMiBrdPTR2vpeaeWhLEZKX9AglMtVrxReg1Kwi3wHzw-t297TgTiSE-H7Vq9JemKVaS7SGmX3tFX7KXJPjbLG3SLzRaDR4G9V1eqWcaA-69GPYnVI5oki9dch49iHW2u5tp0ZtSuaOHdrjfPSg7fW-alGaNgXZZRpAotTWejCWzJvO_N5kvTQzwuwQdGX1xpFsNq5C6JM3TovCvkmbMGELJQKDb3EOys7kilTj7YbQ26r9keUeuSMPcrXzWcSSz_jnxKoifHowrRUI46-hQn4EERxD-NuDs_8dEogruzXuLHl92fwxz1BCchsK_SU9hk66Kl9Gl7l1Sl5BuVJ39Vh8yMM_xl2JneKhga8aTvk3TpK-wmC8yhFzZB8Kq3bQgKV1RpN3a_Zr_nEo-us1E6jmQaq0HmmlA-cFvBPDN6AiQ9kUi9EMY9Ll0LX9kJ7lLghH1oZNqUI98O2vkOpL2iegJBvZaR4lYTi72qmvklQbpAdnSbx4-ikdpNu4_D8P0m87OO_I1ErUcRTDKXazqdohL0zHRyPXNqcr9x8SIqrYppYfxum4XzY28BtWOJ3MzHKp8qlO8VMNSQRmBU9T2KVvVvyaE6X43BCzrZSkUsry0yVjzEn7pfZcD6Hzy7-rCyzbFa5qXyLchx7DwWnHTGHiirc-1Ze8X-d_d0ovrpb52CvCbetRpNqa1pNxr93KXYm_qeYYI3iNcnc1P5IRdVzYmfN_fP0F9fVF9c"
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
