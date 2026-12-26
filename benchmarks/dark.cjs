const assert = require("node:assert/strict")
const { performance } = require("node:perf_hooks")
const { parseShareableLink } = require("../src/game/shareableLink.ts")
const { simulateBuildOrder } = require("../src/game/buildSimulation.ts")
const { economyFromProfile } = require("../src/game/gameProfile.ts")
const { factions } = require("../src/game/gameData.ts")
const links = [
    "#build=3.eJyFU01v4kAM_S9zThCkhZW4ban6IVF1RdFyWPVgEieM6mQiz4QsQvz39WSgkFYrDkjM8_NH3rP3KjdcglNT1VK8bjRlseEMWUVqi2y1qdT0JlIFlLhoCO3vE6iSYTKJR0k8Gg9Gws4hdSGQAX-okPKLTa4J1XSv1mB16v8UhrJHcBvkpS4l9GMwiVRrTA8cJYNRpHSlnQZ6lIwlwxZpgVlzbCNhJ9Q7dC1i9ZayIbICDw-RKqE-dQp5oejtIBmHVj00UhbaUhOtvkSGg2_05yplBIt38vOEG9_s79fEscxQE-xERhnDOmCnq8J_hgw4HkafkE8UuiAiDz7Ia65LLW4kF6QXqEBMGAeSfx1JPo90sXG-8qKxmznKCJ00HTxvyjVykFXqnKPeodVG131kjoUoa2dAdA6U0u5nmjZlQ3AUfhjQBzalH2aFnfATP3HnwszIOKatLszqUqydSXnHAZwZ6_oMb9eLWF4VXsV-zLvwv5iTXk-9oY9-noEcuDy_1sAM6Yc9I7rKGplMdu3On0BPLOAUKvyOt4Y_kPtKLU17CVnReAecXRQjMfU1f0I2-NlftiVDWRfrtyW90OjNb8C9D3VH2B3m8Tk6SFZ3r6_duU7_7JXb1bJ80oNMCg7jMKFVQdrV8TW9PUR7pR2Wz7J7ypLsrboKBUWv875DtS6s212lnUy5Sky1A5Erpi3FiXzbpWBewJqxBu6W9b5h-FyTxuJzRhhkUNMcyOKhV7kwa9JVTLDud3Te1djksbdYHd4P_wDCAs0o",
    "#build=3.eJy1U01v2kAQ_S97thE4IZW4NURJkIhSEVQOVQ-DPTYrxl5rdh0XIf57Z70k4ERVpTY5ILFvPt74zZu9yg2X4NREtRSvG01ZbDhDVpF6RrbaVGpyEakCSlw0hPb7C6iSYXIVj5J4NB6MJDuH1IVABrxVoeQbm1wTqslercHq1P8pDGV34DbIS11K6MvgKlKtMT1wlAxGkdKVdhroTiqWDM9IC8yaI42EnaReo2sRq6eUDZEVeHiIVAn1C1OoC00vB8k4UPXQSFloS020ehMZDt6lz6qUESxey88nXHiyX28LxzJDTbATGWUM64Cdrgr_GTLgeBi9Qr5Q0gURefBWXnNdatlGcpb0ABXIEsYhyb-OSb6OdLFxvvOisZs5ygidNB08b8o1cpBV-pyifkOrja77yBwLUdZOgegUKIXua5o2ZUNwFH4Y0Fs2pR9mhZ3wV37ibgtTI-OYtjpbVldi7VTaOw7g1FjXz_DrepCVV4VXsR_zW_hTzAnXfW_o4z5PQA5cnl5rYIZ0a0-IrrJGJhOvXfsT6IkFnEKF7_HW8Ba5r9TStOeQFY13wNlZM5KlPub3yAZf-cUtGYpdrHdLeqbRk3fAjQ91R9gd5vE5OkhVd6-P3blOfuyV29ViPuEgk4LDOExoVZB2dXxNLg_RXmmH5Uy8pyyJb9VfoaCotDqfz89bM9bAnTduGobX42wszjLCwKomOZDFwz8w17qwbvfZxC-W-GyeVDuQXcf0THHyoWSFWZOuYoL1h7Z13tGxyWNv7__u_PPwG-i2Qh0",
]

const builds = links.map(link => {
    const { faction, buildOrder, opening, gameProfile } = parseShareableLink(link)
    assert.equal(buildOrder.length, 12)
    const economy = economyFromProfile(gameProfile, opening)
    const initialFoodUsed = (economy.goldWorkers + economy.woodWorkers) * 2
    return {
        buildOrder,
        simulationArgs: [
            economy, initialFoodUsed, gameProfile.player.baseFoodLimit,
            economy.foodPerFarm, factions[faction].startingTownHall,
        ],
    }
})

function run({ buildOrder, simulationArgs }) {
    const actions = []
    const timings = []
    for (const action of buildOrder) {
        actions.push(action)
        const start = performance.now()
        const { plan } = simulateBuildOrder(actions, ...simulationArgs)
        const elapsed = performance.now() - start
        timings.push(elapsed)
        assert.equal(plan.length, actions.length)
        assert.equal(plan.filter(entry => entry.blocked).length, 0)
    }
    return { timings, total: timings.reduce((sum, elapsed) => sum + elapsed, 0) }
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    return (sorted[middle] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2
}

module.exports = { fixtures: links, runSuite(warmups, rounds) {
    const samples = builds.map(() => [])
    for (let round = 0; round < warmups + rounds; round++) {
        for (const index of round % 2 === 0 ? [0, 1] : [1, 0]) {
            const result = run(builds[index])
            if (round >= warmups) samples[index].push(result)
        }
    }
    return samples.map((runs, index) => ({ name: 'Build ' + (index + 1), samples: runs,
        summary: { actionMediansMs: builds[index].buildOrder.map((action, step) => ({ action: action.name, median: median(runs.map(run => run.timings[step])) })),
            totalMedianMs: median(runs.map(run => run.total)), totalMinMs: Math.min(...runs.map(run => run.total)), totalMaxMs: Math.max(...runs.map(run => run.total)) } }))
} }
