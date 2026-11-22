const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { parseShareableLink } = require('../src/game/shareableLink.ts')
const { simulateBuildOrder } = require('../src/game/buildSimulation.ts')
const { economyFromProfile } = require('../src/game/gameProfile.ts')
const { buildOrderWithDependencies, factions } = require('../src/game/gameData.ts')
const wargRider = require('./warg-rider.cjs')
const link = "#build=3.eJzFVktv20YQ_i9z5gokZRktb7WDJAYcpHCM-hD0MCJH0kKzu8LsUoxg6L8Xu6QiUrbrFijQG_eb9zcP6RlWTgwGqKBjtWw1N8pJQwIZ7Em8dhaqeQZrNPTQMvk_TiCUeXmtikKV5ayADFZYh17Aer0J0Nv8Lm6lmaB6hiV6XcePtePmE4YNyaM2BNUvsyKDzrkJWJQR1VYHjfzJcfMouCd-oKYd4hQZBG3ohkJHZL_V4pg9VEV-zMDg7hSpt-udXs3KRR9qjM5niww8dkYzP13I8tkLgztbC6GnG_RJYR7D_bg0XBwz2DEeSGIiPqAEbdexEKiKRZ79hKIhVBFZoqePzjX32ugAVTlS-oIWoZoveqX4GpSiXeI7en5o_eae9sSJnATft2ZJ0hOr7fosbVC2Txu9myL3tNbO-ltkPgsMWvytrlvTMg7U5z36UZyJyTxRov46Zpz6cOscN66zo3YlE-9vnfVBevDW-TDViA37oq2268jiVBa78JYsuM5-niQ99PMMrFDM-bVEEay3_oxo27Q-iEa-iVswIQulRksv8c7JlmTK1KPrxpDf6N0BpRk544DydfWZxNHP-McMGmI8-Dgt9Yijb3ECPkRR2sO0m8OzOB4zSCv7NW1s9f0ZwmFHUAEyuxoDqT5DDz21T8Orujpmz6ADmbsmbn6C4T_DTuRO0diAN22HvFtPqp8gOI1S0ozJK2n9BjKonTFom37Nfi0mHn3npPEG7TRQjT4wKd6zKuGfGLwBE-_JqiBEKY9zl2LXdkI7lLQhH1oZNqWM98O1oUNpzmiRgVBoZaR4lcXi7xqmvklQrZA9HSfx0-got1KbNDz_TxIv-_jvSDRaNPEUQ6k3l1M0wt6ZDk5HTq1PV-5ySMqrcppYfxum4ULc28htXOJ3M7E6KO3VVjNTA1kCLoq-TGKRv1vyaE7n43BC3rVSk1e1Y6Y6pJgT9_N8OJ_DZ5d-VuZ5flG5rUOLchh7jwWrjphjRTXuQiuv-L_O_24UX92tU7DXhJvWoFXG2daQDe9diq1N_ykm2FrzkuTS1P1QouM1PP55_AvTrA6Y"
const gilbertLink = "#build=3.eJzFVktv20YQ_i9zJgWSsoyWt9pBEgMOUjhGfSh6GJEjcqHZXWF2KVYw9N-LXVIRKdt1AwTojfvN-5uH9AwbKxo9lNBzuu4U16mVmgQS2JM4ZQ2UywQa1PTQMbk_TiAUWXGd5nlaFIscEthg5QcBq6b1MNj8LnajmKB8hjU6VYWPxnL9CX1L8qg0QfnLIk-gt3YG5kVAlVFeIX-yXD8K7okfqO7GOHkCXmm6Id8TmW-VWGYHZZ4dE9C4O0Ua7AanV4tiNYSaosvFKgGHvVbMTxeybPHC4M5UQujoBl1UWIZwf18aro4J7BgPJCER51G8Mk0oBMp8lSXfoWAIZUDW6OijtfW90spDWUyUvqBBKJerQSm8RqVgF_kOnh86197TnjiSE-H7Tq9JBmKVac7SGmX71KrdHLmnRlnjbpH5LNBo8Leq6nTHOFKfDehHsTok80SR-uuQcezDrbVc295M2hVNnLu1xnkZwFvr_FwjNOyLMso0gcW5LHThLZm3vfk8S3rs5xnYoOjza40iWG3dGVGm7pwXhXwTtmBGFkqFhl7ivZUtyZypR9tPIdeq3QGlnjhjj_J185nE0vf4xwRqYjy4MC3VhKNvYQI-BFHcw7ib4zM_HhOIK_s1bmz55zP4w46gBGS2FXpKhwwdDNQ-ja_y6pg8g_Kk7-qw-RGGn4adyJ2joQFv2o55d47SYYLgNEpRMySfSudaSKCyWqOphzX7NZ95dL2V2mk080AVOs-U8p7TAv6LwRsw8Z5M6oUo5nHuUujaTmiHEjfkQyfjphThftjO9yj1Gc0TEPKdTBSvklD8Xc00NAnKDbKj4yx-HJ3UbtI2Ds__k8TLPv4YiVqJIp5jKFV7OUUT7J3p4Hjk0uZ05S6HpLgq5okNt2Eezoe9DdyGJX43E6N8qly6VcxUQxKBi6Ivk1hl75Y8mdPlNJyQs51U5NLKMlPlY8yZ-2U2ns_xs48_K8ssu6jcVL5DOUy9h4LTnphDRRXufCev-L_O_m0UX92tU7DXhG2n0aTamk6T8e9diq2J_ylmWKN4TeLh-NfxH-DxBsY"
const towerLastLink = "#build=3.eJzFVktv20YQ_i9zJgWSsoyWt9pBEgMOUjhGfQh6GJEjaqHZXWF2KUYw9N-LXVIRSdt1CxTojfvN-5uH9AwbKxo9lNBxum4V16mVmgQSOJA4ZQ2UywQa1PTQMrk_ziAUWXGd5nlaFIscEthg5XsBq2brobf5XexGMUH5DGt0qgofjeX6E_otyaPSBOUvizyBztoJmBcBVUZ5hfzJcv0oeCB-oLod4uQJeKXphnxHZL5VYpkdlHl2SkDj_hypt-udXi2KVR9qjC4XqwQcdloxP81k2eKFwZ2phNDRDbqosAzhfswNV6cE9oxHkpCI8yhemSYUAmW-ypKfUDCEMiBrdPTR2vpeaeWhLEZKX9AglMtVrxReg1Kwi3wHzw-t297TgTiSE-H7Vq9JemKVaS7SGmX3tFX7KXJPjbLG3SLzRaDR4G9V1eqWcaA-69GPYnVI5oki9dch49iHW2u5tp0ZtSuaOHdrjfPSg7fW-alGaNgXZZRpAotTWejCWzJvO_N5kvTQzwuwQdGX1xpFsNq5C6JM3TovCvkmbMGELJQKDb3EOys7kilTj7YbQ26r9keUeuSMPcrXzWcSSz_jnxKoifHowrRUI46-hQn4EERxD-NuDs_8dEogruzXuLHl92fwxz1BCchsK_SU9hk66Kl9Gl7l1Sl5BuVJ39Vh8yMM_xl2JneKhga8aTvk3TpK-wmC8yhFzZB8Kq3bQgKV1RpN3a_Zr_nEo-us1E6jmQaq0HmmlA-cFvBPDN6AiQ9kUi9EMY9Ll0LX9kJ7lLghH1oZNqUI98O2vkOpL2iegJBvZaR4lYTi72qmvklQbpAdnSbx4-ikdpNu4_D8P0m87OO_I1ErUcRTDKXazqdohL0zHRyPXNqcr9x8SIqrYppYfxum4XzY28BtWOJ3MzHKp8qlO8VMNSQRmBU9T2KVvVvyaE6X43BCzrZSkUsry0yVjzEn7pfZcD6Hzy7-rCyzbFa5qXyLchx7DwWnHTGHiirc-1Ze8X-d_d0ovrpb52CvCbetRpNqa1pNxr93KXYm_qeYYI3iNcnc1P5IRdVzYmfN_fP0F9fVF9c"

