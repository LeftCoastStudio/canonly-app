import { chromium } from "playwright-core";
(async () => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto("http://localhost:3000/login");
  await p.fill('input[name="email"]', "legal@veralta.demo");
  await p.fill('input[name="password"]', "canonly-demo");
  await p.click('button[type="submit"]');
  await p.waitForURL("http://localhost:3000/");
  await p.goto("http://localhost:3000/claims/v-efficacy");
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/home/claude/work/shots/09-approval-matrix.png" });
  await b.close();
  console.log("done");
})();
