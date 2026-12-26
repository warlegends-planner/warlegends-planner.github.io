import { expect, test } from "@playwright/test"
import legacyBuildV2 from "../src/game/__fixtures__/legacyBuildV2.json"
import { createLegacyBuildOrderLink } from "../src/game/shareableLink"

test("v2 JSON backdrop cancellation restores focus after a native click", async ({ page }) => {
    await page.goto("http://localhost:2987")
    await page.getByText("Share / Import", { exact: true }).click()
    await page.getByLabel("Import build order JSON").setInputFiles({
        name: "old-build.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacyBuildV2.document)),
    })
    const dialog = page.getByRole("dialog", { name: "Old economy build order" })
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(dialog.getByRole("button", { name: "Open in old economy planner" })).toBeFocused()
    await page.mouse.click(5, 5)
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText("Share / Import", { exact: true })).toBeFocused()
    await expect(page.locator(".factions .selected")).toHaveText("Light")
})

test("failed v2 JSON recalculation preserves the working draft and active profile", async ({ page }) => {
    await page.addInitScript(() => {
        const BrowserWorker = window.Worker
        window.Worker = class extends BrowserWorker {
            postMessage() { setTimeout(() => this.dispatchEvent(new ErrorEvent("error")), 0) }
        }
    })
    await page.goto("http://localhost:2987")
    await page.getByLabel("Starting gold", { exact: true }).fill("777")
    await page.getByText("Share / Import", { exact: true }).click()
    await page.getByLabel("Import build order JSON").setInputFiles({
        name: "old-build.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacyBuildV2.document)),
    })
    await page.getByRole("button", { name: "Convert to new economy", exact: true }).click()
    await expect(page.getByRole("alert")).toContainText("Could not update the build order")
    await expect(page.locator(".factions .selected")).toHaveText("Light")
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("777")
    await page.reload()
    await expect(page.locator(".factions .selected")).toHaveText("Light")
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("777")
})

test("v2 link cancellation offers again on reload and conversion consumes only build", async ({ page }) => {
    await page.goto(`http://localhost:2987/${legacyBuildV2.hash}&view=timeline`)
    const dialog = page.getByRole("dialog", { name: "Old economy build order" })
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click()
    expect(new URL(page.url()).hash).toBe(`${legacyBuildV2.hash}&view=timeline`)
    await page.reload()
    await dialog.getByRole("button", { name: "Convert to new economy", exact: true }).click()
    await expect(page.getByRole("status")).toContainText("Converted to v3")
    await expect(page).toHaveURL("http://localhost:2987/#view=timeline")
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("400")
    await expect(page.locator(".factions .selected")).toHaveText("Dark")
    await page.reload()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator(".factions .selected")).toHaveText("Dark")
    await expect(page.getByRole("button", { name: "Remove Slave", exact: true })).toHaveCount(0)
})

test("failed v2 link recalculation keeps the fragment and previous draft for retry", async ({ page }) => {
    await page.addInitScript(() => {
        const BrowserWorker = window.Worker
        window.Worker = class extends BrowserWorker {
            postMessage() { setTimeout(() => this.dispatchEvent(new ErrorEvent("error")), 0) }
        }
    })
    await page.goto("http://localhost:2987")
    await page.getByLabel("Starting gold", { exact: true }).fill("777")
    await page.evaluate(hash => { location.hash = hash }, legacyBuildV2.hash)
    await page.getByRole("button", { name: "Convert to new economy", exact: true }).click()
    await expect(page.getByRole("alert")).toContainText("Could not update the build order")
    expect(new URL(page.url()).hash).toBe(legacyBuildV2.hash)
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("777")
    await page.reload()
    await expect(page.getByRole("dialog", { name: "Old economy build order" })).toBeVisible()
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("777")
})

test("an earlier conversion does not consume a newer v2 link waiting for its own choice", async ({ page }) => {
    await page.addInitScript(() => {
        const pending: Array<() => void> = []
        Object.assign(window, { conversionWork: pending })
        const BrowserWorker = window.Worker
        window.Worker = class extends BrowserWorker {
            postMessage(message: unknown) { pending.push(() => super.postMessage(message)) }
        }
    })
    const release = () => page.evaluate(() => {
        (window as unknown as { conversionWork: Array<() => void> }).conversionWork.shift()!()
    })
    await page.goto(`http://localhost:2987/${legacyBuildV2.hash}`)
    await page.getByRole("button", { name: "Convert to new economy", exact: true }).click()
    await expect(page.locator(".sc2-shell")).toHaveAttribute("aria-busy", "true")
    const doc = { ...legacyBuildV2.document,
        gameProfile: { ...legacyBuildV2.document.gameProfile, player: { ...legacyBuildV2.document.gameProfile.player, startingGold: 700 } },
    }
    const newerHash = new URL(createLegacyBuildOrderLink(JSON.stringify(doc))).hash
    await page.evaluate(hash => { location.hash = hash }, newerHash)
    await expect(page.getByRole("dialog", { name: "Old economy build order" })).toBeVisible()
    await release()
    await expect(page.locator(".sc2-shell")).toHaveAttribute("aria-busy", "false")
    expect(new URL(page.url()).hash).toBe(newerHash)
    await expect(page.getByRole("status")).toHaveCount(0)
    await page.getByRole("button", { name: "Convert to new economy", exact: true }).click()
    await expect(page.locator(".sc2-shell")).toHaveAttribute("aria-busy", "true")
    await release()
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("950")
    await expect(page).toHaveURL("http://localhost:2987/")
    await expect(page.getByRole("status")).toContainText("Converted to v3")
})