const scenarios = [
    { name: "Append second Tower of Mana after Fox Rider", link, count: 37, last: "fox-rider", towerCount: 1, append: "tower-of-mana" },
    { name: "Append second Tower of Mana after Gilbert", link: gilbertLink, count: 36, last: "gilbert", towerCount: 1, append: "tower-of-mana" },
    { name: "Append Fox Rider after Gilbert", link: gilbertLink, count: 36, last: "gilbert", towerCount: 1, append: "fox-rider" },
    { name: "Delete final Tower of Mana", link: towerLastLink, count: 38, last: "tower-of-mana", towerCount: 2 },
]

function prepareScenario(scenario) {
    const { faction, buildOrder, opening, gameProfile } = parseShareableLink(scenario.link)
    assert.equal(faction, "light")
    assert.equal(buildOrder.length, scenario.count)
    assert.equal(buildOrder.at(-1).id, scenario.last)
    assert.equal(buildOrder.filter(item => item.id === "tower-of-mana").length, scenario.towerCount)

    const factionData = factions[faction]
    let changedBuild = buildOrder.slice(0, -1)
    if (scenario.append) {
        const item = factionData.items.find(item => item.id === scenario.append)
        assert(item)
        if (item.id === "tower-of-mana") assert.equal(item.construction?.preparationDuration ?? 0, 0)
        changedBuild = buildOrderWithDependencies(factionData, buildOrder, item)
        assert.equal(changedBuild.length, buildOrder.length + 1)
        assert.equal(changedBuild.at(-1), item)
    }

    const economy = economyFromProfile(gameProfile, opening)
    const initialFoodUsed = (economy.goldWorkers + economy.woodWorkers) * 2
    const args = [economy, initialFoodUsed, gameProfile.player.baseFoodLimit, economy.foodPerFarm, factionData.startingTownHall]
    return { buildOrder, changedBuild, args }
}

