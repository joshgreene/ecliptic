// Drives the zodiac library in a browser, on the preview build: npm run preview, serve preview-dist, then node scripts/check-zodiacs.mjs [url] [output folder]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const url = process.argv[2] ?? "http://localhost:3222/", out = process.argv[3] ?? "test-output"; mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
const problems = [], p = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); p.setDefaultTimeout(8000); p.on("pageerror", (e) => problems.push(e.message));
const step = async (name, f) => { try { await f(); console.log("ok  ", name); } catch (e) { console.log("FAIL", name, "\n     ", e.message.split("\n").slice(0, 6).join("\n      ")); process.exitCode = 1; } };
const link = (name) => p.getByRole("link", { name, exact: true }).click(), row = (t) => p.getByRole("listitem").filter({ hasText: t }), zodiac = p.locator(".options select").first();
await p.goto(url); await p.waitForSelector("#natal");
await step("the chart's zodiac list leads to the library", async () => { await zodiac.selectOption("more"); await p.getByRole("heading", { name: "Zodiac library" }).waitFor(); await p.screenshot({ path: `${out}/zodiacs.png`, fullPage: true }); });
await step("search narrows the library", async () => { await p.getByLabel("Search names").fill("ophiuchus"); assert.equal(await p.getByRole("listitem").count(), 1); await p.getByLabel("Search names").fill(""); });
await step("one click adds a zodiac, and it can go straight on the chart", async () => { await row("Thirteen uneven").getByRole("button", { name: "Add" }).click(); await row("Thirteen uneven").getByText("Added", { exact: true }).waitFor(); await p.getByRole("button", { name: /^Use it on/ }).click(); await p.waitForSelector("#natal"); assert.equal(await zodiac.inputValue(), "library-a"); });
await step("new zodiacs are shared unless you say otherwise", async () => {
  await link("Settings"); await p.getByRole("row", { name: /^Tropical/ }).getByRole("button", { name: "Copy" }).click(); assert.ok(await p.getByLabel("Share in the public library").isChecked()); await p.getByLabel("Description").fill("Mine"); await p.screenshot({ path: `${out}/share.png` });
  await p.getByRole("button", { name: "Save zodiac" }).click(); await p.getByText("version 1, shared").waitFor(); });
await step("editing it keeps it shared, with a new version", async () => { await p.getByRole("button", { name: "Edit" }).click(); await p.getByLabel("Taurus starts at").fill("31"); await p.getByRole("button", { name: "Save zodiac" }).click(); await p.getByText("version 2, shared").waitFor(); });
await step("it can be made private", async () => { await p.getByRole("button", { name: "Edit" }).click(); await p.getByLabel("Share in the public library").uncheck(); await p.getByRole("button", { name: "Save zodiac" }).click(); await p.getByText("version 2, shared").waitFor({ state: "detached" }); await link("Browse the zodiac library"); assert.equal(await row("my version").count(), 0); });
await step("new charts use the zodiac you choose", async () => { await link("Settings"); await p.getByRole("row", { name: /^Sidereal, Lahiri/ }).getByRole("button", { name: "Use for new charts" }).click(); await p.getByRole("row", { name: /^Sidereal, Lahiri/ }).getByText("New charts use this").waitFor(); await p.screenshot({ path: `${out}/settings.png`, fullPage: true }); });
await step("the library fits a phone", async () => { await link("Browse the zodiac library"); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/zodiacs-phone.png` }); { const w = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 390, `${w}px wide`); } await link("Settings"); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/settings-phone.png` }); { const w = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 390, `${w}px wide`); } });
await step("no errors", async () => assert.deepEqual(problems, []));
await browser.close();
