// The keyless test chat: the scripted demo model drives each example shop's real
// actions through the real runtime runner, for each of its sample queries.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { DemoModel } from "../lib/demo-model.js";
import { EXAMPLES } from "../lib/examples.js";
import { buildShop, SKILL_DIR, writeBundle } from "./harness.mjs";

// Tue, Dec 1, 2026 at 10:00 AM in Chattanooga, for every shop page loaded below.
globalThis.SHOP_TEST_NOW = "2026-12-01T15:00:00Z";
const BASE = "http://localhost:8080";
const stubs = path.join(SKILL_DIR, "templates", "tests");
const { StubDocument } = await import(pathToFileURL(path.join(stubs, "stub_document.mjs")).href);
const { StubOption } = await import(pathToFileURL(path.join(stubs, "stub_option.mjs")).href);
globalThis.Option = StubOption;

/**
 * Load one example's bundle as a page, and run messages through its front agent.
 *
 * :param kind: The example's key.
 * :return: {ask(text) -> {text, tools}, cleanup}.
 */
async function openShop(kind) {
  const built = await buildShop(EXAMPLES[kind]);
  const dir = await writeBundle(built, `demo-${kind}`);
  globalThis.document = StubDocument.fromHtml(await readFile(path.join(dir, "index.html"), "utf8"), `${BASE}/`);
  const runtime = (file) => import(pathToFileURL(path.join(dir, "runtime", file)).href);
  const { ActionRegistry } = await runtime("actions.js");
  const { AgentNetwork } = await runtime("kernel.js");
  const { runAgent } = await runtime("runner.js");
  const { TraceBus } = await runtime("trace.js");
  const { App } = await import(pathToFileURL(path.join(dir, "script.js")).href);
  App.openEmail = () => {};
  const { registerActions } = await import(pathToFileURL(path.join(dir, "site-actions.js")).href);
  const scope = { base: BASE, network: built.names.network };
  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, scope) });
  const network = new AgentNetwork(JSON.parse(built.files[`${built.names.network}.network.json`]), built.names.network);
  const manifest = JSON.parse(built.files["agent-manifest.json"]);
  return {
    queries: built.shop.agent.sampleQueries,
    async ask(text) {
      const model = new DemoModel();
      const tools = [];
      const llm = {
        async chat(request) {
          const reply = await model.chat(request);
          tools.push(...reply.toolCalls.map((call) => call.function.name));
          return reply;
        },
      };
      const ctx = { network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", trace: new TraceBus(), isTop: true, frontMan: network.findFrontMan(), history: [], llm, confirmWebsiteActions: async () => true };
      const answer = await runAgent(ctx, ctx.frontMan, text, null, []);
      return { text: typeof answer === "string" ? answer : answer.text, tools: tools };
    },
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

for (const kind of Object.keys(EXAMPLES)) {
  test(`${kind}: the demo chat answers each sample query with the real tools`, async (t) => {
    const shop = await openShop(kind);
    try {
      const [prices, hours, booking, decline] = shop.queries;
      let reply = await shop.ask(prices);
      t.diagnostic(`${prices} -> ${reply.text.slice(0, 120)}`);
      assert.ok(reply.tools.includes("website_list_services"), reply.tools.join());
      assert.match(reply.text, /\$\d|Free/);
      reply = await shop.ask(hours);
      t.diagnostic(`${hours} -> ${reply.text.slice(0, 160)}`);
      assert.ok(reply.tools.includes("website_check_open"), reply.tools.join());
      assert.match(reply.text, /open|closed/i);
      reply = await shop.ask(booking);
      t.diagnostic(`${booking} -> ${reply.text.slice(0, 160)}`);
      assert.ok(reply.tools.includes("website_request_booking"), `${reply.tools.join()} / ${reply.text}`);
      assert.match(reply.text, /^Done: .* It is not (booked|confirmed) until you send it and the shop replies/);
      reply = await shop.ask(decline);
      t.diagnostic(`${decline} -> ${reply.text.slice(0, 120)}`);
      assert.deepEqual(reply.tools, ["website_get_shop_info"]);
      assert.match(reply.text, /can't/);
    } finally {
      await shop.cleanup();
    }
  });
}

test("the demo model asks for missing booking details instead of guessing", async () => {
  const shop = await openShop("barber");
  try {
    const reply = await shop.ask("Can I book a haircut on Friday?");
    assert.ok(!reply.tools.includes("website_request_booking"));
    assert.match(reply.text, /I still need the time, your name and an email or phone number/);
    const closed = await shop.ask("Book a haircut Sunday at 11 am. I'm Sam Lee, sam@example.com.");
    assert.ok(!closed.tools.includes("website_request_booking"));
    assert.match(closed.text, /closed/);
  } finally {
    await shop.cleanup();
  }
});

test("date and time words", () => {
  assert.equal(DemoModel.parseDate("next tuesday", "2026-12-01"), "2026-12-08");
  assert.equal(DemoModel.parseDate("this saturday", "2026-12-01"), "2026-12-05");
  assert.equal(DemoModel.parseDate("tomorrow", "2026-12-31"), "2027-01-01");
  assert.equal(DemoModel.parseDate("on dec 24", "2026-12-01"), "2026-12-24");
  assert.equal(DemoModel.parseDate("jan 2", "2026-12-01"), "2027-01-02");
  assert.equal(DemoModel.parseTime("at 4:30 pm"), "16:30");
  assert.equal(DemoModel.parseTime("10am"), "10:00");
  assert.equal(DemoModel.parseTime("12 pm"), "12:00");
  assert.equal(DemoModel.parseTime("at 18:45"), "18:45");
  assert.equal(DemoModel.parseContact("call 423-555-0101 please"), "423-555-0101");
});
