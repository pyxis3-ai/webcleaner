import { expect, test } from "bun:test";
import { fixture, open } from "./harness.js";

const GEN = "https://generic.example/";
const sections = (panel) => panel.locator("details[data-s]").evaluateAll((els) => els.map((e) => e.getAttribute("data-s")));

test("opens from the menu with the sections for this site, closes on Escape", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  expect(await sections(panel)).toEqual(["sb", "focus", "adult", "sb-adv", "vm", "vm-adv", "io"]);
  expect(await panel.locator("h1").textContent()).toContain("Web Cleaner");
  await p.keyboard.press("Escape");
  expect(await p.has("#wc-panel")).toBe(false);
  await p.done();
  const q = await open({ url: "https://www.facebook.com/?sk=h_chr", html: fixture("fb-desktop.html") });
  expect(await sections(await q.panel())).toContain("facebook");
  await q.done();
});

test("switches, numbers and lists persist, with bounds and host validation at the boundary", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html"), store: { wc7_viewMode: { mobileWidth: 50, spoofUA: "yes", bogus: 1 } } });
  const panel = await p.panel();
  expect(await panel.locator('input[data-num="viewMode.mobileWidth"]').inputValue()).toBe("240");
  expect(await panel.locator('input[data-sw="viewMode.spoofUA"]').isChecked()).toBe(true);
  await panel.locator('label:has(input[data-sw="viewMode.showButton"])').click();
  expect(await p.get("wc7_viewMode")).toMatchObject({ showButton: false, mobileWidth: 240, spoofUA: true });
  expect((await p.get("wc7_viewMode")).bogus).toBeUndefined();
  await panel.locator('input[data-num="viewMode.mobileWidth"]').fill("9999");
  await panel.locator('input[data-num="viewMode.mobileWidth"]').press("Tab");
  expect((await p.get("wc7_viewMode")).mobileWidth).toBe(1080);
  await panel.locator('[data-ai="siteBlocker.custom"]').fill("HTTPS://WWW.Foo.Example/path?q");
  await panel.locator('[data-ab="siteBlocker.custom"]').click();
  expect((await p.get("wc7_siteBlocker")).custom).toEqual(["foo.example"]);
  await panel.locator('[data-ai="siteBlocker.custom"]').fill("not a host");
  await panel.locator('[data-ab="siteBlocker.custom"]').click();
  expect((await p.get("wc7_siteBlocker")).custom).toEqual(["foo.example"]);
  await panel.locator('[data-dl="siteBlocker.custom"]').click();
  expect((await p.get("wc7_siteBlocker")).custom).toEqual([]);
  expect(await p.has("#wc-panel")).toBe(true);
  await p.done();
});

test("hotkeys are rebound by capture", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator('[data-hk="siteBlocker"]').click();
  await p.keyboard.press("Alt+Shift+K");
  expect((await p.get("wc7_siteBlocker")).toggleHotkey).toEqual({ ctrl: false, alt: true, shift: true, key: "k" });
  await p.done();
});

test("import replaces settings and reset restores defaults", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator("[data-import]").fill(JSON.stringify({ viewMode: { longPressMs: 700 }, junk: 1 }));
  await panel.locator("[data-importbtn]").click();
  await p.waitForFunction(() => window.__gm.get("wc7_viewMode")?.longPressMs === 700);
  p.on("dialog", (d) => d.accept());
  await (await p.panel()).locator("[data-reset]").click();
  await p.waitForFunction(() => window.__gm.get("wc7_viewMode")?.longPressMs === 500);
  await p.done();
});

test("renders under an enforced Trusted Types policy", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html"), headers: { "content-security-policy": "require-trusted-types-for 'script'; trusted-types sitepolicy" } });
  const panel = await p.panel();
  expect(await panel.locator('.cd[role="dialog"] h1').textContent()).toContain("Web Cleaner");
  await p.done();
});

