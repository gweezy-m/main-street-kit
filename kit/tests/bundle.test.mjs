// The kit's proof: the wizard's in-browser build makes, for every example shop, exactly
// the files the skill's build_network.mjs makes, and the bundle passes its --check.
// Run: node --test "kit/tests/*.test.mjs"
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import test from "node:test";
import { Bundle } from "../lib/bundle.js";
import { EXAMPLES, KINDS } from "../lib/examples.js";
import { Zip } from "../lib/zip.js";
import { buildShop, haveSkill, KIT, ROOT, SHOP_COPY, SKILL_DIR, writeBundle } from "./harness.mjs";

const BUILD = path.join(SKILL_DIR, "scripts", "build_network.mjs");

for (const kind of Object.keys(EXAMPLES)) {
  test(`${kind} example: build_network --check passes on the wizard's bundle`, async (t) => {
    assert.ok(haveSkill(), `The agentify-website skill is not at ${SKILL_DIR}. Set MSK_SKILL_DIR.`);
    const built = await buildShop(EXAMPLES[kind]);
    assert.deepEqual(built.validation.errors, []);
    const dir = await writeBundle(built, kind);
    try {
      const hocon = path.join(dir, `${built.names.network}.hocon`);
      const run = spawnSync(process.execPath, [BUILD, hocon, "--manifest", path.join(dir, "agent-manifest.json"), "--check"], { encoding: "utf8" });
      t.diagnostic(`${built.names.network}: exit ${run.status}`);
      assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
      assert.match(run.stdout, /OK: these files are up to date/);
      // Every generated file is checked: the network, the discovery files and the bridge.
      const compared = run.stdout.replace(/\\/g, "/");
      for (const file of [`${built.names.network}.network.json`, "/agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json", "bridge/action-bridge.html", "bridge/agent-manifest.json"]) {
        assert.ok(compared.includes(file), `--check did not compare ${file}.`);
      }
      assert.doesNotMatch(run.stdout + run.stderr, /warning/i, "build_network printed a warning.");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
}

test("every example is already normalized, and normalizing is stable", async () => {
  for (const [kind, example] of Object.entries(EXAMPLES)) {
    const once = Bundle.normalize(example);
    assert.equal(JSON.stringify(once), JSON.stringify(example), `${kind} is not in shop-data.json's shape and order.`);
    assert.equal(JSON.stringify(Bundle.normalize(once)), JSON.stringify(once));
    assert.ok(KINDS[kind].palettes.length >= 3);
    assert.equal(example.agent.sampleQueries.length, 4);
  }
});

test("the barber example from the wizard equals shops/barber's per-shop and built files", async () => {
  const built = await buildShop(EXAMPLES.barber);
  const shop = path.join(ROOT, "shops", "barber");
  const compare = ["shop-data.json", "riverside_barber_co.hocon", "agent-manifest.json", "links.json", "riverside_barber_co.network.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json", "bridge/action-bridge.html", "bridge/agent-manifest.json"];
  for (const file of compare) {
    const onDisk = (await readFile(path.join(shop, file), "utf8")).replace(/\r\n/g, "\n");
    assert.equal(built.files[file], onDisk, `${file} differs from shops/barber.`);
  }
});

test("kit/shop holds unchanged copies of the generic files and the runtime", async () => {
  const list = JSON.parse(await readFile(path.join(SHOP_COPY, "files.json"), "utf8"));
  for (const file of [...list.generic, "shop-files.mjs", "templates/network.hocon.tmpl"]) {
    assert.deepEqual(await readFile(path.join(SHOP_COPY, file)), await readFile(path.join(ROOT, "shop-template", file)), `kit/shop/${file} is stale. Run kit/sync-kit.mjs.`);
  }
  for (const file of list.runtime) {
    assert.deepEqual(await readFile(path.join(SHOP_COPY, file)), await readFile(path.join(SKILL_DIR, file)), `kit/shop/${file} differs from the skill's runtime.`);
  }
  assert.deepEqual(await readFile(path.join(SHOP_COPY, "templates", "action-bridge.html")), await readFile(path.join(SKILL_DIR, "templates", "bridge", "action-bridge.html")));
});

test("every example passes the conformance panel", async () => {
  const list = JSON.parse(await readFile(path.join(SHOP_COPY, "files.json"), "utf8"));
  const index = await readFile(path.join(SHOP_COPY, "index.html"), "utf8");
  for (const example of Object.values(EXAMPLES)) {
    const built = await buildShop(example);
    const rows = Bundle.conformance(built, [...Object.keys(built.files), ...list.generic, ...list.runtime], index);
    for (const row of rows) {
      assert.ok(row.ok, `${example.name}: ${row.label} (${row.detail})`);
    }
  }
});

test("_headers sets CORS on the public files and the sandbox CSP", async () => {
  const built = await buildShop(EXAMPLES.lawn);
  const headers = built.files._headers;
  for (const file of ["/agent-manifest.json", "/fern_field_landscaping.network.json", "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"]) {
    assert.ok(headers.includes(`${file}\n  Access-Control-Allow-Origin: *`), file);
  }
  assert.ok(headers.includes("/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"));
  assert.match(built.files["README.txt"], /Cloudflare Pages[\s\S]*Netlify Drop[\s\S]*GitHub Pages/);
  assert.match(built.files["README.txt"], /allowed_peers/);
});

test("the demo manifest uses the runtime's mock router and never ships", async () => {
  const built = await buildShop(EXAMPLES.barber);
  const demo = JSON.parse(Bundle.demoManifest(built.files["agent-manifest.json"]));
  assert.deepEqual(demo.llm_router, { base_url: "browser://mock", mock: true, byok_router: "https://api.otari.ai/api/v1" });
  assert.equal(JSON.parse(built.files["agent-manifest.json"]).llm_router.mock, false);
  assert.ok(!Object.values(built.files).some((text) => text.includes("browser://mock")));
});

test("normalize drops empty rows, bad times and bad colours", () => {
  const shop = Bundle.normalize({
    name: "  Test  ",
    hours: { mon: { open: "09:00", close: "08:00" }, tue: { open: "9am", close: "17:00" }, wed: { open: "10:00", close: "18:00" } },
    exceptions: [{ date: "2026-12-31", open: "10:00", close: "12:00", note: " Early " }, { date: "bad" }, { date: "2026-12-30", open: "", close: "" }],
    services: [{ name: "", price: 5 }, { name: "Cut", price: "12.5", minutes: "2" }],
    brand: { ink: "blue", accent: "#ABCDEF", headingFont: "Comic<script>" },
    hero: { photo: "data:image/jpeg;base64,xx", alt: "Shop front" },
  });
  assert.equal(shop.name, "Test");
  assert.deepEqual(shop.hours.mon, null);
  assert.deepEqual(shop.hours.tue, null);
  assert.deepEqual(shop.hours.wed, { open: "10:00", close: "18:00" });
  assert.deepEqual(shop.exceptions, [{ date: "2026-12-30", closed: true, note: "" }, { date: "2026-12-31", open: "10:00", close: "12:00", note: "Early" }]);
  assert.deepEqual(shop.services, [{ name: "Cut", price: 12.5, minutes: 5, note: "" }]);
  assert.equal(shop.brand.ink, "#141414");
  assert.equal(shop.brand.accent, "#abcdef");
  assert.equal(shop.brand.headingFont, "Inter");
  assert.deepEqual(shop.hero, { photo: "img/hero.jpg", alt: "Shop front" });
});

test("the zip writer makes an archive that unzips to the same files", async () => {
  const built = await buildShop(EXAMPLES.food);
  const entries = Object.entries(built.files).map(([file, text]) => ({ path: file, data: text }));
  entries.push({ path: "img/hero.jpg", data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) });
  const zip = await Zip.create(entries);
  const view = new DataView(zip.buffer);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), entries.length);
  let at = view.getUint32(end + 16, true);
  const seen = new Map();
  for (let i = 0; i < entries.length; i += 1) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true);
    const body = zip.subarray(start, start + size);
    const data = method === 8 ? new Uint8Array(inflateRawSync(body)) : body;
    assert.equal(Zip.crc32(data), crc, name);
    seen.set(name, data);
    at += 46 + nameLength;
  }
  for (const entry of entries) {
    const expected = typeof entry.data === "string" ? new TextEncoder().encode(entry.data) : entry.data;
    assert.deepEqual(seen.get(entry.path), expected, entry.path);
  }
  assert.ok(zip.length < entries.reduce((sum, entry) => sum + entry.data.length, 0), "Deflate should shrink the text files.");
});

test("the kit page loads no third-party scripts", async () => {
  const page = await readFile(path.join(KIT, "index.html"), "utf8");
  for (const match of page.matchAll(/<script[^>]*src="([^"]+)"/g)) {
    assert.ok(!/^https?:/.test(match[1]), `index.html loads ${match[1]}.`);
  }
});