module.exports = { fixtures: [link, gilbertLink, towerLastLink, wargRider.link], runSuite(warmups, rounds) {
    return [...scenarios, wargRider].map(scenario => {
        const isWargRider = scenario === wargRider
        const { buildOrder, changedBuild, args } = isWargRider ? wargRider.prepare() : prepareScenario(scenario)
        if (isWargRider) return measureWargRider(buildOrder, changedBuild, args, warmups, rounds)
        const previous = simulateBuildOrder(buildOrder, ...args)
        assert(previous.plan.every(action => !action.blocked), scenario.name)
        const expected = simulateBuildOrder(changedBuild, ...args)
        assert.equal(expected.plan.length, changedBuild.length, scenario.name)
        assert(expected.plan.every(action => !action.blocked), scenario.name)
        const samples = []
        for (let index = 0; index < warmups + rounds; index++) {
            const start = performance.now()
            const result = simulateBuildOrder(changedBuild, ...args, { previous })
            const elapsed = performance.now() - start
            assert.deepEqual(result, expected, scenario.name)
            if (index >= warmups) samples.push(elapsed)
        }
        return { name: scenario.name, samples, summary: summarize(samples) }
    })
}, runWargRiderDiagnostic(resetWorkCounts) {
    const { buildOrder, changedBuild, args } = wargRider.prepare()
    const baselineSetup = resetWorkCounts()
    const previous = simulateBuildOrder(buildOrder, ...args)
    const addition = resetWorkCounts()
    const result = simulateBuildOrder(changedBuild, ...args, { previous })
    wargRider.assertResult(result)
    return { name: wargRider.name, summary: { baselineSetup, addition } }
} }

function measureWargRider(buildOrder, changedBuild, args, warmups, rounds) {
    const previous = simulateBuildOrder(buildOrder, ...args)
    assert(previous.plan.every(action => !action.blocked), wargRider.name)
    const expected = simulateBuildOrder(changedBuild, ...args)
    wargRider.assertResult(expected)
    const setupSamples = []
    const samples = []
    const combinedSamples = []
    for (let index = 0; index < warmups + rounds; index++) {
        const setupStart = performance.now()
        const setup = simulateBuildOrder(buildOrder, ...args)
        const setupMs = performance.now() - setupStart
        const appendStart = performance.now()
        const result = simulateBuildOrder(changedBuild, ...args, { previous })
        const appendMs = performance.now() - appendStart

        assert.deepEqual(setup, previous)
        assert.deepEqual(result, expected)
        wargRider.assertResult(result)
        if (index >= warmups) {
            setupSamples.push(setupMs)
            samples.push(appendMs)
            combinedSamples.push(setupMs + appendMs)
        }
    }
    return {
        name: wargRider.name,
        samples,
        summary: summarize(samples),
        setup: { samples: setupSamples, summary: summarize(setupSamples) },
        setupAndAppend: { samples: combinedSamples, summary: summarize(combinedSamples) },
    }
}

function summarize(samples) { const sorted = [...samples].sort((a, b) => a - b); return { medianMs: sorted[Math.floor(sorted.length / 2)], minMs: sorted[0], maxMs: sorted.at(-1) } }
