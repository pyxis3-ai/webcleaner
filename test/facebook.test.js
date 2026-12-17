import { expect, test } from "bun:test";
import { fixture, open } from "./harness.js";

const FEED_URL = "https://www.facebook.com/?sk=h_chr";
const TALL = { viewport: { width: 1280, height: 2000 } };
const MOBILE = { viewport: { width: 412, height: 2000 }, ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36" };

test("desktop feed: labelled stories hidden, organic kept, chrome hidden, feed widened, links cleaned", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL });
  await p.waitForFunction(() => document.querySelectorAll("[data-fcf]").length >= 6);
  await p.waitForTimeout(1500);
  const hidden = await p.evaluate(() => [...document.querySelectorAll("[data-fcf]")].map((e) => e.id).sort());
  expect(hidden).toEqual(["s-adtoken", "s-follow", "s-obf", "s-reels", "s-sponsored", "s-svglabel"]);
  expect(await p.display("#s-tnlink")).toBe("block");
  expect(await p.display("#s-sponsored")).toBe("none");
  expect(await p.display("#s-organic")).toBe("block");
  expect(await p.display("#s-control")).toBe("block");
  expect(await p.display("#s-stories")).toBe("block");
  for (const sel of ['[role="banner"]', '[role="navigation"][aria-label="Shortcuts"]', '[role="complementary"]', '[role="region"]']) expect(await p.display(sel)).toBe("none");
  expect(await p.evaluate(() => document.querySelector(".feed").getBoundingClientRect().width)).toBe(1100);
  expect(await p.evaluate(() => document.getElementById("l-track").href)).toBe("https://example.com/page?id=5");
  expect(await p.evaluate(() => document.getElementById("l-shim").href)).toBe("https://example.org/a?q=1");
  await p.done();
});

test("desktop feed: rotated markup is reported and rescued by rendered text", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL });
  await p.waitForFunction(() => document.querySelectorAll("[data-fcf]").length >= 6);
  const panel = await p.panel();
  expect(await panel.locator(".cu").first().textContent()).toContain("1 sponsored label still visible");
  await p.keyboard.press("Escape");
  await p.tagged("#s-rot[data-fcf]", 4000);
  expect(await p.display("#s-organic")).toBe("block");
  await p.done();
});

test("desktop: forceMostRecent redirects once to the chronological feed", async () => {
  const p = await open({ url: "https://www.facebook.com/", html: fixture("fb-desktop.html"), ...TALL });
  await p.waitForURL("https://www.facebook.com/?sk=h_chr");
  await p.done();
});

test("desktop: Hide feed removes the column only, and only on the feed route", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL, store: { wc7_facebook: { hideFeed: true } } });
  await p.tagged(".feed[data-fcf-gone]");
  expect(await p.display(".feed")).toBe("none");
  expect(await p.has("[data-fcf]")).toBe(false);
  await p.done();
  const q = await open({ url: "https://www.facebook.com/groups/feed/", html: fixture("fb-desktop.html"), ...TALL, store: { wc7_facebook: { hideFeed: true } } });
  await q.waitForFunction(() => document.querySelectorAll("[data-fcf]").length >= 6);
  expect(await q.has(".feed[data-fcf-gone]")).toBe(false);
  await q.done();
});

test("desktop: module button and hotkey switch the stylesheet off and on, persisting the setting", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL });
  await p.tagged("#s-sponsored[data-fcf]");
  await p.click("#fcf-btn");
  expect(await p.display("#s-sponsored")).toBe("block");
  expect((await p.get("wc7_facebook")).enabled).toBe(false);
  await p.keyboard.press("Alt+Shift+F");
  expect(await p.display("#s-sponsored")).toBe("none");
  expect((await p.get("wc7_facebook")).enabled).toBe(true);
  await p.done();
});

test("tile grid: the tightest labelled tile is hidden, rows and hidden-text honeypots are not", async () => {
  const p = await open({ url: "https://www.facebook.com/marketplace/", html: fixture("fb-grid.html"), ...TALL });
  await p.tagged("#t2[data-fcf]");
  await p.waitForTimeout(1500);
  const hidden = await p.evaluate(() => [...document.querySelectorAll("[data-fcf]")].map((e) => e.id).sort());
  expect(hidden).toEqual(["t2", "t5", "tad"]);
  await p.done();
});

const shut = (p, id) => p.evaluate((i) => document.getElementById(i).closest(".displayed").getBoundingClientRect().height === 0, id);
const waitShut = (p, id) => p.waitForFunction((i) => document.getElementById(i).closest(".displayed").getBoundingClientRect().height === 0, id);