test("button cluster shows the panel button and remembers a dragged position", async () => {
  const p = await open({ url: "https://www.reddit.com/", html: fixture("generic.html") });
  await p.waitForSelector("#wc-cl");
  const box = await p.locator("#wc-cl").boundingBox();
  await p.mouse.move(box.x + 16, box.y + 16);
  await p.mouse.down();
  await p.mouse.move(box.x - 200, box.y - 200, { steps: 60 });
  await p.mouse.up();
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("wc7_clpos")));
  expect(saved.l).toBeLessThan(box.x);
  expect(await p.has("#wc-panel")).toBe(false);
  await p.done();
});

const macKey = (p, key, code) =>
  p.evaluate(([key, code]) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key, code, altKey: true, shiftKey: true, bubbles: true, composed: true })), [key, code]);

test("shortcuts work on a Mac, where Option turns the letter into a symbol", async () => {
  const p = await open({ url: "https://www.linkedin.com/feed/", html: fixture("li.html") });
  await macKey(p, "Ò", "KeyL");
  expect((await p.get("wc7_linkedin")).enabled).toBe(false);
  const panel = await p.panel();
  await panel.locator('[data-hk="linkedin"]').click();
  await macKey(p, "´", "KeyE");
  expect((await p.get("wc7_linkedin")).toggleHotkey.key).toBe("e");
  await p.done();
});

test("shortcuts stay quiet while typing in the panel and while a new one is being captured", async () => {
  const p = await open({ url: "https://www.linkedin.com/feed/", html: fixture("li.html") });
  const panel = await p.panel();
  await panel.locator('[data-ai="siteBlocker.custom"]').focus();
  await p.keyboard.press("Alt+Shift+L");
  expect(await p.get("wc7_linkedin")).toBeNull();
  await panel.locator('[data-hk="linkedin"]').click();
  await p.keyboard.press("Alt+Shift+L");
  expect((await p.get("wc7_linkedin")).enabled).toBe(true);
  await p.done();
});

test("changing another setting cancels a pending shortcut capture", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator('[data-hk="siteBlocker"]').click();
  await panel.locator('label:has(input[data-sw="viewMode.showButton"])').click();
  await p.keyboard.press("Alt+Shift+K");
  expect((await p.get("wc7_siteBlocker"))?.toggleHotkey.key ?? "b").toBe("b");
  await p.done();
});

test("junk phrases need letters", async () => {
  const p = await open({ url: "https://www.facebook.com/?sk=h_chr", html: fixture("fb-desktop.html") });
  const panel = await p.panel();
  await panel.locator('[data-ai="facebook.extraJunkPhrases"]').fill("100%");
  await panel.locator('[data-ab="facebook.extraJunkPhrases"]').click();
  expect((await p.get("wc7_facebook"))?.extraJunkPhrases ?? []).toEqual([]);
  await p.done();
});

test("schedule days are switched in the panel", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator('[data-day="6"]').click();
  await panel.locator('[data-day="1"]').click();
  expect((await p.get("wc7_siteBlocker")).schedule.days).toEqual([2, 3, 4, 5, 6]);
  await p.done();
});

test("reset also clears this site's view mode, the snooze and the button position", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html"), local: { wc7_vm: "mobile", wc7_clpos: '{"l":5,"t":5}' }, store: { wc7_snz: Date.now() + 600000 } });
  p.on("dialog", (d) => d.accept());
  await (await p.panel()).locator("[data-reset]").click();
  await p.settled();
  expect(await p.evaluate(() => [localStorage.getItem("wc7_vm"), localStorage.getItem("wc7_clpos"), window.__gm.get("wc7_snz")])).toEqual([null, null, 0]);
  await p.done();
});

