// Ask Chattanooga: the scripted demo model drives the real concierge network through all
// three real partner networks, each with its shop's real bridge reads.
// Run: node --test "hub/tests/*.test.mjs"   (from agentic-web/, with shops/ next to hub/)
// No LLM provider and no server: partner networks are loaded from the shop folders and
// run here, the way the browser runtime runs them after the consent card.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "../../shops/barber/tests/stub_document.mjs";
import { StubOption } from "../../shops/barber/tests/stub_option.mjs";

const HUB = JSON.parse(await readFile(new URL("../hub-data.json", import.meta.url), "utf8"));
const MANIFEST = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const NETWORK_NAME = MANIFEST.networks[0].name;
const BASE = "http://127.0.0.1:8090";
const FOLDERS = { barber: "barber", lawn: "lawn", tacos: "tacos" };

// Tue, Dec 1, 2026 at 10:00 AM in Chattanooga, for the hub and every shop.
globalThis.SHOP_TEST_NOW = "2026-12-01T15:00:00Z";
globalThis.Option = StubOption;

/**
 * Load one partner shop the way a caller does: its manifest, its network, and the reads
 * its bridge shares, registered for the shop's origin.
 *
 * :param shop: The hub-data.json entry.
 * :return: {url, origin, manifest, network, actions}.
 */
async function loadPartner(shop) {
  const folder = new URL(`../../shops/${FOLDERS[shop.id]}/`, import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("agent-manifest.json", folder), "utf8"));
  const name = manifest.networks[0].name;
  const config = JSON.parse(await readFile(new URL(`${name}.network.json`, folder), "utf8"));
  const origin = new URL(shop.network).origin;
  // The shop's page script runs inside its bridge, so give it its own page first.
  globalThis.document = StubDocument.fromHtml(await readFile(new URL("index.html", folder), "utf8"), `${origin}/`);
  const bridge = JSON.parse(await readFile(new URL("bridge/agent-manifest.json", folder), "utf8"));
  const module = await import(new URL(`bridge/${bridge.actions.module}`, folder).href);
  const actions = new ActionRegistry();
  await module.registerActions({ register: actions.register.bind(actions, { base: origin, network: name }) });
  return { url: shop.network, origin: origin, manifest: manifest, network: new AgentNetwork(config, name), actions: actions };
}

const PARTNERS = new Map();
for (const shop of HUB.shops) {
  PARTNERS.set(shop.network, await loadPartner(shop));
}
// The hub page: get_directory falls back to hub-data.json links without the cards.
globalThis.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
const { App } = await import("../script.js");
const { registerActions } = await import("../site-actions.js");
const { ConciergeModel } = await import("../lib/concierge-model.js");

/**
 * Run one visitor message through the concierge.
 *
 * :param message: The visitor's message.
 * :param answer: The consent card's answer for a partner label: "allow" or "decline".
 * :return: {text, cards, requests, peers}.
 */
