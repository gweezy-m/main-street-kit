// Generic, data-driven checks for any Main Street Kit shop: every expected value comes
// from this shop's own shop-data.json, so the same file runs in every shop folder.
// Run: node --test "shops/<shop>/tests/*.test.mjs"
// These tests use the real runtime and the real page code. They call no LLM provider.
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

const SHOP = JSON.parse(await readFile(new URL("../shop-data.json", import.meta.url), "utf8"));
const MANIFEST = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const NETWORK_NAME = MANIFEST.networks[0].name;
const BASE = "http://localhost:8080";

// Tue, Dec 1, 2026 at 10:00 AM in America/New_York.
globalThis.SHOP_TEST_NOW = "2026-12-01T15:00:00Z";
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
globalThis.Option = StubOption;
const { App } = await import("../script.js");
const { registerActions } = await import("../site-actions.js");
const { AssistantMount } = await import("../site.js");

const openedEmails = [];
App.openEmail = (url) => {
  openedEmails.push(url);
};
const WORDS = App.words(SHOP);
const SERVICES = App.services(SHOP);

/**
 * Data-driven checks shared by every shop.
 */
class ShopTest {
  /**
   * Read the published network.
   *
   * :return: {config, network}.
   */
  static async load() {
    const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
    return { config: config, network: new AgentNetwork(config, NETWORK_NAME) };
  }

  /**
   * Create a registry with the page's actions.
   *
   * :return: The registry.
   */
  static async registry() {
    const registry = new ActionRegistry();
    await registerActions({ register: registry.register.bind(registry, { base: BASE, network: NETWORK_NAME }) });
    return registry;
  }

  /**
   * Run a read action and return its result.
   *
   * :param registry: The registry.
   * :param name: The action name.
   * :param args: Its arguments.
   * :return: The result.
   */
  static async read(registry, name, args = {}) {
    const entry = registry.catalog({ base: BASE, network: NETWORK_NAME }).find((item) => item.name === name);
    const plan = registry.prepare({ kind: "action", action: entry.ref, arguments: args });
    const receipts = await registry.execute(plan, async () => true, "test-read");
    assert.equal(receipts[0].status, "succeeded");
    return receipts[0].result;
  }

  /**
   * The runner context for the front agent.
   *
   * :param loaded: The result of load().
   * :param registry: The registry.
   * :param confirm: The confirmation callback.
   * :return: The context.
   */
  static context(loaded, registry, confirm) {
    return {
      network: loaded.network, manifest: MANIFEST, actions: registry, baseOrigin: BASE,
      displayOrigin: new URL(BASE).host, trace: new TraceBus(), isTop: true,
      frontMan: loaded.network.findFrontMan(), history: [], llm: null, confirmWebsiteActions: confirm,
    };
  }

  /**
   * The front agent's request_booking tool.
   *
   * :param loaded: The result of load().
   * :param ctx: The context.
   * :return: The tool entry.
   */
  static async bookingTool(loaded, ctx) {
    const table = await buildToolTable(ctx, loaded.network.getAgentSpec(ctx.frontMan), [], null);
    return table.toolByName.get("website_request_booking");
  }

  /**
   * A request the shop accepts: the first paid service on the first open day after the
   * notice period, one hour after opening.
   *
   * :return: The arguments.
   */
  static goodRequest() {
    const service = SERVICES.find((item) => item.priceCents > 0) || SERVICES[0];
    const keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    for (let offset = 2; offset < 30; offset += 1) {
      const day = new Date(Date.UTC(2026, 11, 1 + offset));
      const date = day.toISOString().slice(0, 10);
      const special = SHOP.exceptions.find((item) => item.date === date);
      const hours = special ? (special.closed ? null : special) : SHOP.hours[keys[day.getUTCDay()]];
      if (!hours) continue;
      const time = `${String(Number(hours.open.slice(0, 2)) + 1).padStart(2, "0")}${hours.open.slice(2)}`;
      const args = { serviceId: service.id, date: date, time: time, name: "Sam Lee", contact: "sam@example.com" };
      if (App.checkBooking(SHOP, args, App.now(SHOP)).ok) return args;
    }
    throw new Error("No bookable time found in the shop's data.");
  }

