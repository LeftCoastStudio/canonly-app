// Records the investor demo: the full Canonly loop, real product, real clicks.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = "http://localhost:3000";
const OUT = "/home/claude/work/demo-video";

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", slowMo: 250 });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: OUT, size: { width: 1440, height: 900 } },
  });
  const page = await ctx.newPage();
  const beat = (ms = 1800) => page.waitForTimeout(ms);

  async function login(email: string) {
    await page.goto(`${BASE}/login`);
    await beat(1500);
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', "canonly-demo");
    await beat(600);
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE}/`);
  }

  // Scene 1 — login as marketing
  await login("marketing@meridian.demo");
  await beat(2200); // dashboard

  // Scene 2 — claim library
  await page.goto(`${BASE}/claims`);
  await beat(3000);

  // Scene 3 — compose with AI; pairing auto-included
  await page.goto(`${BASE}/blocks/new`);
  await beat(1200);
  await page.fill('input[placeholder*="How much"]', "How much does Meridian charge in advisory fees?");
  await beat(800);
  await page.click("text=✦ Draft with AI");
  await page.waitForSelector("text=AI draft", { timeout: 10000 });
  await beat(2800);
  await page.click("text=Submit block");
  await page.waitForURL(/\/blocks\/[a-f0-9-]+/);
  await beat(2600); // auto-approved detail w/ audit trail

  // Scene 4 — novel language routes to legal
  await page.goto(`${BASE}/blocks/new`);
  await page.fill('input[placeholder*="How much"]', "Why do families choose Meridian?");
  await page.selectOption("#claimPick", "c-fiduciary");
  await page.click("text=+ Claim");
  await page.click("text=+ Connective text");
  await page.fill("textarea", "Families stay because the fee never surprises them.");
  await beat(2000);
  await page.click("text=Submit block");
  await page.waitForURL(/\/blocks\/[a-f0-9-]+/);
  await beat(2200); // in_review

  // Scene 5 — legal approves the exception
  await login("legal@meridian.demo");
  await page.goto(`${BASE}/review`);
  await beat(2400);
  const approveButtons = page.locator("form[action*='/api/blocks/'] button");
  await approveButtons.first().click();
  await beat(2000);

  // Scene 6 — marketing publishes a page
  await login("marketing@meridian.demo");
  await page.goto(`${BASE}/pages`);
  await beat(1200);
  await page.fill('input[name="title"]', "Meridian advisory fees, answered");
  await page.selectOption('select[name="block_ids"]', [
    { label: "How much does Meridian charge in advisory fees?" },
    { label: "Why do families choose Meridian?" },
  ]);
  await beat(800);
  await page.click("text=Create page (draft)");
  await page.waitForURL(`${BASE}/pages`);
  await beat(1200);
  await page.click("text=Publish");
  await page.waitForURL(`${BASE}/pages`);
  await beat(1800);

  // Scene 7 — the public answer page (what engines crawl)
  const href = await page.getAttribute('a[href^="/a/meridian/"]', "href");
  await page.goto(`${BASE}${href}`);
  await beat(3200);
  await page.mouse.wheel(0, 500);
  await beat(1800);

  // Scene 8 — citation sampling
  await page.goto(`${BASE}/citations`);
  await beat(1500);
  await page.click("text=Run sampler");
  await page.waitForURL(/ran=/);
  await beat(3200);

  // Scene 9 — dashboard with both meters live
  await page.goto(`${BASE}/`);
  await beat(3500);

  await ctx.close(); // flushes video
  await browser.close();
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith(".webm"));
  console.log("video:", files.join(", "));
})().catch((e) => { console.error("DEMO FAILED:", e.message); process.exit(1); });