test("mobile feed: junk slots take no space but stay in place, loading placeholders and organic posts are kept, chrome and trays go", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE });
  const order = () => p.evaluate(() => [...document.querySelectorAll(".displayed")].map((e) => e.id || e.firstElementChild.id));
  const before = await order();
  await waitShut(p, "s-sponsored");
  await p.waitForTimeout(1500);
  expect(await order()).toEqual(before);
  for (const id of ["s-sponsored", "s-adlabel", "s-follow", "s-addfriend"]) expect(await shut(p, id)).toBe(true);
  expect(await p.evaluate(() => document.getElementById("s-sponsored").closest(".displayed").style.height)).toBe("0px");
  for (const id of ["s-organic", "s-control", "s-stories", "empty"]) expect(await shut(p, id)).toBe(false);
  for (const sel of ['[role="tablist"]', "#composer", "#tray"]) expect(await p.display(sel)).toBe("none");
  await p.done();
});

test("mobile feed: Hide feed tags every slot and removes nothing", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE, store: { wc7_facebook: { hideFeed: true } } });
  await p.tagged(".displayed[data-fcf-gone]");
  await p.waitForTimeout(1500);
  expect(await p.evaluate(() => document.querySelectorAll(".displayed").length)).toBe(8);
  expect(await p.evaluate(() => document.querySelectorAll(".displayed[data-fcf-gone]").length)).toBe(8);
  expect(await p.display(".displayed")).toBe("none");
  expect(await p.display('[role="tablist"]')).toBe("none");
  await p.done();
});

test("mobile feed: a disabled module removes nothing", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE, store: { wc7_facebook: { enabled: false } } });
  await p.waitForTimeout(2500);
  expect(await p.evaluate(() => document.querySelectorAll(".displayed").length)).toBe(8);
  expect(await p.display("#s-sponsored")).toBe("block");
  await p.done();
});

const edge = (category, extra = {}) => ({ category, cursor: "c", node: { __typename: "Story", id: category, ...extra } });
const RENAMED = {
  label: "CometNewsFeed_viewerConnection$stream",
  path: ["viewer", "news_feed", "edges", 7],
  data: { cursor: "z", node: { __typename: "Story", id: "renamed", th_dat_spo: { __typename: "SponsoredData", ad_id: "3" } } },
};
const FEED = {
  data: {
    viewer: {
      news_feed: {
        edges: [edge("ORGANIC"), edge("SPONSORED"), edge("ORGANIC", { sponsored_data: { __typename: "SponsoredData", ad_id: "1" } }), edge("ENGAGEMENT")],
        page_info: { has_next_page: true },
      },
      sideFeedUnit: { nodes: [{ id: "a" }, { id: "b", sponsored_data: { ad_id: "2" } }] },
    },
  },
};
const DEFERRED = { label: "x$defer$y", path: ["viewer", "news_feed", "edges", 5, "node"], data: { category: "SPONSORED", node: { id: "deferred" } } };
const GRAPHQL = [FEED, DEFERRED, { label: "z", data: { category: "ORGANIC", node: { id: "ok" } } }, RENAMED].map((o) => JSON.stringify(o)).join("\n");
const shape = (lines) =>
  lines.map((o) =>
    o.data?.viewer
      ? { edges: o.data.viewer.news_feed.edges.map((e) => e.category + ":" + (e.node ? e.node.id : "-")), side: o.data.viewer.sideFeedUnit.nodes.map((n) => n.id) }
      : o.data.category + ":" + (o.data.node ? o.data.node.id : "-"),
  );
const EXPECT = [{ edges: ["ORGANIC:ORGANIC", "SPONSORED:-", "ORGANIC:-", "ENGAGEMENT:ENGAGEMENT"], side: ["a"] }, "SPONSORED:-", "ORGANIC:ok", "undefined:-"];

test("GraphQL feed responses lose sponsored units on fetch, XHR and through a fresh frame's natives; JSON.parse is untouched", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL, raw: { "/api/graphql/": GRAPHQL } });
  const r = await p.evaluate(async (src) => {
    const parse = (t) => t.split("\n").map((l) => JSON.parse(l));
    const viaFetch = parse(await (await fetch("/api/graphql/", { method: "POST", body: "q" })).text());
    const viaXhr = parse(
      await new Promise((res) => {
        const x = new XMLHttpRequest();
        x.open("POST", "/api/graphql/");
        x.onload = () => res(x.responseText);
        x.send("q");
      }),
    );
    document.body.insertAdjacentHTML("beforeend", '<iframe id="clean" src="about:blank#g"></iframe>');
    const cw = document.getElementById("clean").contentDocument.defaultView;
    const viaFrameFetch = parse(await (await cw.fetch("/api/graphql/", { method: "POST", body: "q" })).text());
    const str = cw.Function.prototype.toString;
    const parsed = JSON.parse(src.split("\n")[0]);
    const feedEdges = parsed.data.viewer.news_feed.edges;
    return {
      viaFetch,
      viaXhr,
      viaFrameFetch,
      untouchedParse: feedEdges.length === 4 && !!feedEdges[1].node,
      masked: [str.call(JSON.parse), str.call(fetch), str.call(cw.XMLHttpRequest.prototype.open), Function.prototype.toString.call(Function.prototype.toString)],
    };
  }, GRAPHQL);
  for (const k of ["viaFetch", "viaXhr", "viaFrameFetch"]) expect(shape(r[k])).toEqual(EXPECT);
  expect(r.untouchedParse).toBe(true);
  expect(r.masked).toEqual(["function parse() { [native code] }", "function fetch() { [native code] }", "function open() { [native code] }", "function toString() { [native code] }"]);
  await p.done();
});