  /**
   * The bridge's shared action definitions, by name.
   *
   * :return: A map.
   */
  static async bridgeActions() {
    const bridge = JSON.parse(await readFile(new URL("../bridge/agent-manifest.json", import.meta.url), "utf8"));
    const loaded = await import(new URL(`../bridge/${bridge.actions.module}`, import.meta.url).href);
    const definitions = [];
    await loaded.registerActions({ register: definitions.push.bind(definitions) });
    return new Map(definitions.map((item) => [item.name, item]));
  }
}

test("network is valid, grounded in this shop, and closed to peers", async () => {
  const loaded = await ShopTest.load();
  assert.deepEqual(validateNetwork(loaded.network).errors, []);
  assert.equal(loaded.network.findFrontMan(), MANIFEST.networks[0].front_man);
  const instructions = loaded.network.getAgentSpec(loaded.network.findFrontMan()).instructions;
  assert.ok(instructions.includes(SHOP.name));
  assert.ok(instructions.includes(`${SHOP.kind} in ${SHOP.city}`));
  assert.ok(instructions.includes("Never invent prices, availability, times, IDs, order numbers or statuses."));
  assert.ok(!/\$\d/.test(instructions), "A price is copied into the instructions.");
  assert.ok(!instructions.includes(SHOP.phone), "The phone number is copied into the instructions.");
  assert.equal(MANIFEST.peer_policy.mode, "closed");
  assert.ok(!JSON.stringify(MANIFEST).includes("browser://mock"), "The shop's own manifest has no demo router.");
  assert.deepEqual(MANIFEST.networks[0].sample_queries, SHOP.agent.sampleQueries);
  assert.deepEqual(loaded.config.metadata.sample_queries, SHOP.agent.sampleQueries);
});

test("the four page actions have the right effects and the shop's own service list", async () => {
  const registry = await ShopTest.registry();
  const byName = new Map(registry.catalog({ base: BASE, network: NETWORK_NAME }).map((item) => [item.name, item]));
  assert.deepEqual(MANIFEST.actions.agentTools, ["get_shop_info", "list_services", "check_open", "request_booking"]);
  for (const name of MANIFEST.actions.agentTools) assert.equal(byName.get(name).availability, "local-only");
  assert.equal(byName.get("request_booking").effect, "irreversible");
  for (const name of ["get_shop_info", "list_services", "check_open"]) assert.equal(byName.get(name).effect, "read");
  assert.deepEqual(byName.get("request_booking").inputSchema.properties.serviceId.enum, SERVICES.map((item) => item.id));
});

test("the bridge shares the three reads with every site, and not the request", async () => {
  const shared = await ShopTest.bridgeActions();
  assert.deepEqual([...shared.keys()].sort(), ["check_open", "get_shop_info", "list_services"]);
  for (const definition of shared.values()) {
    assert.equal(definition.effect, "read");
    assert.equal(definition.availability, "bridge");
    assert.deepEqual(definition.callerOrigins, ["*"]);
  }
  const registry = await ShopTest.registry();
  const { draftedRequest, ...publicInfo } = await ShopTest.read(registry, "get_shop_info");
  assert.deepEqual(await shared.get("get_shop_info").execute({}), publicInfo);
  assert.deepEqual(await shared.get("list_services").execute({}), await ShopTest.read(registry, "list_services"));
});

test("the page renders from shop-data.json with the kind's own words", () => {
  assert.equal(document.title, `${SHOP.name} · ${SHOP.city}`);
  assert.equal(document.getElementById("hero-call").textContent, `Call ${SHOP.phone}`);
  assert.equal(document.getElementById("booking-service").children.length, SHOP.services.length + 1);
  assert.equal(document.getElementById("nav-book").textContent, WORDS.nav);
  assert.equal(document.getElementById("hero-book").textContent, WORDS.action);
  assert.equal(document.getElementById("booking-service-label").textContent, WORDS.item);
  assert.equal(document.getElementById("booking-submit").textContent, WORDS.submit);
  assert.ok(document.getElementById("receipt-heading").textContent.toLowerCase().startsWith(`${WORDS.noun} request drafted`));
  assert.equal(document.getElementById("assistant-shop-name").textContent, SHOP.name);
  assert.ok(AssistantMount.GREETING.includes(SHOP.name));
  assert.ok(AssistantMount.GREETING.includes(`${WORDS.noun} request`));
});

