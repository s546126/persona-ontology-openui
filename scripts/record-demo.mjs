#!/usr/bin/env node
// Records a ~50s 1080p demo of the production build via CDP screencast + ffmpeg.
// Usage: npm run build && node scripts/record-demo.mjs <out.mp4>
// Env: CHROME_PATH (default /usr/bin/chromium), FFMPEG (default /usr/bin/ffmpeg), FRAMES_DIR (default OS tmp)
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const OUT = path.resolve(process.argv[2] || "demo.mp4");
const PORT = Number(process.env.E2E_PORT || 4318);
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || "/usr/bin/chromium";
const FFMPEG = process.env.FFMPEG || "/usr/bin/ffmpeg";
const FRAMES = fs.mkdtempSync(path.join(process.env.FRAMES_DIR || os.tmpdir(), "openontology-frames-"));
const W = 1920;
const H = 1080;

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

const errors = [];
let browser;
let code = 0;
try {
  await waitForServer(BASE);
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".badge", { hasText: "Parsed" }).waitFor({ timeout: 15000 });

  // Recording-only overlays: fake cursor, caption bar, title cards (not part of the app).
  await page.addStyleTag({
    content: `
#rec-cursor{position:fixed;z-index:99999;width:22px;height:22px;border-radius:50%;background:rgba(37,99,235,.35);
  border:2px solid #2563eb;pointer-events:none;transform:translate(-50%,-50%);transition:left .55s ease,top .55s ease;left:960px;top:540px}
#rec-cursor.press{background:rgba(37,99,235,.75);transform:translate(-50%,-50%) scale(.8)}
#rec-caption{position:fixed;z-index:99998;left:50%;bottom:28px;transform:translateX(-50%);max-width:1300px;
  background:rgba(15,23,42,.92);color:#fff;font:600 24px/1.35 Inter,system-ui,sans-serif;padding:14px 26px;border-radius:14px;
  box-shadow:0 10px 30px rgba(0,0,0,.3);pointer-events:none;text-align:center;transition:opacity .3s}
#rec-card{position:fixed;inset:0;z-index:99997;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;font-family:Inter,system-ui,sans-serif;transition:opacity .5s}
#rec-card h1{font-size:76px;margin:0 0 18px;font-weight:800;letter-spacing:-1px}
#rec-card p{font-size:32px;margin:6px 0;opacity:.9}
#rec-card code{font-size:28px;background:rgba(255,255,255,.12);padding:6px 16px;border-radius:10px;margin-top:22px}`,
  });
  await page.evaluate(() => {
    const c = document.createElement("div");
    c.id = "rec-cursor";
    document.body.appendChild(c);
    const cap = document.createElement("div");
    cap.id = "rec-caption";
    cap.style.opacity = "0";
    document.body.appendChild(cap);
  });

  const card = async (title, lines, code, ms) => {
    await page.evaluate(
      ({ title, lines, code }) => {
        const el = document.createElement("div");
        el.id = "rec-card";
        el.innerHTML = `<h1>${title}</h1>${lines.map((l) => `<p>${l}</p>`).join("")}${code ? `<code>${code}</code>` : ""}`;
        document.body.appendChild(el);
      },
      { title, lines, code },
    );
    await page.waitForTimeout(ms);
  };
  const dropCard = async () => {
    await page.evaluate(() => {
      const el = document.getElementById("rec-card");
      if (el) {
        el.style.opacity = "0";
        setTimeout(() => el.remove(), 550);
      }
    });
    await page.waitForTimeout(600);
  };
  const caption = (text) =>
    page.evaluate((t) => {
      const el = document.getElementById("rec-caption");
      el.textContent = t;
      el.style.opacity = t ? "1" : "0";
    }, text);
  const tap = async (locator, pause = 700) => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    await page.evaluate(
      ({ x, y }) => {
        const c = document.getElementById("rec-cursor");
        c.style.left = `${x}px`;
        c.style.top = `${y}px`;
      },
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    await page.waitForTimeout(650);
    await page.evaluate(() => document.getElementById("rec-cursor").classList.add("press"));
    await locator.click();
    await page.waitForTimeout(160);
    await page.evaluate(() => document.getElementById("rec-cursor").classList.remove("press"));
    await page.waitForTimeout(pause);
  };
  const waitParsed = async () => {
    await page.locator(".badge", { hasText: "Streaming..." }).waitFor({ timeout: 5000 }).catch(() => {});
    await page.locator(".badge", { hasText: "Parsed" }).waitFor({ timeout: 20000 });
  };
  const scrollMain = (y) =>
    page.evaluate((y) => document.querySelector(".openui-canvas")?.scrollTo({ top: y, behavior: "smooth" }), y);

  await card("OpenOntology", ["Persona Spaces for OpenUI", "A typed ontology kernel under streaming OpenUI Lang 1.0 workbenches"], "", 10);

  // ── Start screencast ──
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const file = path.join(FRAMES, `f${String(frames.length).padStart(5, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  const t0 = Date.now();

  await page.waitForTimeout(2800);
  await dropCard();

  // 1. Streaming workbench
  await caption("Every AI answer streams a real OpenUI Lang 1.0 workbench — token by token");
  await tap(page.locator(".scenario-chip", { hasText: "Derive Goal" }), 200);
  await waitParsed();
  await page.waitForTimeout(1800);

  // 2. Derive + rollups + backlinks
  await caption("Derive a Task from a Goal: provenance kept, rollups recompute instantly");
  await tap(page.getByRole("button", { name: "Derive Task" }).first(), 2200);

  // 3. Single-step lifecycle
  await caption("Single-step lifecycle: Todo → Doing → Done updates Goal completion live");
  await scrollMain(560);
  await page.waitForTimeout(900);
  const rec = () => page.locator(".ou-entity-card", { hasText: "Record 60s Burn The Chat Demo Video" }).first();
  await tap(rec().getByRole("button", { name: /^Doing/ }), 1000);
  await tap(rec().getByRole("button", { name: /^Done/ }), 900);
  await scrollMain(0);
  await page.waitForTimeout(1800);

  // 4. Guardrail
  await caption("Kernel guardrail: illegal cross-stage jumps are rejected with valid next states");
  await tap(page.locator(".scenario-chip", { hasText: "Hackathon Sprint Cockpit" }), 200);
  await waitParsed();
  await page.waitForTimeout(800);
  const backlog = page.locator(".ou-board-col", { has: page.locator(".ou-board-col-head", { hasText: "Backlog" }) }).first();
  await tap(backlog.locator(".ou-entity-card-title").first(), 600);
  await tap(page.locator(".ou-stage-btn.illegal").first(), 2600);

  // 5. Schema proposal via typed prompt
  await caption("Ask for new structure — the AI streams a SchemaProposalCard diff");
  await scrollMain(0);
  const input = page.getByLabel("Ontology workbench prompt");
  await tap(input, 100);
  await input.pressSequentially("Create a Moving House Prep space with rooms, boxes, tasks, and packing rollups", { delay: 22 });
  await tap(page.getByRole("button", { name: /Stream UI/ }), 200);
  await waitParsed();
  await page.waitForTimeout(1600);
  await caption("One click applies the schema: a new typed Space with rollups appears");
  await tap(page.getByRole("button", { name: "Apply Schema Change" }).first(), 2600);

  // 6. Radar + dark mode
  await caption("7-Day Due-Soon Radar across every Space — in light or dark");
  await tap(page.locator(".scenario-chip", { hasText: "7-Day Due-Soon Radar" }), 200);
  await waitParsed();
  await page.waitForTimeout(1200);
  await tap(page.getByRole("button", { name: "Toggle color theme" }), 2600);
  await caption("");

  await card(
    "OpenOntology",
    ["Typed ontology underneath. Streaming OpenUI Lang 1.0 on top.", "MIT · zero-key demo mode · npm install && npm run dev"],
    "github.com/s546126/persona-ontology-openui",
    3800,
  );
  const tStop = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  console.log(`captured ${frames.length} frames over ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  // ── Build concat list with real per-frame durations → constant 30fps ──
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const dur = i + 1 < frames.length ? Math.max(frames[i + 1].t - frames[i].t, 1 / 60) : Math.max(tStop - frames[i].t, 0.5);
    lines.push(`file '${frames[i].file}'`, `duration ${dur.toFixed(4)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file}'`);
  const list = path.join(FRAMES, "list.txt");
  fs.writeFileSync(list, lines.join("\n"));
  execFileSync(
    FFMPEG,
    [
      "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list,
      "-vf", `scale=${W}:${H}:flags=lanczos:in_range=pc:out_range=tv,fps=30,format=yuv420p`,
      "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-profile:v", "high", "-pix_fmt", "yuv420p",
      "-movflags", "+faststart", "-an", OUT,
    ],
    { stdio: "inherit" },
  );
  console.log(`wrote ${OUT}`);
  if (errors.length) {
    console.error("browser errors:", errors);
    code = 1;
  }
} catch (err) {
  console.error(err);
  code = 1;
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  fs.rmSync(FRAMES, { recursive: true, force: true });
  process.exit(code);
}