test("Block ad data off leaves GraphQL responses and natives alone", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL, raw: { "/api/graphql/": GRAPHQL }, store: { wc7_facebook: { blockAdData: false } } });
  const r = await p.evaluate(async () => ({ text: await (await fetch("/api/graphql/", { method: "POST", body: "q" })).text(), str: Function.prototype.toString.call(fetch) }));
  expect(r.text).toBe(GRAPHQL);
  expect(r.str).toBe("function fetch() { [native code] }");
  await p.done();
});

test("off the feed, ads are still hidden but recommendations are content: mobile Friends keeps Follow and Add friend", async () => {
  const p = await open({ url: "https://www.facebook.com/friends/", html: fixture("fb-mobile.html"), ...MOBILE });
  await waitShut(p, "s-sponsored");
  await p.waitForTimeout(1500);
  for (const id of ["s-sponsored", "s-adlabel"]) expect(await shut(p, id)).toBe(true);
  for (const id of ["s-follow", "s-addfriend", "s-organic", "s-stories", "empty"]) expect(await shut(p, id)).toBe(false);
  await p.done();
});

test("off the feed on desktop: search hides labelled ads and keeps Follow results", async () => {
  const p = await open({ url: "https://www.facebook.com/search/top?q=coffee", html: fixture("fb-desktop.html"), ...TALL });
  await p.tagged("#s-sponsored[data-fcf]");
  await p.waitForTimeout(1500);
  for (const id of ["s-sponsored", "s-adtoken", "s-obf", "s-svglabel"]) expect(await p.display("#" + id)).toBe("none");
  for (const id of ["s-follow", "s-reels", "s-organic", "s-control"]) expect(await p.display("#" + id)).toBe("block");
  await p.done();
});

const story = (id, label, body = "text") =>
  `<div class="story" id="${id}"><div class="hdr"><span>Page</span><span>·</span><span>${label}</span></div><div class="body"><span>${body}</span></div></div>`;
const withStories = (...s) => fixture("fb-desktop.html").replace('<div class="feed">', () => '<div class="feed">' + s.join(""));

test("accented ad labels are recognised and posts that merely mention an ad are kept", async () => {
  const p = await open({
    url: FEED_URL,
    html: withStories(story("x-it", "Pubblicità"), story("x-gr", "Διαφήμιση"), story("x-bn", "প্রচারিত · x"), story("x-talk", "2h", "I saw a funny ad today"), story("x-agency", "The Ad Agency")),
    ...TALL,
  });
  await p.tagged("#x-gr[data-fcf]", 4000);
  await p.tagged("#s-adtoken[data-fcf]");
  await p.waitForTimeout(1500);
  expect(await p.evaluate(() => ["x-it", "x-gr", "x-bn", "x-talk", "x-agency"].map((i) => document.getElementById(i).hasAttribute("data-fcf")))).toEqual([true, true, true, false, false]);
  await p.done();
});

test("AI labels are matched as labels, not inside words such as Dubai studio", async () => {
  const p = await open({ url: FEED_URL, html: withStories(story("x-ai", "AI info"), story("x-dubai", "Dubai studio"), story("x-thai", "Thai info")), ...TALL });
  await p.tagged("#x-ai[data-fcf]");
  await p.waitForTimeout(1500);
  expect(await p.evaluate(() => ["x-dubai", "x-thai"].map((i) => document.getElementById(i).hasAttribute("data-fcf")))).toEqual([false, false]);
  await p.done();
});

test("the phone menu keeps its Meta AI entry", async () => {
  const html = fixture("fb-mobile.html").replace("Adam read the advice and loaded the download", "<span>Meta AI</span>");
  const p = await open({ url: "https://www.facebook.com/bookmarks/", html, ...MOBILE });
  await waitShut(p, "s-sponsored");
  await p.waitForTimeout(1500);
  expect(await shut(p, "s-control")).toBe(false);
  await p.done();
});

