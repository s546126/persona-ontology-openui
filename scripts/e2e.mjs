#!/usr/bin/env node
// Headless Chromium E2E against `vite preview` (production build).
// Usage: npm run build && npm run e2e
// Env: CHROME_PATH (default /usr/bin/chromium), E2E_PORT (default 4317)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const PORT = Number(process.env.E2E_PORT || 4317);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = path.join(process.cwd(), "artifacts");
const CHROME = process.env.CHROME_PATH || "/usr/bin/chromium";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function check(name, cond, detail = "") {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) throw new Error(`E2E assertion failed: ${name} ${detail}`);
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`preview server not ready at ${url}`);
}

const server = spawn(
  process.execPath,
  ["./node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"],
  { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] },
);

const consoleErrors = [];
const pageErrors = [];
let browser;
let exitCode = 0;

try {
  await waitForServer(BASE);
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });

  // ── 1. Streaming workbench: a scenario chip streams OpenUI Lang token-by-token ──
  await page.getByText("Goal Execution & Derive Workbench").first().waitFor({ timeout: 15000 });
  await page.locator(".badge", { hasText: "Parsed" }).waitFor();
  await page.locator(".scenario-chip", { hasText: "Derive Goal" }).click();
  await page.locator(".badge", { hasText: "Streaming..." }).waitFor({ timeout: 5000 });
  const tokenSamples = new Set();
  while (await page.locator(".badge", { hasText: "Streaming..." }).count()) {
    tokenSamples.add(await page.locator(".drawer-body .muted-sm, .muted-sm", { hasText: "tokens" }).first().innerText());
    await page.waitForTimeout(120);
  }
  check("stream: token counter advanced during streaming", tokenSamples.size >= 3, `${tokenSamples.size} distinct samples`);
  await page.locator(".badge", { hasText: "Parsed" }).waitFor();
  check("stream: 0 parse errors", (await page.getByText("0 parse errors").count()) > 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, "01-streaming-workbench.png") });

  // ── 2. Derive + rollup + backlinks recompute ──
  const tasksBefore = await page.getByText(/^Tasks: \d+$/).first().innerText();
  const backlinkHeader = page.getByRole("heading", { name: /Bidirectional Backlinks \(\d+\)/ }).first();
  const blBefore = (await backlinkHeader.count()) ? await backlinkHeader.innerText() : "";
  await page.getByRole("button", { name: "Derive Task" }).first().click();
  await page.waitForTimeout(400);
  const tasksAfter = await page.getByText(/^Tasks: \d+$/).first().innerText();
  const n = (s) => Number((s.match(/\d+/) || ["0"])[0]);
  check("rollup: Goal task count recomputed after Derive", n(tasksAfter) === n(tasksBefore) + 1, `${tasksBefore} -> ${tasksAfter}`);
  const blAfter = (await backlinkHeader.count()) ? await backlinkHeader.innerText() : "";
  check("backlinks: Goal inbound backlinks recomputed", n(blAfter) === n(blBefore) + 1, `${blBefore} -> ${blAfter}`);

  // ── 3. Single-step lifecycle on the board ──
  const completionBefore = await page.getByText(/^Completion: \d+%$/).first().innerText();
  const card = page.locator(".ou-entity-card", { hasText: "Record 60s Burn The Chat Demo Video" }).first();
  await card.getByRole("button", { name: /^Doing/ }).click();
  await page.waitForTimeout(250);
  const doingCol = page.locator(".ou-board-col", { has: page.locator(".ou-board-col-head", { hasText: "Doing" }) }).filter({ hasText: "Record 60s Burn The Chat Demo Video" });
  check("lifecycle: Todo -> Doing single step", (await doingCol.count()) > 0);
  const card2 = page.locator(".ou-entity-card", { hasText: "Record 60s Burn The Chat Demo Video" }).first();
  await card2.getByRole("button", { name: /^Done/ }).click();
  await page.waitForTimeout(250);
  const completionAfter = await page.getByText(/^Completion: \d+%$/).first().innerText();
  check("rollup: Goal percent_done recomputed after Doing -> Done", n(completionAfter) > n(completionBefore), `${completionBefore} -> ${completionAfter}`);
  await page.getByRole("heading", { name: "Task Lifecycle Board" }).first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, "02-lifecycle-rollups.png") });

  // ── 4. Illegal jump rejected by kernel guardrail ──
  await page.locator(".scenario-chip", { hasText: "Hackathon Sprint Cockpit" }).click();
  await page.locator(".badge", { hasText: "Parsed" }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
  const todoCol = page.locator(".ou-board-col", { has: page.locator(".ou-board-col-head", { hasText: /^(Todo|Backlog|Planned)/ }) }).first();
  await todoCol.locator(".ou-entity-card-title").first().click();
  await page.waitForTimeout(250);
  const illegal = page.locator(".ou-stage-btn.illegal").first();
  await illegal.scrollIntoViewIfNeeded();
  await illegal.click();
  const toast = page.locator(".toast-banner.toast-error");
  await toast.waitFor({ timeout: 3000 });
  const toastText = await toast.innerText();
  check("guardrail: illegal cross-stage jump rejected with valid targets", /illegal|not allowed|only|valid|allowed/i.test(toastText), toastText.replace(/\s+/g, " "));
  await page.screenshot({ path: path.join(SHOTS, "03-guardrail-backlinks.png") });

  // ── 5. SchemaProposalCard one-click apply ──
  const spacesBefore = n(await page.getByText(/^Spaces \(\d+\)$/i).first().innerText());
  await page.locator(".scenario-chip", { hasText: "Create Moving Prep Space" }).click();
  await page.locator(".badge", { hasText: "Parsed" }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
  const apply = page.getByRole("button", { name: "Apply Schema Change" }).first();
  await apply.click();
  await page.getByRole("button", { name: /Applied to Kernel/ }).first().waitFor({ timeout: 3000 });
  const spacesAfter = n(await page.getByText(/^Spaces \(\d+\)$/i).first().innerText());
  check("schema: one-click apply materializes new Space", spacesAfter === spacesBefore + 1, `${spacesBefore} -> ${spacesAfter}`);
  check("schema: Moving House Prep visible in sidebar", (await page.locator("aside, nav, .sidebar").getByText("Moving House Prep").count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, "04-schema-proposal-applied.png") });

  // ── 6. Dark mode ──
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.waitForTimeout(300);
  const theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  check("theme: dark mode toggled", theme === "dark", `data-theme=${theme}`);
  await page.locator(".scenario-chip", { hasText: "7-Day Due-Soon Radar" }).click();
  await page.locator(".badge", { hasText: "Parsed" }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, "05-dark-mode-radar.png") });
  await page.getByRole("button", { name: "Toggle color theme" }).click();

  check("console: 0 console.error", consoleErrors.length === 0, consoleErrors.join(" | "));
  check("console: 0 pageerror", pageErrors.length === 0, pageErrors.join(" | "));
} catch (err) {
  exitCode = 1;
  console.error(err.message);
  if (consoleErrors.length) console.error("console.error:", consoleErrors);
  if (pageErrors.length) console.error("pageerror:", pageErrors);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  const passed = results.filter((r) => r.ok).length;
  console.log(`\nE2E ${exitCode ? "FAILED" : "PASSED"}: ${passed}/${results.length} checks`);
  process.exit(exitCode);
}
