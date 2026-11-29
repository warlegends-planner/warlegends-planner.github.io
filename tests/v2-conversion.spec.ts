import { expect, test } from "@playwright/test"
import legacyBuildV2 from "../src/game/__fixtures__/legacyBuildV2.json"

test("v2 JSON backdrop cancellation restores focus after a native click", async ({ page }) => {
    await page.goto("http://localhost:2987")
    await page.getByText("Share / Import", { exact: true }).click()
    await page.getByLabel("Import build order JSON").setInputFiles({
        name: "old-build.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacyBuildV2.document)),
    })
    const dialog = page.getByRole("dialog", { name: "Old build order" })
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(dialog.getByRole("button", { name: "Open in legacy planner" })).toBeFocused()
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
    await page.getByRole("button", { name: "Convert to v3", exact: true }).click()
    await expect(page.getByRole("alert")).toContainText("Could not update the build order")
    await expect(page.locator(".factions .selected")).toHaveText("Light")
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("777")
    await page.reload()
    await expect(page.locator(".factions .selected")).toHaveText("Light")
    await expect(page.getByLabel("Starting gold", { exact: true })).toHaveValue("777")
})