async function ask(message, answer = () => "allow") {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const network = new AgentNetwork(config, NETWORK_NAME);
  const actions = new ActionRegistry();
  await registerActions({ register: actions.register.bind(actions, { base: BASE, network: NETWORK_NAME }) });
  const model = new ConciergeModel();
  const cards = [];
  const peers = [];
  const trace = new TraceBus();
  const ctx = {
    network: network, manifest: MANIFEST, actions: actions, baseOrigin: BASE, displayOrigin: new URL(BASE).host,
    trace: trace, isTop: true, frontMan: network.findFrontMan(), history: [], llm: model, mock: true,
    composition: null, confirmWebsiteActions: async () => true, presentationOutput: {},
    requestConsent: async (info) => {
      cards.push(info);
      return answer(info.peerLabel);
    },
    resolveRemote: async (url) => {
      const partner = PARTNERS.get(url);
      assert.ok(partner, `No partner for ${url}`);
      assert.ok(MANIFEST.allowed_peers.includes(partner.origin), `${partner.origin} is not in allowed_peers.`);
      return {
        invoke: async (request) => {
          peers.push({ url: url, text: request.user_message.text });
          const peerCtx = {
            network: partner.network, manifest: partner.manifest, actions: partner.actions, baseOrigin: partner.origin,
            displayOrigin: new URL(partner.origin).host, trace: trace, isTop: false, frontMan: partner.network.findFrontMan(),
            history: [], llm: model, mock: true, composition: null,
          };
          return runAgent(peerCtx, peerCtx.frontMan, request.user_message.text, null, [url]);
        },
      };
    },
  };
  const result = await runAgent(ctx, ctx.frontMan, message, null, []);
  const presentation = ctx.presentationOutput.presentation || result.presentation || null;
  const report = presentation ? presentation.components.find((item) => item.kind === "report") : null;
  // With a result card the whole answer is in it: the table, then the notes.
  const text = report ? report.markdown : result.text;
  const rows = presentation ? presentation.components.find((item) => item.kind === "table").rows : [];
  return { text: text, finalText: result.text, rows: rows, cards: cards, requests: cards.map((card) => card.requestText), peers: peers, presentation: presentation };
}

test("the hub network is valid and names each partner with a label and an allowed origin", async () => {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const network = new AgentNetwork(config, NETWORK_NAME);
  assert.deepEqual(validateNetwork(network).errors, []);
  const front = network.getAgentSpec(network.findFrontMan());
  assert.deepEqual(front.tools, HUB.shops.map((shop) => shop.network));
  for (const shop of HUB.shops) {
    assert.equal(config.link_labels[shop.network], shop.name);
    assert.ok(MANIFEST.allowed_peers.includes(new URL(shop.network).origin));
    assert.ok(front.instructions.includes(App.toolName(shop.network)), `The instructions never name ${App.toolName(shop.network)}.`);
  }
  assert.equal(MANIFEST.peer_policy.mode, "closed");
  assert.ok(front.instructions.includes("Partner tools ask another site's assistant"));
  assert.ok(front.instructions.includes("website_get_directory"));
  assert.ok(!front.instructions.includes("website_<read_action>"));
  assert.deepEqual(MANIFEST.networks[0].sample_queries, HUB.sampleQueries);
});

test("the concierge asks all three partners, each after its own consent card", async (t) => {
  const reply = await ask("I'm hosting a party for 6 next Saturday at 5 pm. Can I get food, the garden tidied and a haircut first?");
  t.diagnostic(reply.text.slice(0, 400));
  assert.deepEqual(reply.cards.map((card) => card.peerLabel), ["Riverside Barber Co.", "Fern & Field Landscaping", "Copper Comal Tacos"]);
  for (const card of reply.cards) {
    assert.equal(card.kind, "network");
    assert.ok(card.requestText.length <= 140, card.requestText);
  }
  // Each card came before its partner was run: one card, then one peer run, in order.
  assert.equal(reply.peers.length, 3);
  assert.deepEqual(reply.peers.map((peer) => peer.text), reply.requests);
  // The answer carries each partner's real data: the barber's Saturday hours, the lawn
  // company's Saturday closing, and the taco truck's Party Pack price.
  assert.deepEqual(reply.rows, [
    ["Riverside Barber Co.", "Not then (open 8:00 AM – 5:00 PM)", "haircut", "$30"],
    ["Fern & Field Landscaping", "Not then (open 8:00 AM – 12:00 PM)", "garden care", "from $60"],
    ["Copper Comal Tacos", "Yes, 11:00 AM – 10:00 PM", "taco party pack", "$65"],
  ]);
  // The table comes first, then the notes; the notes never repeat the hours.
  assert.deepEqual(reply.presentation.components.map((item) => item.kind), ["table", "report"]);
  assert.equal(reply.finalText, "");
  assert.ok(!/\d:\d\d [AP]M/.test(reply.text), reply.text);
  for (const shop of HUB.shops) {
    assert.ok(reply.text.includes(`(${shop.page})`), `No link to ${shop.name}.`);
  }
});