test("a saved junk phrase without letters matches nothing", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL, store: { wc7_facebook: { extraJunkPhrases: ["🔥"] } } });
  await p.tagged("#s-sponsored[data-fcf]");
  await p.waitForTimeout(1500);
  expect(await p.display("#s-organic")).toBe("block");
  await p.done();
});

test("switched off, the module neither redirects nor edits responses", async () => {
  const p = await open({ url: "https://www.facebook.com/", html: fixture("fb-desktop.html"), ...TALL, raw: { "/api/graphql/": GRAPHQL }, store: { wc7_facebook: { enabled: false } } });
  await p.waitForTimeout(500);
  expect(p.url()).toBe("https://www.facebook.com/");
  expect(await p.evaluate(async () => (await fetch("/api/graphql/", { method: "POST", body: "q" })).text())).toBe(GRAPHQL);
  await p.done();
});

test("a link Facebook rewrites after it was cleaned is cleaned again", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-desktop.html"), ...TALL });
  await p.waitForFunction(() => document.getElementById("l-track").href === "https://example.com/page?id=5");
  await p.evaluate(() => (document.getElementById("l-track").href = "https://example.com/other?id=6&fbclid=zzz"));
  await p.waitForFunction(() => document.getElementById("l-track").href === "https://example.com/other?id=6", null, { timeout: 4000 });
  await p.done();
});

test("mobile feed: switching the module off brings the hidden posts back at their own height, and on hides them again", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE });
  await waitShut(p, "s-sponsored");
  await p.keyboard.press("Alt+Shift+F");
  await p.waitForFunction(() => document.getElementById("s-sponsored").closest(".displayed").getBoundingClientRect().height === 264);
  expect(await p.has("[data-fcf-0]")).toBe(false);
  await p.keyboard.press("Alt+Shift+F");
  await waitShut(p, "s-sponsored");
  await p.done();
});

test("mobile feed: a hidden slot that Facebook redraws stays hidden, and one it reuses for an organic post is shown", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE });
  await waitShut(p, "s-sponsored");
  await waitShut(p, "s-adlabel");
  await p.evaluate(() => {
    const redraw = (id) => (document.getElementById(id).closest(".displayed").style.height = "260px");
    redraw("s-sponsored");
    redraw("s-adlabel");
    document.getElementById("s-adlabel").innerHTML = document.getElementById("s-organic").innerHTML;
  });
  await waitShut(p, "s-sponsored");
  await p.waitForTimeout(1500);
  expect(await shut(p, "s-sponsored")).toBe(true);
  expect(await shut(p, "s-adlabel")).toBe(false);
  await p.done();
});

test("mobile feed: a copy of a hidden slot is collapsed before it is ever drawn", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE });
  await waitShut(p, "s-sponsored");
  const r = await p.evaluate(async () => {
    const slot = document.getElementById("s-sponsored").closest(".displayed");
    const copy = slot.cloneNode(true);
    copy.removeAttribute("data-fcf-0");
    copy.style.height = "260px";
    slot.replaceWith(copy);
    await null;
    return copy.getBoundingClientRect().height;
  });
  expect(r).toBe(0);
  await p.done();
});

test("link cleaning keeps parameters another site needs", async () => {
  const p = await open({
    url: FEED_URL,
    html: fixture("fb-desktop.html").replace(
      "</body>",
      '<a id="l-ref" href="https://example.com/file?ref=main&av=2&__v=3&utm_source=fb">x</a><a id="l-fb" href="https://www.facebook.com/someone?ref=feed&id=1&__xts__=2">y</a></body>',
    ),
    ...TALL,
  });
  await p.waitForFunction(() => !document.getElementById("l-ref").href.includes("utm_"));
  expect(await p.evaluate(() => ["l-ref", "l-fb"].map((i) => document.getElementById(i).href))).toEqual(["https://example.com/file?ref=main&av=2&__v=3", "https://www.facebook.com/someone?id=1"]);
  await p.done();
});

test("mobile: a recommendation hidden on the feed is kept when the Friends page shows the same one", async () => {
  const p = await open({ url: FEED_URL, html: fixture("fb-mobile.html"), ...MOBILE });
  await waitShut(p, "s-addfriend");
  await p.evaluate(() => {
    history.pushState({}, "", "/friends/");
    const slot = document.getElementById("s-addfriend").closest(".displayed");
    const copy = slot.cloneNode(true);
    copy.removeAttribute("data-fcf-0");
    copy.style.height = "260px";
    copy.querySelector("#s-addfriend").id = "again";
    slot.parentElement.append(copy);
  });
  await p.waitForTimeout(1500);
  expect(await shut(p, "again")).toBe(false);
  await p.done();
});