test("the buttons stay on screen when the window shrinks, whole, and return when it grows", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html"), local: { wc7_clpos: '{"l":1200,"t":700}' } });
  const bottom = () => p.evaluate(() => Math.round(document.getElementById("wc-cl").getBoundingClientRect().bottom - innerHeight));
  expect(await bottom()).toBeLessThanOrEqual(0);
  await p.setViewportSize({ width: 400, height: 300 });
  await p.waitForTimeout(200);
  const b = await p.locator("#wc-cl").boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(400);
  expect(b.y + b.height).toBeLessThanOrEqual(300);
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.waitForTimeout(200);
  expect((await p.locator("#wc-cl").boundingBox()).x).toBe(1200);
  await p.done();
});

test("a shortcut already in use is refused", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator('[data-hk="siteBlocker"]').click();
  await p.keyboard.press("Alt+Shift+V");
  expect(await panel.locator('[data-hk="siteBlocker"]').textContent()).toBe("Already used");
  expect((await p.get("wc7_siteBlocker"))?.toggleHotkey.key ?? "b").toBe("b");
  await p.done();
});

test("typing in the panel never reaches the page's own shortcuts", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  await p.evaluate(() => {
    window.heard = [];
    for (const t of ["keydown", "keypress", "keyup"]) document.addEventListener(t, (e) => window.heard.push(t + e.key));
  });
  const panel = await p.panel();
  await p.keyboard.press("k");
  await panel.locator('[data-ai="siteBlocker.custom"]').focus();
  await p.keyboard.type("fm");
  expect(await panel.locator('[data-ai="siteBlocker.custom"]').inputValue()).toBe("fm");
  expect(await p.evaluate(() => window.heard)).toEqual([]);
  await p.done();
});

test("changing a setting keeps the scroll position and the focused control", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  const at = () => panel.locator(".cd").evaluate((e) => e.scrollTop);
  await panel.locator('[data-sw="viewMode.showButton"]').focus();
  const before = await at();
  expect(before).toBeGreaterThan(100);
  await p.keyboard.press("Space");
  expect((await p.get("wc7_viewMode")).showButton).toBe(false);
  expect(await at()).toBe(before);
  await p.keyboard.press("Space");
  expect((await p.get("wc7_viewMode")).showButton).toBe(true);
  await panel.locator('[data-ai="siteBlocker.custom"]').focus();
  for (const host of ["one.example", "two.example"]) {
    await p.keyboard.type(host);
    await p.keyboard.press("Enter");
  }
  expect((await p.get("wc7_siteBlocker")).custom).toEqual(["one.example", "two.example"]);
  await p.done();
});

test("a schedule time can be typed in full, and is saved when the box is left", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator('[data-time="siteBlocker.from"]').focus();
  await p.keyboard.type("1045AM");
  await panel.locator('[data-time="siteBlocker.to"]').focus();
  expect((await p.get("wc7_siteBlocker")).schedule.from).toBe("10:45");
  expect(await panel.locator(".r", { hasText: "Schedule" }).textContent()).toContain("10:45–18:00");
  await p.done();
});

test("the click that leaves an edited number also works", async () => {
  const p = await open({ url: GEN, html: fixture("generic.html") });
  const panel = await p.panel();
  await panel.locator('[data-num="viewMode.mobileHeight"]').fill("800");
  await panel.locator('label:has([data-sw="viewMode.showButton"])').click();
  expect(await p.get("wc7_viewMode")).toMatchObject({ mobileHeight: 800, showButton: false });
  await p.done();
});

test("every control in the panel has a spoken name", async () => {
  const p = await open({ url: "https://www.facebook.com/?sk=h_chr", html: fixture("fb-desktop.html") });
  const panel = await p.panel();
  expect(await panel.getByRole("checkbox", { name: "Adult", exact: true }).count()).toBe(1);
  expect(await panel.locator("input,textarea").evaluateAll((els) => els.filter((e) => !e.getAttribute("aria-label") && !e.closest("label")?.textContent.trim()).length)).toBe(0);
  await p.done();
});