test("the sample query asks only the barber and the lawn company", async () => {
  const reply = await ask(HUB.sampleQueries[0]);
  assert.deepEqual(reply.cards.map((card) => card.peerLabel), ["Riverside Barber Co.", "Fern & Field Landscaping"]);
  assert.deepEqual(reply.requests, [
    "On Sat, Dec 5 at 9 am: are you open, and what does a haircut cost?",
    "On Sat, Dec 5 at 9 am: are you open, and what does lawn mowing cost?",
  ]);
  assert.equal(reply.text, [
    `- **Riverside Barber Co.**: haircut, $30, about 30 min. Cut, style and hot towel finish. [Visit Riverside Barber Co.](${HUB.shops[0].page})`,
    `- **Fern & Field Landscaping**: lawn mowing, from $40, about 60 min. Clean cuts, crisp edges, clippings cleared away. [Visit Fern & Field Landscaping](${HUB.shops[1].page})`,
    "",
    "Open doesn't mean a slot is free: no shop shares live availability, so book or order on the shop's own page.",
  ].join("\n"));
  // The combined result card: one row per shop, from the partners' own answers.
  const table = reply.presentation.components[0];
  assert.equal(table.kind, "table");
  assert.deepEqual(table.columns, ["Shop", "Open then?", "Service", "Price"]);
  assert.deepEqual(table.rows, [
    ["Riverside Barber Co.", "Yes, 8:00 AM – 5:00 PM", "haircut", "$30"],
    ["Fern & Field Landscaping", "Yes, 8:00 AM – 12:00 PM", "lawn mowing", "from $40"],
  ]);
});

test("a declined card contacts nothing, and the answer says so honestly", async () => {
  const reply = await ask(HUB.sampleQueries[0], (label) => (label === "Fern & Field Landscaping" ? "decline" : "allow"));
  assert.equal(reply.cards.length, 2);
  assert.deepEqual(reply.peers.map((peer) => peer.url), [HUB.shops[0].network], "A declined partner was still run.");
  assert.match(reply.text, /\*\*Fern & Field Landscaping\*\*: you chose not to contact them, so I did not ask\./);
  assert.ok(!/lawn mowing/.test(reply.text), "The answer gives a price it never got.");
  assert.match(reply.text, /haircut, \$30/);
  assert.equal(reply.presentation.components[0].rows[1][1], "Not asked");
});

test("declining every card gets no answers and no invented facts", async () => {
  const reply = await ask(HUB.sampleQueries[0], () => "decline");
  assert.equal(reply.peers.length, 0);
  assert.match(reply.text, /I didn't get any answers this time/);
  assert.ok(!/\$\d/.test(reply.text), "A price appears with no partner answer.");
});

test("no personal data goes to any partner", async () => {
  const reply = await ask("Hi, I'm Sam Lee, sam@example.com, 423-555-0101. I need a haircut Saturday morning, my lawn mowed and lunch for the crew.");
  assert.equal(reply.cards.length, 3);
  for (const text of [...reply.requests, ...reply.peers.map((peer) => peer.text)]) {
    assert.ok(!/sam|lee|@|555|423/i.test(text), `Personal data in a request: ${text}`);
  }
  assert.match(reply.text, /I left your name and contact details out of every request\./);
});

test("payments and bookings are declined without contacting any shop", async () => {
  const reply = await ask(HUB.sampleQueries[3]);
  assert.equal(reply.cards.length, 0);
  assert.match(reply.text, /I can't take payments or book anything for you/);
});

test("the hub's copy of the shop demo model matches the kit's", async (t) => {
  const kit = new URL("../../kit/lib/demo-model.js", import.meta.url);
  let original;
  try {
    original = await readFile(kit, "utf8");
  } catch (error) {
    t.skip("kit/ is not next to the hub.");
    return;
  }
  assert.equal(await readFile(new URL("../lib/demo-model.js", import.meta.url), "utf8"), original);
});
