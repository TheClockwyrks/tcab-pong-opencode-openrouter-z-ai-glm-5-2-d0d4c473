// Carom — Playwright verification & proof capture.
// Assumes `dist/` already built. Run: node --import tsx verify.ts  (or via npx tsx)
// Serves dist/ statically and drives the game, capturing proof artifacts.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdir, readFile, rename, readdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const PORT = 4317;
const BASE = `http://localhost:${PORT}`;
const DIST = "dist";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function startStaticServer(): Promise<ReturnType<typeof createServer>> {
  const mimes: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
  };
  const server = createServer(async (req, res) => {
    try {
      let url = decodeURIComponent((req.url || "/").split("?")[0]);
      if (url === "/") url = "/index.html";
      const filePath = normalize(join(DIST, url));
      if (!filePath.startsWith(DIST)) {
        res.writeHead(403);
        return res.end("forbidden");
      }
      const data = await readFile(filePath);
      res.writeHead(200, { "Content-Type": mimes[extname(filePath)] || "application/octet-stream" });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  });
  return new Promise((resolve) => {
    const s = server.listen(PORT, () => resolve(s));
  });
}

async function getState(page: import("playwright").Page): Promise<string> {
  return page.evaluate(() => {
    const g = (window as unknown as { __carom?: { currentState: string } }).__carom;
    return g ? g.currentState : "unknown";
  });
}

async function main() {
  await mkdir("proof", { recursive: true });
  const server = await startStaticServer();
  console.log(`serving dist on ${BASE}`);

  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir: "proof", size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();

  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));

  await page.goto(BASE, { waitUntil: "load" });
  await sleep(500);

  // --- Title screenshot (menu on load, all items visible) ---
  expect(await getState(page), "title state").toBe("title");
  await page.screenshot({ path: "proof/title.png" });
  console.log("captured proof/title.png");

  // --- Start a Solo match (SOLO is selected by default) ---
  await page.keyboard.press("Enter");
  await sleep(100);
  // Countdown ~1s. Wait for it to pass and rally to start.
  await sleep(1300);
  if ((await getState(page)) !== "match") await sleep(800);

  // Drive a rally with up/down movement, recording a clip simultaneously.
  for (let i = 0; i < 10; i++) {
    await page.keyboard.down("KeyS");
    await sleep(250);
    await page.keyboard.up("KeyS");
    await page.keyboard.down("KeyW");
    await sleep(250);
    await page.keyboard.up("KeyW");
  }

  // --- Gameplay screenshot mid-rally (must have trail, both paddles, obstacles, HUD) ---
  expect(await getState(page), "in match for gameplay").toBe("match");
  await page.screenshot({ path: "proof/gameplay.png" });
  console.log("captured proof/gameplay.png");

  // Continue a little more so the clip has a solid rally.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.down("KeyW");
    await sleep(220);
    await page.keyboard.up("KeyW");
    await page.keyboard.down("KeyS");
    await sleep(220);
    await page.keyboard.up("KeyS");
  }

  // --- Drive to game-over: concede points to the AI by parking the paddle ---
  // Hold paddle against the wall so the ball escapes on our side; repeat.
  const deadline = Date.now() + 180000;
  let guard = 0;
  while (Date.now() < deadline && guard < 1000) {
    guard++;
    const st = await getState(page);
    if (st === "matchover") break;
    if (st === "countdown") {
      await sleep(350);
      continue;
    }
    if (st === "paused") {
      await page.keyboard.press("Enter");
      continue;
    }
    // Hold a direction to keep paddle off the ball's line.
    await page.keyboard.down("KeyW");
    await sleep(700);
    await page.keyboard.up("KeyW");
    await sleep(700);
  }

  // --- Game-over screenshot ---
  expect(await getState(page), "matchover reached").toBe("matchover");
  await page.screenshot({ path: "proof/game-over.png" });
  console.log("captured proof/game-over.png");

  await context.close();
  await browser.close();
  server.close();

  // Rename recorded webm clip to rally.webm.
  const files = await readdir("proof");
  const webm = files.find((f) => f.endsWith(".webm"));
  if (webm) {
    await rename(join("proof", webm), join("proof", "rally.webm"));
    console.log("renamed clip -> proof/rally.webm");
  } else {
    console.warn("no .webm clip produced");
  }

  if (errors.length) {
    console.error("Console/uncaught errors detected:");
    for (const e of errors) console.error("  " + e);
    process.exitCode = 1;
  } else {
    console.log("OK: no console errors or uncaught exceptions.");
  }
}

function expect<T>(actual: T, label: string): { toBe(expected: T): void } {
  return {
    toBe(expected: T) {
      if (actual !== expected) {
        throw new Error(`expected ${label} to be ${String(expected)} but got ${String(actual)}`);
      }
    },
  };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
