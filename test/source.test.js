import { expect, test } from "bun:test";
import { SRC } from "./harness.js";

test("header version and VERSION constant agree", () => {
  expect(SRC.match(/const VERSION = "([^"]+)"/)[1]).toBe(SRC.match(/\/\/ @version\s+(\S+)/)[1]);
});
test("page hooks can reach the page under sandboxing managers", () => {
  expect(SRC).toMatch(/\/\/ @grant\s+unsafeWindow/);
});
test("no console output or debugger statements", () => {
  expect(SRC).not.toMatch(/\bconsole\.|\bdebugger\b/);
});
test("no literal invisible characters, BOM or CRLF", () => {
  expect(SRC).not.toMatch(/[\u200b-\u200f\u202a-\u202e\ufeff\u00ad\u2060\u034f\r]/);
});
test("the manager loads the script only on the listed sites", () => {
  const listed = ["FOCUS", "ADULT"].flatMap((n) => SRC.match(new RegExp(`const ${n} =\\s*"([^"]+)"`))[1].split(" "));
  expect([...SRC.matchAll(/\/\/ @match\s+(\S+)/g)].map((m) => m[1]).sort()).toEqual(listed.map((d) => `*://*.${d}/*`).sort());
  const include = new RegExp(SRC.match(/\/\/ @include\s+\/(.+)\//)[1]);
  const words = SRC.match(/const ADULT_RE = \/\((.+)\)\/i/)[1];
  expect(include.source).toContain(`(${words})`);
  for (const w of words.split("|")) expect(include.test(`https://www.my${w}site.example/`)).toBe(true);
  for (const u of ["https://example.com/", "https://example.com/?q=porn", "https://example.com/nsfw/page", "https://example.com#hentai"]) expect(include.test(u)).toBe(false);
});
