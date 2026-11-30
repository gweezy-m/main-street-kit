#!/usr/bin/env node
// Swap the hub's local partner URLs for the hosted ones, then rebuild the hub's network.
//
// Usage: node swap-urls.mjs <map.json> [--skill <SKILL_DIR>] [--dry-run]
//
// map.json names each partner shop's hosted origin by its id in hub/hub-data.json:
//   { "barber": "https://msk-barber.pages.dev",
//     "lawn":   "https://msk-lawn.pages.dev",
//     "tacos":  "https://msk-tacos.pages.dev",
//     "hub":    "https://msk-hub.pages.dev",
//     "kit":    "https://msk-kit.pages.dev" }
// "hub" swaps the kit's link to the hub (kit/index.html); "kit" swaps the hub's links to
// the kit (hub/hub-data.json and the fallback links in hub/index.html).
// Plain http is accepted only for this machine's loopback names, to go back to local URLs.
//
// It rewrites every occurrence of each shop's current origin in the files that hold
// partner URLs: hub/ask_chattanooga.hocon (tools and link_labels), hub/agent-manifest.json
// (allowed_peers) and hub/hub-data.json (the shop cards' links and network URLs).
// hub/links.json names no partner, so it is left as it is. The network path, and so each
// partner tool's name, stays the same. Then it runs build_network.mjs, which writes
// ask_chattanooga.network.json and the discovery files. --dry-run only prints the plan.
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HUB = path.join(ROOT, "hub");
const KIT = path.join(ROOT, "kit");
const FILES = ["ask_chattanooga.hocon", "agent-manifest.json", "hub-data.json"];

/**
 * Read the command line.
 *
 * :return: {mapFile, skill, dryRun}.
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = { mapFile: null, skill: path.join(ROOT, "vendor", "agentic-web-repo", "skills", "agentify-website"), dryRun: false };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--skill") options.skill = path.resolve(args[++i]);
    else if (args[i] === "--dry-run") options.dryRun = true;
    else options.mapFile = args[i];
  }
  if (!options.mapFile) {
    console.error("Usage: node swap-urls.mjs <map.json> [--skill <SKILL_DIR>] [--dry-run]");
    process.exit(2);
  }
  return options;
}

/**
 * Check one hosted origin: https, no path, no query.
 *
 * :param id: The shop id.
 * :param value: The origin from the map.
 * :return: The origin.
 */
function hostedOrigin(id, value) {
  let url;
  try {
    url = new URL(value);
  } catch (error) {
    throw new Error(`${id}: "${value}" is not a URL.`);
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
    throw new Error(`${id}: a hosted partner must use https, not ${url.protocol}`);
  }
  if (url.pathname !== "/" || url.search || url.hash) throw new Error(`${id}: give the origin only, such as https://msk-${id}.pages.dev`);
  return url.origin;
}

const options = parseArgs();
const map = JSON.parse(await readFile(path.resolve(options.mapFile), "utf8"));
const hub = JSON.parse(await readFile(path.join(HUB, "hub-data.json"), "utf8"));
const kitPage = await readFile(path.join(KIT, "index.html"), "utf8");
const swaps = [];
/**
 * Plan one origin swap.
 *
 * :param id: The map key.
 * :param current: A URL the files hold now.
 * :param files: The files, relative to agentic-web/, that hold it.
 */
function plan(id, current, files) {
  if (!(id in map)) {
    throw new Error(`map.json has no URL for "${id}".`);
  }
  const from = new URL(current).origin;
  const to = hostedOrigin(id, map[id]);
  if (from !== to) swaps.push({ id: id, from: from, to: to, files: files });
}
for (const shop of hub.shops) {
  plan(shop.id, shop.network, FILES.map((file) => `hub/${file}`));
}
plan("kit", hub.kit, ["hub/hub-data.json", "hub/index.html"]);
const hubLink = /id="hub-link" href="([^"]+)"/.exec(kitPage);
if (!hubLink) throw new Error("kit/index.html has no #hub-link.");
plan("hub", hubLink[1], ["kit/index.html"]);
if (!swaps.length) {
  console.log("Nothing to swap: the files already use these origins.");
}
const texts = {};
for (const swap of swaps) {
  console.log(`${swap.id}: ${swap.from} -> ${swap.to}`);
  for (const file of swap.files) {
    const text = texts[file] ?? await readFile(path.join(ROOT, file), "utf8");
    console.log(`  ${file}: ${text.split(swap.from).length - 1}`);
    texts[file] = text.split(swap.from).join(swap.to);
  }
}
if (options.dryRun) {
  console.log("Dry run: no file changed.");
  process.exit(0);
}
for (const [file, text] of Object.entries(texts)) await writeFile(path.join(ROOT, file), text);
execFileSync(process.execPath, [path.join(options.skill, "scripts", "build_network.mjs"), "ask_chattanooga.hocon", "--manifest", "agent-manifest.json"], { cwd: HUB, stdio: "inherit" });
console.log("Rebuilt the hub. Next: node hub tests, then check_partner.mjs on each hosted network URL with --origin <hub's hosted origin>.");