test("get_shop_info and list_services give the shop's real facts", async () => {
  const registry = await ShopTest.registry();
  const info = await ShopTest.read(registry, "get_shop_info");
  assert.equal(info.name, SHOP.name);
  assert.equal(info.phone, SHOP.phone);
  assert.equal(info.email, SHOP.email);
  assert.equal(info.address, SHOP.address);
  assert.equal(info.today.date, "2026-12-01");
  for (const item of info.exceptions) assert.ok(SHOP.exceptions.some((day) => day.date === item.date));
  const list = await ShopTest.read(registry, "list_services");
  assert.deepEqual(list.services.map((item) => item.name), SHOP.services.map((item) => item.name));
  SHOP.services.forEach((item, index) => {
    const expected = item.price === 0 ? "Free" : `${item.priceFrom ? "From " : ""}$${item.price}`;
    assert.equal(list.services[index].price, expected);
  });
});

test("check_open follows the weekly hours and the special dates", async () => {
  const registry = await ShopTest.registry();
  const christmas = await ShopTest.read(registry, "check_open", { date: "2026-12-25" });
  assert.equal(christmas.openThatDay, false);
  const keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  for (let offset = 7; offset < 14; offset += 1) {
    const date = new Date(Date.UTC(2026, 11, offset));
    const iso = date.toISOString().slice(0, 10);
    if (SHOP.exceptions.some((day) => day.date === iso)) continue;
    const hours = SHOP.hours[keys[date.getUTCDay()]];
    const result = await ShopTest.read(registry, "check_open", hours ? { date: iso, time: hours.open } : { date: iso });
    assert.equal(result.openThatDay, Boolean(hours), iso);
    if (hours) assert.equal(result.openAtTime, true, iso);
  }
});

test("declining the request changes nothing and opens no email", async () => {
  const loaded = await ShopTest.load();
  const registry = await ShopTest.registry();
  const ctx = ShopTest.context(loaded, registry, async () => false);
  const entry = await ShopTest.bookingTool(loaded, ctx);
  const before = { page: document.snapshot(), emails: openedEmails.length };
  const receipt = await dispatchToolCall(ctx, entry, ShopTest.goodRequest(), null, []);
  assert.equal(receipt.status, "cancelled");
  assert.deepEqual({ page: document.snapshot(), emails: openedEmails.length }, before);
});

test("the dialog uses the kind's words and the real call", () => {
  const words = AssistantMount.DIALOGS.request_booking;
  assert.equal(words.title, `Draft this ${WORDS.noun} request?`);
  const args = ShopTest.goodRequest();
  const content = AssistantMount.dialogContent({ action: "request_booking", origin: BASE, effect: "irreversible", arguments: args });
  assert.equal(content.refusal, undefined);
  assert.equal(content.details["Payment"], WORDS.payment);
  assert.ok(content.details["Sent to"].startsWith(SHOP.email));
  assert.equal(content.details["Name"], "Sam Lee");
});

test("an approved request drafts the email to the shop and shows the receipt", async () => {
  const loaded = await ShopTest.load();
  const registry = await ShopTest.registry();
  const ctx = ShopTest.context(loaded, registry, async () => true);
  const entry = await ShopTest.bookingTool(loaded, ctx);
  const receipt = await dispatchToolCall(ctx, entry, ShopTest.goodRequest(), null, []);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.ok, true, receipt.result.reason);
  assert.equal(receipt.result.confirmed, false);
  const url = openedEmails.at(-1);
  assert.ok(url.startsWith(`mailto:${SHOP.email}?subject=`));
  const subject = new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("subject");
  assert.ok(subject.toLowerCase().startsWith(`${WORDS.noun} request: `), subject);
  assert.equal(document.getElementById("booking-receipt").hidden, false);
});

test("generic files match the shop template", async (t) => {
  const template = new URL("../../../shop-template/", import.meta.url);
  try {
    await access(template);
  } catch (error) {
    t.skip("shop-template is not next to this shop.");
    return;
  }
  for (const file of ["index.html", "styles.css", "script.js", "site-actions.js", "site.js", "bridge/bridge-actions.js"]) {
    assert.equal(await readFile(new URL(`../${file}`, import.meta.url), "utf8"), await readFile(new URL(file, template), "utf8"), `${file} differs.`);
  }
});
