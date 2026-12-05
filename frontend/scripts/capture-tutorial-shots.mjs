/**
 * Automated Playwright screenshot capture for /how-to-use.
 * Usage (with backend on :8000 and frontend on :3000):
 *   npm run tutorial:shots
 */

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.TUTORIAL_BASE_URL || "http://localhost:3000";
const OUT_DIR = resolve(process.cwd(), "public", "tutorial");
const ADMIN_KEY = process.env.ADMIN_API_KEY || "transit-admin-dev-key";

mkdirSync(OUT_DIR, { recursive: true });

async function isReachable(url) {
  try {
    const res = await fetch(url);
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

async function ensureFrontendServer() {
  if (await isReachable(BASE_URL)) {
    return null;
  }
  console.log("Frontend not running on :3000 — starting temporary Next.js server...");
  const child = spawn("npx", ["next", "dev", "-p", "3000"], {
    cwd: process.cwd(),
    shell: true,
    stdio: "ignore",
  });
  for (let i = 0; i < 30; i++) {
    if (await isReachable(BASE_URL)) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  child.kill();
  throw new Error(`Timed out waiting for ${BASE_URL}`);
}

async function hideDevBadge(page) {
  await page.addStyleTag({
    content: `
      nextjs-portal, [data-nextjs-toast], #__next-build-watcher {
        display: none !important;
      }
    `,
  });
}

async function annotateAndShot(page, selector, stepNum, filename) {
  await hideDevBadge(page);
  await page.evaluate(
    ({ sel, num }) => {
      document.querySelectorAll(".tutorial-shot-overlay").forEach((el) => el.remove());
      const target = document.querySelector(sel);
      if (!target) return;
      target.scrollIntoView({ block: "center", behavior: "instant" });
      const rect = target.getBoundingClientRect();
      const box = document.createElement("div");
      box.className = "tutorial-shot-overlay";
      Object.assign(box.style, {
        position: "fixed",
        left: `${Math.max(4, rect.left - 6)}px`,
        top: `${Math.max(4, rect.top - 6)}px`,
        width: `${rect.width + 12}px`,
        height: `${rect.height + 12}px`,
        border: "3px solid #d64527",
        borderRadius: "14px",
        boxShadow: "0 0 0 4px rgba(214,69,39,0.22)",
        pointerEvents: "none",
        zIndex: "99999",
      });
      const badge = document.createElement("div");
      badge.textContent = String(num);
      Object.assign(badge.style, {
        position: "absolute",
        left: "-12px",
        top: "-12px",
        width: "28px",
        height: "28px",
        borderRadius: "9999px",
        background: "#d64527",
        color: "#ffffff",
        fontWeight: "800",
        fontSize: "14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 4px 10px rgba(0,0,0,0.35)",
      });
      box.appendChild(badge);
      document.body.appendChild(box);
    },
    { sel: selector, num: stepNum }
  );
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(OUT_DIR, filename) });
}

async function main() {
  const tempServer = await ensureFrontendServer();
  const browser = await chromium.launch({ headless: true });
  try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

  await context.addInitScript(() => {
    window.localStorage.setItem("transit_intro_seen", "1");
    window.localStorage.setItem("transit_tour_prompt_dismissed", "1");
    window.localStorage.setItem("transit_tour_passenger_done", "1");
    window.localStorage.setItem("transit_tour_operator_done", "1");
  });

  const page = await context.newPage();

  // 1. Find Route
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await annotateAndShot(page, '[data-tour="search-inputs"]', 1, "find-route.png");

  // 4. Save Favorites
  await annotateAndShot(page, '[data-tour="nearby-star"]', 4, "save-favorites.png");

  // 2. Understand Fare
  await page.goto(`${BASE_URL}/routes?from=1&to=10`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await annotateAndShot(page, '[data-tour="route-fare-card"]', 2, "understand-fare.png");

  // 3. Track Live
  await page.goto(`${BASE_URL}/live`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await annotateAndShot(page, "main", 3, "track-live.png");

  // 5. Buy Ticket
  await page.goto(`${BASE_URL}/pay?from=1&to=10&category=general&passengers=1`, {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(600);
  await annotateAndShot(page, "main", 5, "buy-ticket.png");

  // 6. Use Pass (generate demo order)
  const genBtn = page.locator("button", { hasText: /Generate UPI QR/i });
  if (await genBtn.count()) {
    await genBtn.first().click();
    await page.waitForTimeout(700);
  }
  await annotateAndShot(page, '[data-tour="pay-qr-panel"]', 6, "use-pass.png");

  // 7. Operator Guide (enter key via sessionStorage so key is never shown in screenshot)
  await page.evaluate((key) => {
    window.sessionStorage.setItem("transit_admin_key", key);
  }, ADMIN_KEY);
  await page.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await annotateAndShot(page, '[data-tour="admin-kpis"]', 7, "operator-guide.png");

  await browser.close();
  console.log("Saved tutorial screenshots to", OUT_DIR);
  } finally {
    await browser.close().catch(() => {});
    if (tempServer) tempServer.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
