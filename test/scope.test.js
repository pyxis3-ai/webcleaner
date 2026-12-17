import { expect, test } from "bun:test";
import { open } from "./harness.js";

const GEN = "https://generic.example/";
const buttons = (p) => p.has("#wc-cl");
const pressViewHotkey = async (p) => {
  await p.keyboard.press("Alt+Shift+V");
  await p.settled(400);
  return p.evaluate(() => localStorage.getItem("wc7_vm"));
};

test("a site in no list gets no buttons or hotkeys, only the manager menu", async () => {
  const p = await open({ url: GEN });
  expect(await buttons(p)).toBe(false);
  expect(await pressViewHotkey(p)).toBeNull();
  await p.keyboard.press("Alt+Shift+B");
  expect(await p.get("wc7_siteBlocker")).toBeNull();
  await p.panel();
  await p.done();
});

test("sites in the focus, adult and custom lists are in scope even when not blocked", async () => {
  const off = { wc7_siteBlocker: { enabled: false, custom: ["listed.example"] } };
  for (const url of ["https://old.reddit.com/", "https://www.pornhub.com/", "https://hentai.example/", "https://sub.listed.example/"]) {
    const p = await open({ url, store: off });
    expect(await buttons(p)).toBe(true);
    expect(await pressViewHotkey(p)).toBe("desktop");
    await p.done();
  }
});

test("choosing a view mode from the menu puts a site in scope and Auto takes it out", async () => {
  const p = await open({ url: GEN });
  await p.menu("📱 Mobile");
  await p.settled();
  expect(await buttons(p)).toBe(true);
  await p.menu("↺ Auto");
  await p.settled();
  expect(await buttons(p)).toBe(false);
  await p.done();
});

test("without a manager menu the buttons stay on every site", async () => {
  const p = await open({ url: GEN, gm: false });
  expect(await buttons(p)).toBe(true);
  await p.done();
});
