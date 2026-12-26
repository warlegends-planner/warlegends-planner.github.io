const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { parseShareableLink } = require('../src/game/shareableLink.ts')
const { simulateBuildOrder } = require('../src/game/buildSimulation.ts')
const { economyFromProfile } = require('../src/game/gameProfile.ts')
const { buildOrderWithDependencies, factions } = require('../src/game/gameData.ts')
const wargRider = require('./warg-rider.cjs')
const link = "#build=3.eJzFVltv2jAU_i9-xiiEyzTeVqpeJKpOXTUepj0Y5xAsnBgdO6QI8d937ISSpO3YpEl7qBR_5_b5nO-YHtjKYCYcm7JS82WhdMINJoCsx3aAVpmcTYc9looMngoN9vsJZHEUT_gg5oNxf0DeKyFdZdAqXTtWxXxFs1Ia2PTAlsIq6T9So5Nb4daAzyoj06f-pMdKY1rgIO4PekzlyimhbyniGcUO9BMkRV2HzI5cr8CVAPk3iUZrS3B07LFMbE-Vqrgq6agfj6tSTXTYJ9CKMlNaLzq2qP8m4D6XCMLCFf15h6Ev99INHBOLrRZ76iQRsU6gU3nqL0IUx1HvFfKB5E4INQhu6DRXmaKBxA2nB5ELIjqunPypdvJxod8-81Nh13MgCqE5AZ4X2RKwaizlOVsTgZvFWm3byBxS6q2dCa3PhozKfZGyyAot6tZHFXqDJvNkFhBaP_GMwxxmhuiYMm-MK4RYO6P0DitwZqxre_iBPdDQ89R3sW3zU_jI5qjWXYt0Pc8zsBKYnU9LgSjkxp4RlScFMSO1XfktaDVLoBQ5vMVLgxvAdqeeTdmELPV4LzBpJNM01MfVHaCB1_qklgRILtarRTZ69M0r4Nqbwh6G3ayPgyNFhZV9DBs7_XFgbr8l8VENbaRwwCuGllWtXdSn6ejYOzDlILtP_OYHmP0z7NTcNuoH8GFszbuwwCsFsZOUgqcnz5HkTbA0GfU5qdbs86CV0VLKxJK5XUgK6zRwvdM8Zn8S8AEMegc5dwgQeJyn5Ke2RdgKDBtyXWC9KbF_P0zhSpLAGSUVILgCG46jnr_8faKhGhKbroS2cGzVD9LhZsXXQTz_h8TbOf5dEzOFijTfvhjKdVdFDeyCOnR45Hh6euW6IolHcZtY9Ta0yzm_t763fokvMqHfJa4s31AaSKieBzqX7pIYRxev3NDpsFkOwZoCJVgu6c4gXajZSj-M6uez_izDzwp9dm6eS1cI3Dez-wvzkp5wfyMptqSJd_JPot9J8d3dOhV7z7guKDfPTF5kkLtLL8UmD_9TtLBUaZp6N9S8cFT-NTz-PP4CDuIOnw"
const gilbertLink = "#build=3.eJzFVltv2jAU_i9-jlEIl2m8rVS9SFSd2mo8THswziFYODE6dsgQ4r_v2Akloe3YpEl7qBR_5-rvfMd0z5YGc-HYhFWaL0qlU24wBWQR2wJaZQo2GUQsEzk8lRrstyPIkjgZ837C-6Nen7yXQrraoFW2cqyO-YpmqTSwyZ4thFXSf2RGp7fCrQBfVE6mT71xxCpjOmA_6fUjpgrllNC3FPGCYgv6CdKyqUNmR65X4CqA4lmi0doSHB8ilovNsVIdVycd9pJRXaqNDnoEWlHlSuv5mS3uvQm4LySCsHBFf95h4Mv9PA8cURcbLXbEJDVinUCnisxfhFocxdEr5APJnRAiCG7oNFO5ooEkLacHUQhqdFQ7-VPj5OMC3z7zU2lXM6AWAjkBnpX5ArAmlvKcrKnA9XylNl1kBhlxa6dC65Mhp3JfpCzzUouG-rhGb9Dkvpk5BOrHvuMwh6mhdkxVtMYVQqydUnqHNTg11nU9_MAeaOhF5lns2vwUPrI5qnXXabqZ5wlYCsxPp4VAFHJtT4gq0pI6I7Vd-S3okCVQigLe4pXBNWCXqRdTtSFLHO8Epq1kmob6uLwDNPBan9SSAsnFerXIFkfPXgHX3hT2MOxmc-wfKCqs7GPY2Mn3PXO7DYmPamgjhQNed2hZTe28OU2Gh2jPlIP8PvWbH2D2z7AjuV3UD-DD2Kbv0gKvFcSOUgqevnmOJG-CpcmJ57Res8_9TkZLKVNL5m4hKazTwPVW84T9ScAHMOgtFNwhQOjjNCU_tQ3CRmDYkOsSm01J_PthSleRBE4oqQDBldhyHEb-8vephnpIbLIU2sKhUz9Ih5slXwXx_J8m3s7x70jMFSrSfPdiKFfnKmphF9ShwyPHs-Mrdy6SZJh0G6vfhm455_fWc-uX-GIn9LvEleVrSgMp1fPA2aXPmxjFF6_c0umgXQ7BmhIlWC7pziBdqNlJP4ib57P5rMLPCn2e3byQrhS4a2f3F-YVPeH-RlJsSBPv5B_Hv5Piu7t1LPaecVVSbp6bosyhcJdeinUR_qfoYJnSNHUCfxx-ARuGBs0"
const towerLastLink = "#build=3.eJzFVltv2jAU_i9-xiiEyzTeVqpeJKpOXTUepj0Y5xAsnBgdO6QI8d937ISSpO3YpEl7qBR_5-rvfMf0wFYGM-HYlJWaLwulE24wAWQ9tgO0yuRsOuyxVGTwVGiw308gi6N4wgcxH4z7A_JeCekqg1bp2rEq5iualdLApge2FFZJ_5EandwKtwZ8VhmZPvUnPVYa0wIHcX_QYypXTgl9SxHPKHagnyAp6jpkduR6Ba4EyL9JNFpbgqNjj2Vie6pUxVVJR_14XJVqosM-gVaUmdJ60bFF_TcB97lEEBau6M87DH25l27gmLrYarEnJqkR6wQ6laf-ItTiOOq9Qj6Q3AkhguCGTnOVKRpI3HB6ELmgRseVkz_VTj4u8O0zPxV2PQdqIZAT4HmRLQErYinP2ZoI3CzWattG5pASt3YmtD4bMir3RcoiK7SoqY8q9AZN5ptZQKB-4jsOc5gZaseUeWNcIcTaGaV3WIEzY13bww_sgYaep57Fts1P4SObo1p3rabreZ6BlcDsfFoKRCE39oyoPCmoM1Lbld-CFlkCpcjhLV4a3AC2mXo2ZROyxPFeYNJIpmmoj6s7QAOv9UktCZBcrFeLbHD0zSvg2pvCHobdrI-DI0WFlX0MGzv9cWBuvyXxUQ1tpHDAqw4tq6hd1Kfp6Ng7MOUgu0_85geY_TPsRG4b9QP4MLbuu7DAKwWxk5SCp2-eI8mbYGky4jmp1uzzoJXRUsrEkrldSArrNHC90zxmfxLwAQx6Bzl3CBD6OE_JT22LsBUYNuS6wHpTYv9-mMKVJIEzSipAcAU2HEc9f_n7REM1JDZdCW3h2KofpMPNiq-DeP5PE2_n-HckZgoVab59MZTrrooa2AV16PDI8fT0ynVFEo_idmPV29Au5_zeem79El_shH6XuLJ8Q2kgoXoe6Fy628Q4unjlhk6HzXII1hQowXJJdwbpQs1W-mFUP5_1Zxl-Vuizc_NcukLgvpndX5iX9IT7G0mxJU28k38S_U6K7-7Wqdh7xnVBuXlm8iKD3F16KTZ5-J-ihaVK09S7oeaFo0q6xHaG-_P4CxPIF94"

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
